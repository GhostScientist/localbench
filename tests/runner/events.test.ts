import { describe, it, expect, vi } from 'vitest'
import { RunnerEventEmitter, type RunnerEvent } from '@/runner/events'
import type { Run, RunCursor, RunStats, ResultRow } from '@/types/result'

// Helper to create a minimal run
function createTestRun(): Run {
  return {
    run_id: 'test-run-id',
    recipe_id: 'test-recipe-id',
    status: 'running',
    started_at: new Date().toISOString(),
    cursor: {
      model_index: 0,
      scenario_index: 0,
      arm_index: 0,
      replicate: 0,
      total_tasks: 10,
      completed_tasks: 0
    },
    stats: {
      ok_count: 0,
      failed_count: 0,
      total_duration_ms: 0,
      avg_latency_ms: 0
    },
    env: {
      app_version: '0.1.0',
      user_agent: 'test',
      platform: 'test'
    }
  }
}

// Helper to create a minimal result row
function createTestRow(): ResultRow {
  return {
    run_id: 'test-run-id',
    sequence: 1,
    recipe_version: '1.0',
    scenario_id: 'scenario-1',
    model_id: 'model-1',
    runtime: { name: 'transformersjs', backend: 'wasm', version: '3.0.0' },
    arm: 'control',
    replicate: 0,
    input: { text: 'test input' },
    rendered: { prompt: 'test prompt' },
    output: { text: 'test output', finish_reason: 'stop' },
    timing_ms: { model_load: 100, ttft: 50, total: 500 },
    counts: { chars: 11 },
    status: 'ok',
    params: { temperature: 0.7, top_p: 0.9, max_tokens: 256 },
    env: { app_version: '0.1.0', user_agent: 'test', platform: 'test' },
    hashes: { prompt_sha256: 'abc', output_sha256: 'def' },
    meta: {}
  }
}

describe('RunnerEventEmitter', () => {
  describe('subscribe', () => {
    it('should add a listener', () => {
      const emitter = new RunnerEventEmitter('test-run-id')
      const callback = vi.fn()

      emitter.subscribe(callback)
      emitter.emit({ type: 'run_started', run: createTestRun() })

      expect(callback).toHaveBeenCalledTimes(1)
    })

    it('should return an unsubscribe function', () => {
      const emitter = new RunnerEventEmitter('test-run-id')
      const callback = vi.fn()

      const unsubscribe = emitter.subscribe(callback)
      unsubscribe()
      emitter.emit({ type: 'run_started', run: createTestRun() })

      expect(callback).not.toHaveBeenCalled()
    })

    it('should support multiple listeners', () => {
      const emitter = new RunnerEventEmitter('test-run-id')
      const callback1 = vi.fn()
      const callback2 = vi.fn()

      emitter.subscribe(callback1)
      emitter.subscribe(callback2)
      emitter.emit({ type: 'run_started', run: createTestRun() })

      expect(callback1).toHaveBeenCalledTimes(1)
      expect(callback2).toHaveBeenCalledTimes(1)
    })
  })

  describe('emit', () => {
    it('should add timestamp to event', () => {
      const emitter = new RunnerEventEmitter('test-run-id')
      const callback = vi.fn()

      const beforeTime = Date.now()
      emitter.subscribe(callback)
      emitter.emit({ type: 'run_started', run: createTestRun() })
      const afterTime = Date.now()

      const event = callback.mock.calls[0][0] as RunnerEvent
      expect(event.timestamp).toBeGreaterThanOrEqual(beforeTime)
      expect(event.timestamp).toBeLessThanOrEqual(afterTime)
    })

    it('should add runId to event', () => {
      const emitter = new RunnerEventEmitter('my-run-id')
      const callback = vi.fn()

      emitter.subscribe(callback)
      emitter.emit({ type: 'run_started', run: createTestRun() })

      const event = callback.mock.calls[0][0] as RunnerEvent
      expect(event.runId).toBe('my-run-id')
    })

    it('should emit run_started event', () => {
      const emitter = new RunnerEventEmitter('test-run-id')
      const callback = vi.fn()
      const run = createTestRun()

      emitter.subscribe(callback)
      emitter.emit({ type: 'run_started', run })

      const event = callback.mock.calls[0][0] as RunnerEvent
      expect(event.type).toBe('run_started')
      if (event.type === 'run_started') {
        expect(event.run).toBe(run)
      }
    })

    it('should emit run_paused event', () => {
      const emitter = new RunnerEventEmitter('test-run-id')
      const callback = vi.fn()
      const cursor: RunCursor = {
        model_index: 1,
        scenario_index: 2,
        arm_index: 0,
        replicate: 1,
        total_tasks: 10,
        completed_tasks: 5
      }

      emitter.subscribe(callback)
      emitter.emit({ type: 'run_paused', cursor })

      const event = callback.mock.calls[0][0] as RunnerEvent
      expect(event.type).toBe('run_paused')
      if (event.type === 'run_paused') {
        expect(event.cursor).toBe(cursor)
      }
    })

    it('should emit run_completed event', () => {
      const emitter = new RunnerEventEmitter('test-run-id')
      const callback = vi.fn()
      const stats: RunStats = {
        ok_count: 8,
        failed_count: 2,
        total_duration_ms: 5000,
        avg_latency_ms: 500
      }

      emitter.subscribe(callback)
      emitter.emit({ type: 'run_completed', stats })

      const event = callback.mock.calls[0][0] as RunnerEvent
      expect(event.type).toBe('run_completed')
      if (event.type === 'run_completed') {
        expect(event.stats).toBe(stats)
      }
    })

    it('should emit run_failed event', () => {
      const emitter = new RunnerEventEmitter('test-run-id')
      const callback = vi.fn()
      const error = new Error('Test error')

      emitter.subscribe(callback)
      emitter.emit({ type: 'run_failed', error })

      const event = callback.mock.calls[0][0] as RunnerEvent
      expect(event.type).toBe('run_failed')
      if (event.type === 'run_failed') {
        expect(event.error).toBe(error)
      }
    })

    it('should emit task_started event', () => {
      const emitter = new RunnerEventEmitter('test-run-id')
      const callback = vi.fn()

      emitter.subscribe(callback)
      emitter.emit({
        type: 'task_started',
        modelId: 'model-1',
        scenarioId: 'scenario-1',
        arm: 'control',
        replicate: 0
      })

      const event = callback.mock.calls[0][0] as RunnerEvent
      expect(event.type).toBe('task_started')
      if (event.type === 'task_started') {
        expect(event.modelId).toBe('model-1')
        expect(event.scenarioId).toBe('scenario-1')
        expect(event.arm).toBe('control')
        expect(event.replicate).toBe(0)
      }
    })

    it('should emit task_completed event', () => {
      const emitter = new RunnerEventEmitter('test-run-id')
      const callback = vi.fn()
      const row = createTestRow()

      emitter.subscribe(callback)
      emitter.emit({ type: 'task_completed', row })

      const event = callback.mock.calls[0][0] as RunnerEvent
      expect(event.type).toBe('task_completed')
      if (event.type === 'task_completed') {
        expect(event.row).toBe(row)
      }
    })

    it('should emit task_failed event', () => {
      const emitter = new RunnerEventEmitter('test-run-id')
      const callback = vi.fn()
      const error = new Error('Generation failed')

      emitter.subscribe(callback)
      emitter.emit({
        type: 'task_failed',
        modelId: 'model-1',
        scenarioId: 'scenario-1',
        arm: 'control',
        replicate: 0,
        error,
        willRetry: true
      })

      const event = callback.mock.calls[0][0] as RunnerEvent
      expect(event.type).toBe('task_failed')
      if (event.type === 'task_failed') {
        expect(event.modelId).toBe('model-1')
        expect(event.error).toBe(error)
        expect(event.willRetry).toBe(true)
      }
    })

    it('should emit model_loading event', () => {
      const emitter = new RunnerEventEmitter('test-run-id')
      const callback = vi.fn()

      emitter.subscribe(callback)
      emitter.emit({
        type: 'model_loading',
        modelId: 'model-1',
        progress: { stage: 'downloading', progress: 50, message: 'Loading...' }
      })

      const event = callback.mock.calls[0][0] as RunnerEvent
      expect(event.type).toBe('model_loading')
      if (event.type === 'model_loading') {
        expect(event.modelId).toBe('model-1')
        expect(event.progress.stage).toBe('downloading')
        expect(event.progress.progress).toBe(50)
      }
    })

    it('should emit model_loaded event', () => {
      const emitter = new RunnerEventEmitter('test-run-id')
      const callback = vi.fn()

      emitter.subscribe(callback)
      emitter.emit({
        type: 'model_loaded',
        modelId: 'model-1',
        loadTimeMs: 3000
      })

      const event = callback.mock.calls[0][0] as RunnerEvent
      expect(event.type).toBe('model_loaded')
      if (event.type === 'model_loaded') {
        expect(event.modelId).toBe('model-1')
        expect(event.loadTimeMs).toBe(3000)
      }
    })

    it('should emit checkpoint_saved event', () => {
      const emitter = new RunnerEventEmitter('test-run-id')
      const callback = vi.fn()
      const cursor: RunCursor = {
        model_index: 1,
        scenario_index: 2,
        arm_index: 0,
        replicate: 1,
        total_tasks: 10,
        completed_tasks: 5
      }

      emitter.subscribe(callback)
      emitter.emit({ type: 'checkpoint_saved', cursor })

      const event = callback.mock.calls[0][0] as RunnerEvent
      expect(event.type).toBe('checkpoint_saved')
      if (event.type === 'checkpoint_saved') {
        expect(event.cursor).toBe(cursor)
      }
    })

    it('should catch and log listener errors', () => {
      const emitter = new RunnerEventEmitter('test-run-id')
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
      const errorCallback = vi.fn().mockImplementation(() => {
        throw new Error('Listener error')
      })
      const successCallback = vi.fn()

      emitter.subscribe(errorCallback)
      emitter.subscribe(successCallback)
      emitter.emit({ type: 'run_started', run: createTestRun() })

      // Error callback threw, but success callback should still run
      expect(errorCallback).toHaveBeenCalledTimes(1)
      expect(successCallback).toHaveBeenCalledTimes(1)
      expect(consoleError).toHaveBeenCalledWith('Event listener error:', expect.any(Error))

      consoleError.mockRestore()
    })
  })

  describe('clear', () => {
    it('should remove all listeners', () => {
      const emitter = new RunnerEventEmitter('test-run-id')
      const callback1 = vi.fn()
      const callback2 = vi.fn()

      emitter.subscribe(callback1)
      emitter.subscribe(callback2)
      emitter.clear()
      emitter.emit({ type: 'run_started', run: createTestRun() })

      expect(callback1).not.toHaveBeenCalled()
      expect(callback2).not.toHaveBeenCalled()
    })
  })
})
