import type { ArmName, GenerationParams, RuntimeName } from './recipe'

export type RunStatus = 'pending' | 'running' | 'paused' | 'completed' | 'failed'

export interface Run {
  run_id: string
  recipe_id: string
  status: RunStatus
  started_at: string
  ended_at?: string

  cursor: RunCursor
  stats: RunStats

  device_profile_id?: string
  env: EnvironmentInfo
}

export interface RunCursor {
  model_index: number
  scenario_index: number
  arm_index: number
  replicate: number

  total_tasks: number
  completed_tasks: number
}

export interface RunStats {
  ok_count: number
  failed_count: number
  total_duration_ms: number
  avg_latency_ms: number
}

export interface EnvironmentInfo {
  app_version: string
  user_agent: string
  platform: string
}

export type RuntimeBackend = 'webgpu' | 'wasm' | 'webnn'

export interface RuntimeInfo {
  name: RuntimeName
  backend: RuntimeBackend
  version: string
}

export interface ResultRow {
  run_id: string
  sequence: number
  recipe_version: string

  scenario_id: string
  model_id: string
  runtime: RuntimeInfo
  arm: ArmName
  replicate: number

  input: { text: string }
  rendered: { system?: string; prompt: string }
  output: { text: string; finish_reason: 'stop' | 'length' | 'error' }

  timing_ms: TimingInfo
  counts: CountsInfo

  status: 'ok' | 'failed'
  error?: { code: string; message: string }

  params: GenerationParams
  env: EnvironmentInfo

  hashes: { prompt_sha256: string; output_sha256: string }
  meta: Record<string, unknown>
}

export interface TimingInfo {
  model_load: number
  ttft: number
  total: number
}

export interface CountsInfo {
  prompt_tokens?: number
  output_tokens?: number
  chars: number
}

