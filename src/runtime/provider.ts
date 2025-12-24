import type { GenerationParams, RuntimeName } from '@/types/recipe'
import type { RuntimeBackend, RuntimeInfo } from '@/types/result'

// Re-export RuntimeInfo for convenience
export type { RuntimeInfo }

export interface Capabilities {
  webgpu: boolean
  wasm: boolean
  webnn?: boolean
  notes: string[]
}

export interface LoadModelSpec {
  modelId: string
  quantization?: string
  contextLength?: number
}

export interface GenerateSpec {
  system?: string
  prompt: string
  params: GenerationParams
}

export interface GenerateResult {
  text: string
  finishReason: 'stop' | 'length' | 'error'
  usage?: {
    promptTokens?: number
    outputTokens?: number
  }
}

export interface ModelLoadProgress {
  stage: 'downloading' | 'loading' | 'ready'
  progress: number
  message?: string
}

export interface GenerateProgress {
  tokensGenerated: number
  text: string
}

export interface RuntimeProvider {
  readonly name: RuntimeName
  readonly version: string

  /**
   * Detect available capabilities on this device
   */
  detectCapabilities(): Promise<Capabilities>

  /**
   * Check if this provider can load the given model
   */
  canLoad(modelId: string): Promise<boolean>

  /**
   * Load a model into memory
   */
  loadModel(spec: LoadModelSpec): Promise<void>

  /**
   * Unload the current model from memory
   */
  unloadModel(): Promise<void>

  /**
   * Optional warmup step after loading
   */
  warmup?(): Promise<void>

  /**
   * Generate text from a prompt
   */
  generate(spec: GenerateSpec): Promise<GenerateResult>

  /**
   * Get info about the currently loaded runtime
   */
  getRuntimeInfo(): RuntimeInfo

  /**
   * Check if a model is currently loaded
   */
  isModelLoaded(): boolean

  /**
   * Get the currently loaded model ID
   */
  getLoadedModelId(): string | null

  // Event callbacks
  onLoadProgress?: (progress: ModelLoadProgress) => void
  onGenerateProgress?: (progress: GenerateProgress) => void
}

/**
 * Base class for runtime providers with common functionality
 */
export abstract class BaseRuntimeProvider implements RuntimeProvider {
  abstract readonly name: RuntimeName
  abstract readonly version: string

  protected loadedModelId: string | null = null
  protected backend: RuntimeBackend = 'wasm'

  onLoadProgress?: (progress: ModelLoadProgress) => void
  onGenerateProgress?: (progress: GenerateProgress) => void

  abstract detectCapabilities(): Promise<Capabilities>
  abstract canLoad(modelId: string): Promise<boolean>
  abstract loadModel(spec: LoadModelSpec): Promise<void>
  abstract unloadModel(): Promise<void>
  abstract generate(spec: GenerateSpec): Promise<GenerateResult>

  getRuntimeInfo(): RuntimeInfo {
    return {
      name: this.name,
      backend: this.backend,
      version: this.version
    }
  }

  isModelLoaded(): boolean {
    return this.loadedModelId !== null
  }

  getLoadedModelId(): string | null {
    return this.loadedModelId
  }

  protected emitLoadProgress(progress: ModelLoadProgress): void {
    this.onLoadProgress?.(progress)
  }

  protected emitGenerateProgress(progress: GenerateProgress): void {
    this.onGenerateProgress?.(progress)
  }
}
