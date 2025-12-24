export * from './provider'
export * from './registry'
export { TransformersJsProvider, createTransformersJsProvider } from './transformers-js'
export { WebLLMProvider, createWebLLMProvider, WEBLLM_SUPPORTED_MODELS } from './webllm'

import { getRuntimeRegistry } from './registry'
import { createTransformersJsProvider } from './transformers-js'
import { createWebLLMProvider } from './webllm'

/**
 * Initialize the runtime registry with all available providers
 */
export function initializeRuntimeRegistry(): void {
  const registry = getRuntimeRegistry()

  // Register Transformers.js provider (WASM-based, widely compatible)
  registry.register(createTransformersJsProvider())

  // Register WebLLM provider (WebGPU-based, higher performance)
  registry.register(createWebLLMProvider())
}
