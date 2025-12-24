import type { BenchmarkResult, DeviceProfile, RuntimeRecommendation } from '@/types/device'
import type { Capabilities } from '@/runtime/provider'
import { getRuntimeRegistry } from '@/runtime/registry'

// Small, fast-loading models for benchmarking
const BENCHMARK_MODELS = {
  transformersjs: 'Xenova/distilgpt2', // Small distilGPT-2 model for WASM testing
  webllm: 'TinyLlama-1.1B-Chat-v1.0-q4f32_1-MLC' // Small model for WebGPU testing
} as const

// Benchmark prompt
const BENCHMARK_PROMPT = 'The quick brown fox'
const BENCHMARK_MAX_TOKENS = 20

export interface BenchmarkProgress {
  stage: 'detecting' | 'benchmarking' | 'complete'
  runtime?: 'transformersjs' | 'webllm'
  step?: 'loading' | 'warming' | 'generating'
  progress: number
  message: string
}

export interface BenchmarkSuiteResult {
  capabilities: Capabilities
  benchmarks: BenchmarkResult[]
  recommendation: RuntimeRecommendation
}

/**
 * Run the full benchmark suite to evaluate runtime performance
 */
export async function runBenchmarkSuite(
  onProgress?: (progress: BenchmarkProgress) => void
): Promise<BenchmarkSuiteResult> {
  const registry = getRuntimeRegistry()

  // Step 1: Detect capabilities
  onProgress?.({
    stage: 'detecting',
    progress: 0,
    message: 'Detecting device capabilities...'
  })

  const allCaps = await registry.getAllCapabilities()
  const tjsCaps = allCaps.get('transformersjs')
  const webllmCaps = allCaps.get('webllm')

  // Merge capabilities
  const capabilities: Capabilities = {
    webgpu: webllmCaps?.webgpu ?? false,
    wasm: tjsCaps?.wasm ?? true,
    notes: [
      ...(tjsCaps?.notes ?? []),
      ...(webllmCaps?.notes ?? [])
    ]
  }

  onProgress?.({
    stage: 'detecting',
    progress: 10,
    message: `WebGPU: ${capabilities.webgpu ? 'Yes' : 'No'}, WASM: ${capabilities.wasm ? 'Yes' : 'No'}`
  })

  const benchmarks: BenchmarkResult[] = []

  // Step 2: Benchmark Transformers.js (WASM)
  if (capabilities.wasm) {
    try {
      const tjsResult = await benchmarkRuntime(
        'transformersjs',
        BENCHMARK_MODELS.transformersjs,
        (step, progress) => {
          onProgress?.({
            stage: 'benchmarking',
            runtime: 'transformersjs',
            step,
            progress: 10 + progress * 0.4, // 10-50%
            message: `Transformers.js: ${step}...`
          })
        }
      )
      benchmarks.push(tjsResult)
    } catch (error) {
      benchmarks.push({
        runtime: 'transformersjs',
        backend: 'wasm',
        model_id: BENCHMARK_MODELS.transformersjs,
        load_ms: 0,
        ttft_ms: 0,
        tps: 0,
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      })
    }
  }

  // Step 3: Benchmark WebLLM (WebGPU)
  if (capabilities.webgpu) {
    try {
      const webllmResult = await benchmarkRuntime(
        'webllm',
        BENCHMARK_MODELS.webllm,
        (step, progress) => {
          onProgress?.({
            stage: 'benchmarking',
            runtime: 'webllm',
            step,
            progress: 50 + progress * 0.4, // 50-90%
            message: `WebLLM: ${step}...`
          })
        }
      )
      benchmarks.push(webllmResult)
    } catch (error) {
      benchmarks.push({
        runtime: 'webllm',
        backend: 'webgpu',
        model_id: BENCHMARK_MODELS.webllm,
        load_ms: 0,
        ttft_ms: 0,
        tps: 0,
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      })
    }
  }

  // Step 4: Generate recommendation
  onProgress?.({
    stage: 'complete',
    progress: 95,
    message: 'Generating recommendations...'
  })

  const recommendation = generateRecommendation(capabilities, benchmarks)

  onProgress?.({
    stage: 'complete',
    progress: 100,
    message: 'Benchmark complete!'
  })

  return {
    capabilities,
    benchmarks,
    recommendation
  }
}

/**
 * Benchmark a single runtime
 */
async function benchmarkRuntime(
  runtimeName: 'transformersjs' | 'webllm',
  modelId: string,
  onStep: (step: 'loading' | 'warming' | 'generating', progress: number) => void
): Promise<BenchmarkResult> {
  const registry = getRuntimeRegistry()
  const provider = registry.getProvider(runtimeName)

  if (!provider) {
    throw new Error(`Runtime ${runtimeName} not registered`)
  }

  const backend = runtimeName === 'webllm' ? 'webgpu' : 'wasm'

  // Load model
  onStep('loading', 0)
  const loadStart = performance.now()

  await provider.loadModel({ modelId })

  const loadMs = performance.now() - loadStart
  onStep('loading', 100)

  try {
    // Warmup
    onStep('warming', 0)
    if (provider.warmup) {
      await provider.warmup()
    } else {
      // Do a warmup generation
      await provider.generate({
        prompt: 'Hi',
        params: { max_tokens: 1, temperature: 0, top_p: 1 }
      })
    }
    onStep('warming', 100)

    // Benchmark generation
    onStep('generating', 0)

    const genStart = performance.now()
    const result = await provider.generate({
      prompt: BENCHMARK_PROMPT,
      params: {
        max_tokens: BENCHMARK_MAX_TOKENS,
        temperature: 0.7,
        top_p: 0.9
      }
    })
    const genEnd = performance.now()

    const totalGenMs = genEnd - genStart
    const outputTokens = result.usage?.outputTokens ?? result.text.split(/\s+/).length
    const tps = outputTokens / (totalGenMs / 1000)

    // Rough TTFT estimate (first 20% of generation time for first token)
    const ttftMs = totalGenMs * 0.2

    onStep('generating', 100)

    return {
      runtime: runtimeName,
      backend,
      model_id: modelId,
      load_ms: Math.round(loadMs),
      ttft_ms: Math.round(ttftMs),
      tps: Math.round(tps * 10) / 10,
      success: true
    }
  } finally {
    // Always unload model after benchmark
    await provider.unloadModel()
  }
}

/**
 * Generate runtime recommendations based on benchmark results
 */
function generateRecommendation(
  capabilities: Capabilities,
  benchmarks: BenchmarkResult[]
): RuntimeRecommendation {
  const rules: string[] = []

  // Default thresholds
  const thresholds = {
    prefer_webllm_min_tps_ratio: 1.5, // WebLLM must be 1.5x faster to prefer it
    max_load_time_ms: 60000 // Max 60 seconds load time
  }

  // Find successful benchmarks
  const tjsResult = benchmarks.find((b) => b.runtime === 'transformersjs' && b.success)
  const webllmResult = benchmarks.find((b) => b.runtime === 'webllm' && b.success)

  // Determine default runtime
  let defaultRuntime: 'transformersjs' | 'webllm' = 'transformersjs'

  if (!capabilities.wasm) {
    if (capabilities.webgpu && webllmResult) {
      defaultRuntime = 'webllm'
      rules.push('WASM unavailable, using WebLLM')
    } else {
      rules.push('No compatible runtime available')
    }
  } else if (capabilities.webgpu && webllmResult && tjsResult) {
    // Both available - compare performance
    const tpsRatio = webllmResult.tps / tjsResult.tps

    if (tpsRatio >= thresholds.prefer_webllm_min_tps_ratio) {
      defaultRuntime = 'webllm'
      rules.push(`WebLLM is ${tpsRatio.toFixed(1)}x faster (${webllmResult.tps} vs ${tjsResult.tps} tokens/sec)`)
    } else {
      rules.push(`Transformers.js preferred (WebLLM only ${tpsRatio.toFixed(1)}x faster)`)
    }

    // Check load times
    if (webllmResult.load_ms > thresholds.max_load_time_ms) {
      if (defaultRuntime === 'webllm') {
        defaultRuntime = 'transformersjs'
        rules.push(`WebLLM load time too slow (${(webllmResult.load_ms / 1000).toFixed(1)}s)`)
      }
    }
  } else if (tjsResult) {
    rules.push('Only Transformers.js available')
  } else if (webllmResult) {
    defaultRuntime = 'webllm'
    rules.push('Only WebLLM available')
  } else {
    rules.push('No successful benchmarks')
  }

  return {
    default_runtime: defaultRuntime,
    rules,
    thresholds
  }
}

/**
 * Create a device profile from benchmark results
 */
export function createProfileFromBenchmark(result: BenchmarkSuiteResult): Omit<DeviceProfile, 'device_profile_id' | 'created_at'> {
  return {
    capabilities: result.capabilities,
    benchmarks: result.benchmarks,
    recommendation: result.recommendation
  }
}
