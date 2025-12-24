import {
  BaseRuntimeProvider,
  type Capabilities,
  type LoadModelSpec,
  type GenerateSpec,
  type GenerateResult
} from '../provider'

// WebLLM types - use dynamic import to avoid bundling issues
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type MLCEngine = any

// Common WebLLM models that are known to work well
export const WEBLLM_SUPPORTED_MODELS = [
  'Llama-3.2-1B-Instruct-q4f32_1-MLC',
  'Llama-3.2-3B-Instruct-q4f32_1-MLC',
  'Llama-3.1-8B-Instruct-q4f32_1-MLC',
  'Mistral-7B-Instruct-v0.3-q4f32_1-MLC',
  'Phi-3.5-mini-instruct-q4f32_1-MLC',
  'Qwen2.5-1.5B-Instruct-q4f32_1-MLC',
  'Qwen2.5-3B-Instruct-q4f32_1-MLC',
  'gemma-2-2b-it-q4f32_1-MLC',
  'TinyLlama-1.1B-Chat-v1.0-q4f32_1-MLC'
]

export class WebLLMProvider extends BaseRuntimeProvider {
  readonly name = 'webllm' as const
  readonly version = '0.2.0'

  private engine: MLCEngine | null = null

  async detectCapabilities(): Promise<Capabilities> {
    const notes: string[] = []

    // Check WebGPU availability
    let webgpu = false
    if (typeof navigator !== 'undefined' && 'gpu' in navigator) {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const gpu = (navigator as any).gpu
        const adapter = await gpu.requestAdapter()

        if (adapter) {
          webgpu = true

          // Get device info for notes
          const info = await adapter.requestAdapterInfo?.()
          if (info) {
            notes.push(`GPU: ${info.vendor || 'Unknown'} ${info.device || ''}`.trim())
          }
          notes.push('WebGPU available')
        } else {
          notes.push('WebGPU adapter not available')
        }
      } catch (e) {
        notes.push(`WebGPU check failed: ${e instanceof Error ? e.message : 'Unknown'}`)
      }
    } else {
      notes.push('WebGPU not supported in this browser')
    }

    return {
      webgpu,
      wasm: false, // WebLLM uses WebGPU, not WASM
      notes
    }
  }

  async canLoad(modelId: string): Promise<boolean> {
    // First check if WebGPU is available
    const caps = await this.detectCapabilities()
    if (!caps.webgpu) {
      return false
    }

    // Check if the model is in our supported list
    // WebLLM uses specific model names with quantization suffixes
    if (WEBLLM_SUPPORTED_MODELS.includes(modelId)) {
      return true
    }

    // Also accept models that look like MLC model IDs
    if (modelId.includes('-MLC') || modelId.includes('-q4f')) {
      return true
    }

    return false
  }

  async loadModel(spec: LoadModelSpec): Promise<void> {
    // Verify WebGPU is available
    const caps = await this.detectCapabilities()
    if (!caps.webgpu) {
      throw new Error('WebGPU is required for WebLLM but is not available')
    }

    this.emitLoadProgress({
      stage: 'downloading',
      progress: 0,
      message: `Loading ${spec.modelId}...`
    })

    try {
      // Dynamic import to lazy-load the library
      const webllm = await import('@mlc-ai/web-llm')

      // Create engine with progress callback
      this.engine = await webllm.CreateMLCEngine(spec.modelId, {
        initProgressCallback: (progress: { progress: number; text: string }) => {
          this.emitLoadProgress({
            stage: progress.progress < 1 ? 'downloading' : 'loading',
            progress: progress.progress * 100,
            message: progress.text
          })
        }
      })

      this.loadedModelId = spec.modelId
      this.backend = 'webgpu'

      this.emitLoadProgress({
        stage: 'ready',
        progress: 100,
        message: 'Model ready'
      })
    } catch (error) {
      this.loadedModelId = null
      this.engine = null
      throw new Error(
        `Failed to load model ${spec.modelId}: ${error instanceof Error ? error.message : 'Unknown error'}`
      )
    }
  }

  async unloadModel(): Promise<void> {
    if (this.engine) {
      try {
        await this.engine.unload()
      } catch {
        // Ignore unload errors
      }
      this.engine = null
    }
    this.loadedModelId = null
  }

  async warmup(): Promise<void> {
    if (!this.engine) {
      throw new Error('No model loaded')
    }

    // Run a minimal generation to warm up
    await this.engine.chat.completions.create({
      messages: [{ role: 'user', content: 'Hi' }],
      max_tokens: 1,
      temperature: 0
    })
  }

  async generate(spec: GenerateSpec): Promise<GenerateResult> {
    if (!this.engine) {
      throw new Error('No model loaded')
    }

    try {
      // Build messages array for chat completion
      const messages: Array<{ role: 'system' | 'user'; content: string }> = []

      if (spec.system) {
        messages.push({ role: 'system', content: spec.system })
      }

      messages.push({ role: 'user', content: spec.prompt })

      // Create chat completion
      const response = await this.engine.chat.completions.create({
        messages,
        max_tokens: spec.params.max_tokens,
        temperature: spec.params.temperature,
        top_p: spec.params.top_p,
        seed: spec.params.seed,
        stream: false
      })

      const choice = response.choices?.[0]
      const generatedText = choice?.message?.content || ''
      const finishReason = choice?.finish_reason === 'length' ? 'length' : 'stop'

      // Emit progress
      this.emitGenerateProgress({
        tokensGenerated: response.usage?.completion_tokens || 0,
        text: generatedText
      })

      return {
        text: generatedText,
        finishReason,
        usage: {
          promptTokens: response.usage?.prompt_tokens,
          outputTokens: response.usage?.completion_tokens
        }
      }
    } catch (error) {
      console.error('WebLLM generation error:', error)
      return {
        text: '',
        finishReason: 'error',
        usage: { outputTokens: 0 }
      }
    }
  }
}

// Factory function
export function createWebLLMProvider(): WebLLMProvider {
  return new WebLLMProvider()
}
