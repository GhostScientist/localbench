import type { RuntimeName } from './recipe'
import type { RuntimeBackend } from './result'
import type { Capabilities } from './runtime'

export interface DeviceProfile {
  device_profile_id: string
  created_at: string

  capabilities: Capabilities
  benchmarks: BenchmarkResult[]
  recommendation: RuntimeRecommendation
}

export interface BenchmarkResult {
  runtime: RuntimeName
  backend: RuntimeBackend
  model_id: string

  download_ms?: number
  load_ms: number
  ttft_ms: number
  tps: number

  success: boolean
  error?: string
}

export interface RuntimeRecommendation {
  default_runtime: RuntimeName
  rules: string[]

  thresholds: {
    prefer_webllm_min_tps_ratio: number
    max_load_time_ms: number
  }
}

export interface Manifest {
  run_id: string
  started_at: string
  ended_at: string

  device_profile_id?: string
  recipe_hash: string

  result_count: number
  ok_count: number
  failed_count: number

  app_version: string
  export_timestamp: string
}
