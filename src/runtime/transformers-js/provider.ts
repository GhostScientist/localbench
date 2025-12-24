import {
  BaseRuntimeProvider,
  type Capabilities,
  type LoadModelSpec,
  type GenerateSpec,
  type GenerateResult
} from '../provider'

// Use a simpler type for the pipeline - we'll cast at runtime
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type TextGenerationPipeline = any

export class TransformersJsProvider extends BaseRuntimeProvider {
  readonly name = 'transformersjs' as const
  readonly version = '3.0.0'

  private pipeline: TextGenerationPipeline | null = null

  async detectCapabilities(): Promise<Capabilities> {
    const notes: string[] = []

    // Check WebGPU availability
    let webgpu = false
    if (typeof navigator !== 'undefined' && 'gpu' in navigator) {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const gpu = (navigator as any).gpu
        const adapter = await gpu.requestAdapter()
        webgpu = adapter !== null
        if (webgpu) {
          notes.push('WebGPU adapter available')
        }
      } catch {
        notes.push('WebGPU check failed')
      }
    }

    // WASM is always available in modern browsers
    const wasm = typeof WebAssembly !== 'undefined'
    if (wasm) {
      notes.push('WebAssembly available')
    }

    return {
      webgpu,
      wasm,
      notes
    }
  }

  async canLoad(modelId: string): Promise<boolean> {
    // Transformers.js can theoretically load any ONNX model from HuggingFace
    // For now, we do a basic validation of the model ID format
    if (!modelId || typeof modelId !== 'string') {
      return false
    }

    // Check if it looks like a valid HF model ID (org/model or just model)
    const parts = modelId.split('/')
    if (parts.length > 2) {
      return false
    }

    // In a production app, we might want to check the HF API
    // For now, we'll optimistically return true
    return true
  }

  async loadModel(spec: LoadModelSpec): Promise<void> {
    this.emitLoadProgress({
      stage: 'downloading',
      progress: 0,
      message: `Loading ${spec.modelId}...`
    })

    try {
      // Dynamic import to lazy-load the library
      const { pipeline, env } = await import('@huggingface/transformers')

      // Configure environment
      env.allowLocalModels = false
      env.useBrowserCache = true

      this.emitLoadProgress({
        stage: 'loading',
        progress: 50,
        message: 'Initializing model...'
      })

      // Create text generation pipeline
      // Note: We use 'text-generation' task for most LLM use cases
      this.pipeline = await pipeline('text-generation', spec.modelId, {
        progress_callback: (progress: { progress?: number; status?: string }) => {
          if (progress.progress !== undefined) {
            this.emitLoadProgress({
              stage: 'loading',
              progress: 50 + (progress.progress * 0.5),
              message: progress.status || 'Loading...'
            })
          }
        }
      })

      this.loadedModelId = spec.modelId
      this.backend = 'wasm'

      this.emitLoadProgress({
        stage: 'ready',
        progress: 100,
        message: 'Model ready'
      })
    } catch (error) {
      this.loadedModelId = null
      this.pipeline = null
      throw new Error(
        `Failed to load model ${spec.modelId}: ${error instanceof Error ? error.message : 'Unknown error'}`
      )
    }
  }

  async unloadModel(): Promise<void> {
    if (this.pipeline) {
      // Dispose of the pipeline to free memory
      try {
        await (this.pipeline as unknown as { dispose?: () => Promise<void> }).dispose?.()
      } catch {
        // Ignore disposal errors
      }
      this.pipeline = null
    }
    this.loadedModelId = null
  }

  async warmup(): Promise<void> {
    if (!this.pipeline) {
      throw new Error('No model loaded')
    }

    // Run a minimal generation to warm up the model
    await this.pipeline('Hello', {
      max_new_tokens: 1,
      do_sample: false
    })
  }

  async generate(spec: GenerateSpec): Promise<GenerateResult> {
    if (!this.pipeline) {
      throw new Error('No model loaded')
    }

    try {
      // Build the full prompt
      let fullPrompt = ''
      if (spec.system) {
        fullPrompt = `${spec.system}\n\n${spec.prompt}`
      } else {
        fullPrompt = spec.prompt
      }

      // Configure generation parameters
      const generateOptions: Record<string, unknown> = {
        max_new_tokens: spec.params.max_tokens,
        temperature: spec.params.temperature,
        top_p: spec.params.top_p,
        do_sample: spec.params.temperature > 0,
        return_full_text: false
      }

      // Note: Seed handling in transformers.js is limited
      // We set it but it may not guarantee reproducibility
      if (spec.params.seed !== undefined) {
        generateOptions.seed = spec.params.seed
      }

      // Generate
      const result = await this.pipeline(fullPrompt, generateOptions)

      // Extract generated text
      let generatedText = ''
      let finishReason: 'stop' | 'length' | 'error' = 'stop'

      if (Array.isArray(result) && result.length > 0) {
        const firstResult = result[0] as { generated_text?: string }
        generatedText = firstResult.generated_text || ''
      }

      // Emit progress for the full generation
      this.emitGenerateProgress({
        tokensGenerated: generatedText.split(/\s+/).length, // Rough token estimate
        text: generatedText
      })

      // Check if we hit the max length
      const roughTokenCount = generatedText.split(/\s+/).length
      if (roughTokenCount >= spec.params.max_tokens * 0.9) {
        finishReason = 'length'
      }

      return {
        text: generatedText,
        finishReason,
        usage: {
          outputTokens: roughTokenCount
        }
      }
    } catch (error) {
      return {
        text: '',
        finishReason: 'error',
        usage: { outputTokens: 0 }
      }
    }
  }
}

// Factory function
export function createTransformersJsProvider(): TransformersJsProvider {
  return new TransformersJsProvider()
}
