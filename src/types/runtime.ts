// Runtime types are re-exported from @/runtime/provider to avoid duplication.
// This file exists only for backwards compatibility with imports from @/types.

// Re-export everything from the canonical source
export type {
  Capabilities,
  LoadModelSpec,
  GenerateSpec,
  GenerateResult,
  ModelLoadProgress,
  GenerateProgress,
  RuntimeInfo,
  RuntimeProvider
} from '@/runtime/provider'
