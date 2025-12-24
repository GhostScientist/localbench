import { v4 as uuidv4 } from 'uuid'
import type { Recipe, Scenario, ArmName } from '@/types/recipe'
import type { Run, RunCursor, ResultRow, EnvironmentInfo } from '@/types/result'
import type { RuntimeProvider } from '@/runtime/provider'
import { getRuntimeRegistry } from '@/runtime/registry'
import { CursorManager } from './cursor'
import { DEFAULT_RETRY_POLICY, withRetry, type RetryPolicy } from './retry'
import { RunnerEventEmitter, type RunnerEventCallback } from './events'
import {
  createRun,
  getRun,
  updateRun,
  updateRunCursor,
  updateRunStatus
} from '@/storage/runs'
import { addRow, getLastSequence } from '@/storage/rows'
import { getScenarios } from '@/storage/recipes'
import { renderTemplate } from '@/utils/template'
import { sha256 } from '@/utils/hash'

const APP_VERSION = '0.1.0'

export interface RunnerEngineOptions {
  retryPolicy?: RetryPolicy
  checkpointInterval?: number // Checkpoint every N tasks (default: 1)
}

export type RunnerState = 'idle' | 'running' | 'paused' | 'completed' | 'failed'

export class RunnerEngine {
  private recipe: Recipe
  private scenarios: Scenario[] = []
  private run: Run | null = null
  private cursorManager: CursorManager | null = null
  private provider: RuntimeProvider | null = null
  private currentModelId: string | null = null

  private state: RunnerState = 'idle'
  private eventEmitter: RunnerEventEmitter | null = null
  private abortController: AbortController | null = null
  private pendingSubscribers: RunnerEventCallback[] = []

  private options: Required<RunnerEngineOptions>
  private sequence: number = 0

  constructor(recipe: Recipe, options: RunnerEngineOptions = {}) {
    this.recipe = recipe
    this.options = {
      retryPolicy: options.retryPolicy ?? DEFAULT_RETRY_POLICY,
      checkpointInterval: options.checkpointInterval ?? 1
    }
  }

  /**
   * Get current state
   */
  getState(): RunnerState {
    return this.state
  }

  /**
   * Get current run
   */
  getRun(): Run | null {
    return this.run
  }

  /**
   * Subscribe to runner events
   * Can be called before start() - subscribers will be added when the run begins
   */
  subscribe(callback: RunnerEventCallback): () => void {
    if (this.eventEmitter) {
      return this.eventEmitter.subscribe(callback)
    }

    // Queue subscriber until run starts
    this.pendingSubscribers.push(callback)
    return () => {
      const idx = this.pendingSubscribers.indexOf(callback)
      if (idx >= 0) {
        this.pendingSubscribers.splice(idx, 1)
      }
    }
  }

  /**
   * Start a new run
   */
  async start(): Promise<string> {
    if (this.state === 'running') {
      throw new Error('Run already in progress')
    }

    // Load scenarios
    this.scenarios = await getScenarios(this.recipe.recipe_id)
    if (this.scenarios.length === 0) {
      throw new Error('No scenarios found for this recipe')
    }

    // Create cursor manager
    this.cursorManager = new CursorManager(this.recipe, this.scenarios.length)

    // Create the run
    const runId = uuidv4()
    const now = new Date().toISOString()
    const cursor = this.cursorManager.createInitialCursor()

    const run: Run = {
      run_id: runId,
      recipe_id: this.recipe.recipe_id,
      status: 'running',
      started_at: now,
      cursor,
      stats: {
        ok_count: 0,
        failed_count: 0,
        total_duration_ms: 0,
        avg_latency_ms: 0
      },
      env: this.getEnvironmentInfo()
    }

    await createRun(run)
    this.run = run
    this.sequence = 0

    // Set up event emitter
    this.eventEmitter = new RunnerEventEmitter(runId)
    this.abortController = new AbortController()

    // Add any pending subscribers
    for (const callback of this.pendingSubscribers) {
      this.eventEmitter.subscribe(callback)
    }
    this.pendingSubscribers = []

    this.state = 'running'
    this.eventEmitter.emit({ type: 'run_started', run })

    // Start execution
    this.executeLoop().catch((error) => {
      this.handleFatalError(error)
    })

    return runId
  }

  /**
   * Resume an existing run
   */
  async resume(runId: string): Promise<void> {
    if (this.state === 'running') {
      throw new Error('Run already in progress')
    }

    // Load the run
    const run = await getRun(runId)
    if (!run) {
      throw new Error(`Run not found: ${runId}`)
    }

    if (run.status !== 'paused' && run.status !== 'running') {
      throw new Error(`Cannot resume run with status: ${run.status}`)
    }

    // Load recipe scenarios
    this.scenarios = await getScenarios(run.recipe_id)
    if (this.scenarios.length === 0) {
      throw new Error('No scenarios found for this recipe')
    }

    // Create cursor manager
    this.cursorManager = new CursorManager(this.recipe, this.scenarios.length)

    // Get the last sequence number
    this.sequence = await getLastSequence(runId)

    this.run = run
    this.eventEmitter = new RunnerEventEmitter(runId)
    this.abortController = new AbortController()

    // Add any pending subscribers
    for (const callback of this.pendingSubscribers) {
      this.eventEmitter.subscribe(callback)
    }
    this.pendingSubscribers = []

    // Update status
    await updateRunStatus(runId, 'running')
    this.run.status = 'running'

    this.state = 'running'
    this.eventEmitter.emit({ type: 'run_resumed', cursor: run.cursor })

    // Start execution from the saved cursor
    this.executeLoop().catch((error) => {
      this.handleFatalError(error)
    })
  }

  /**
   * Pause the current run
   */
  async pause(): Promise<void> {
    if (this.state !== 'running') {
      return
    }

    this.abortController?.abort()
    this.state = 'paused'

    if (this.run) {
      await updateRunStatus(this.run.run_id, 'paused')
      this.run.status = 'paused'
      this.eventEmitter?.emit({ type: 'run_paused', cursor: this.run.cursor })
    }
  }

  /**
   * Abort the current run
   */
  async abort(): Promise<void> {
    this.abortController?.abort()
    this.state = 'failed'

    if (this.run) {
      await updateRunStatus(this.run.run_id, 'failed')
      this.run.status = 'failed'
    }

    await this.cleanup()
  }

  /**
   * Main execution loop
   */
  private async executeLoop(): Promise<void> {
    if (!this.run || !this.cursorManager) {
      throw new Error('Run not initialized')
    }

    const startTime = Date.now()
    let cursor = this.run.cursor

    try {
      while (!this.cursorManager.isComplete(cursor)) {
        // Check for abort
        if (this.abortController?.signal.aborted) {
          return
        }

        // Get current task coordinates
        const coords = this.cursorManager.cursorToCoordinates(cursor)
        const model = this.recipe.models[coords.modelIndex]
        const scenario = this.scenarios[coords.scenarioIndex]
        const arm = this.recipe.arms[coords.armIndex] as ArmName

        // Load model if needed
        await this.ensureModelLoaded(model.model_id)

        // Execute the task
        this.eventEmitter?.emit({
          type: 'task_started',
          modelId: model.model_id,
          scenarioId: scenario.scenario_id,
          arm,
          replicate: coords.replicate
        })

        const row = await this.executeTask(scenario, arm, coords.replicate)

        // Save the result
        await addRow(row)
        this.eventEmitter?.emit({ type: 'task_completed', row })

        // Update stats
        if (row.status === 'ok') {
          this.run.stats.ok_count++
        } else {
          this.run.stats.failed_count++
        }

        // Advance cursor
        const nextCursor = this.cursorManager.advance(cursor)
        if (nextCursor) {
          cursor = nextCursor

          // Checkpoint
          if (cursor.completed_tasks % this.options.checkpointInterval === 0) {
            await this.saveCheckpoint(cursor)
          }
        } else {
          // Completed
          break
        }
      }

      // Run completed successfully
      const endTime = Date.now()
      this.run.stats.total_duration_ms = endTime - startTime
      this.run.stats.avg_latency_ms =
        this.run.stats.total_duration_ms / cursor.completed_tasks

      await updateRun(this.run.run_id, {
        status: 'completed',
        ended_at: new Date().toISOString(),
        cursor,
        stats: this.run.stats
      })

      this.state = 'completed'
      this.eventEmitter?.emit({ type: 'run_completed', stats: this.run.stats })
    } catch (error) {
      if (this.abortController?.signal.aborted) {
        return
      }
      throw error
    } finally {
      await this.cleanup()
    }
  }

  /**
   * Execute a single task
   */
  private async executeTask(
    scenario: Scenario,
    arm: ArmName,
    replicate: number
  ): Promise<ResultRow> {
    if (!this.run || !this.provider) {
      throw new Error('Run or provider not initialized')
    }

    const model = this.recipe.models[this.run.cursor.model_index]
    const params = { ...this.recipe.gen_defaults, ...model.params_override }
    const startTime = Date.now()

    // Render the prompt
    const template = arm === 'control' ? this.recipe.templates.control : this.recipe.templates.experiment
    const context = {
      input: scenario.input,
      expected: scenario.expected,
      ...scenario.meta
    }
    const renderedPrompt = renderTemplate(template, context)
    const renderedSystem = this.recipe.templates.system
      ? renderTemplate(this.recipe.templates.system, context)
      : undefined

    this.sequence++

    try {
      // Generate with retry
      const result = await withRetry(
        async () => {
          return this.provider!.generate({
            system: renderedSystem,
            prompt: renderedPrompt,
            params
          })
        },
        this.options.retryPolicy,
        (state) => {
          this.eventEmitter?.emit({
            type: 'task_failed',
            modelId: model.model_id,
            scenarioId: scenario.scenario_id,
            arm,
            replicate,
            error: state.lastError!,
            willRetry: true
          })
        }
      )

      const endTime = Date.now()

      // Compute hashes
      const [promptHash, outputHash] = await Promise.all([
        sha256(renderedPrompt),
        sha256(result.text)
      ])

      return {
        run_id: this.run.run_id,
        sequence: this.sequence,
        recipe_version: this.recipe.recipe_version,
        scenario_id: scenario.scenario_id,
        model_id: model.model_id,
        runtime: this.provider.getRuntimeInfo(),
        arm,
        replicate,
        input: { text: scenario.input },
        rendered: { system: renderedSystem, prompt: renderedPrompt },
        output: { text: result.text, finish_reason: result.finishReason },
        timing_ms: {
          model_load: 0, // Set elsewhere
          ttft: 0, // Not available in batch mode
          total: endTime - startTime
        },
        counts: {
          prompt_tokens: result.usage?.promptTokens,
          output_tokens: result.usage?.outputTokens,
          chars: result.text.length
        },
        status: 'ok',
        params,
        env: this.run.env,
        hashes: { prompt_sha256: promptHash, output_sha256: outputHash },
        meta: scenario.meta
      }
    } catch (error) {
      const endTime = Date.now()
      const err = error instanceof Error ? error : new Error(String(error))

      this.eventEmitter?.emit({
        type: 'task_failed',
        modelId: model.model_id,
        scenarioId: scenario.scenario_id,
        arm,
        replicate,
        error: err,
        willRetry: false
      })

      // Compute hashes
      const promptHash = await sha256(renderedPrompt)

      return {
        run_id: this.run.run_id,
        sequence: this.sequence,
        recipe_version: this.recipe.recipe_version,
        scenario_id: scenario.scenario_id,
        model_id: model.model_id,
        runtime: this.provider?.getRuntimeInfo() ?? {
          name: 'transformersjs',
          backend: 'wasm',
          version: 'unknown'
        },
        arm,
        replicate,
        input: { text: scenario.input },
        rendered: { system: renderedSystem, prompt: renderedPrompt },
        output: { text: '', finish_reason: 'error' },
        timing_ms: {
          model_load: 0,
          ttft: 0,
          total: endTime - startTime
        },
        counts: {
          chars: 0
        },
        status: 'failed',
        error: { code: 'GENERATION_ERROR', message: err.message },
        params,
        env: this.run.env,
        hashes: { prompt_sha256: promptHash, output_sha256: '' },
        meta: scenario.meta
      }
    }
  }

  /**
   * Ensure the required model is loaded
   */
  private async ensureModelLoaded(modelId: string): Promise<void> {
    if (this.currentModelId === modelId && this.provider?.isModelLoaded()) {
      return
    }

    // Unload current model if different
    if (this.provider && this.currentModelId !== modelId) {
      await this.provider.unloadModel()
    }

    // Select runtime for this model
    const model = this.recipe.models.find((m) => m.model_id === modelId)
    const registry = getRuntimeRegistry()
    const selection = await registry.selectRuntime(
      modelId,
      model?.runtime_override ?? (this.recipe.runtime_policy.mode === 'manual' ? this.recipe.runtime_policy.manual_runtime : null)
    )

    if (!selection) {
      throw new Error(`No runtime available for model: ${modelId}`)
    }

    this.provider = selection.provider

    // Set up progress callback
    this.provider.onLoadProgress = (progress) => {
      this.eventEmitter?.emit({
        type: 'model_loading',
        modelId,
        progress
      })
    }

    // Load the model
    const loadStart = Date.now()
    await this.provider.loadModel({
      modelId,
      quantization: model?.quantization
    })

    const loadTime = Date.now() - loadStart
    this.currentModelId = modelId

    this.eventEmitter?.emit({
      type: 'model_loaded',
      modelId,
      loadTimeMs: loadTime
    })

    // Warmup if available
    if (this.provider.warmup) {
      await this.provider.warmup()
    }
  }

  /**
   * Save a checkpoint
   */
  private async saveCheckpoint(cursor: RunCursor): Promise<void> {
    if (!this.run) return

    await updateRunCursor(this.run.run_id, cursor)
    this.run.cursor = cursor

    this.eventEmitter?.emit({ type: 'checkpoint_saved', cursor })
  }

  /**
   * Handle fatal errors
   */
  private async handleFatalError(error: Error): Promise<void> {
    this.state = 'failed'

    if (this.run) {
      await updateRunStatus(this.run.run_id, 'failed')
      this.run.status = 'failed'
      this.eventEmitter?.emit({ type: 'run_failed', error })
    }

    await this.cleanup()
  }

  /**
   * Clean up resources
   */
  private async cleanup(): Promise<void> {
    if (this.provider) {
      try {
        await this.provider.unloadModel()
      } catch {
        // Ignore cleanup errors
      }
      this.provider = null
    }

    this.currentModelId = null
    this.eventEmitter?.clear()
  }

  /**
   * Get environment info
   */
  private getEnvironmentInfo(): EnvironmentInfo {
    return {
      app_version: APP_VERSION,
      user_agent: typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown',
      platform: typeof navigator !== 'undefined' ? navigator.platform : 'unknown'
    }
  }
}

/**
 * Create a new runner engine for a recipe
 */
export function createRunnerEngine(
  recipe: Recipe,
  options?: RunnerEngineOptions
): RunnerEngine {
  return new RunnerEngine(recipe, options)
}
