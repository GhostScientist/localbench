import type { Run, RunCursor, ResultRow, RunStats } from '@/types/result'
import type { ModelLoadProgress, GenerateProgress } from '@/runtime/provider'

export type RunnerEventType =
  | 'run_started'
  | 'run_paused'
  | 'run_resumed'
  | 'run_completed'
  | 'run_failed'
  | 'task_started'
  | 'task_completed'
  | 'task_failed'
  | 'model_loading'
  | 'model_loaded'
  | 'generating'
  | 'checkpoint_saved'

export interface RunnerEventBase {
  type: RunnerEventType
  timestamp: number
  runId: string
}

export interface RunStartedEvent extends RunnerEventBase {
  type: 'run_started'
  run: Run
}

export interface RunPausedEvent extends RunnerEventBase {
  type: 'run_paused'
  cursor: RunCursor
}

export interface RunResumedEvent extends RunnerEventBase {
  type: 'run_resumed'
  cursor: RunCursor
}

export interface RunCompletedEvent extends RunnerEventBase {
  type: 'run_completed'
  stats: RunStats
}

export interface RunFailedEvent extends RunnerEventBase {
  type: 'run_failed'
  error: Error
}

export interface TaskStartedEvent extends RunnerEventBase {
  type: 'task_started'
  modelId: string
  scenarioId: string
  arm: string
  replicate: number
}

export interface TaskCompletedEvent extends RunnerEventBase {
  type: 'task_completed'
  row: ResultRow
}

export interface TaskFailedEvent extends RunnerEventBase {
  type: 'task_failed'
  modelId: string
  scenarioId: string
  arm: string
  replicate: number
  error: Error
  willRetry: boolean
}

export interface ModelLoadingEvent extends RunnerEventBase {
  type: 'model_loading'
  modelId: string
  progress: ModelLoadProgress
}

export interface ModelLoadedEvent extends RunnerEventBase {
  type: 'model_loaded'
  modelId: string
  loadTimeMs: number
}

export interface GeneratingEvent extends RunnerEventBase {
  type: 'generating'
  progress: GenerateProgress
}

export interface CheckpointSavedEvent extends RunnerEventBase {
  type: 'checkpoint_saved'
  cursor: RunCursor
}

export type RunnerEvent =
  | RunStartedEvent
  | RunPausedEvent
  | RunResumedEvent
  | RunCompletedEvent
  | RunFailedEvent
  | TaskStartedEvent
  | TaskCompletedEvent
  | TaskFailedEvent
  | ModelLoadingEvent
  | ModelLoadedEvent
  | GeneratingEvent
  | CheckpointSavedEvent

export type RunnerEventCallback = (event: RunnerEvent) => void

// Distributive conditional type for creating event payloads without timestamp and runId
type DistributiveOmit<T, K extends keyof T> = T extends T ? Omit<T, K> : never
export type RunnerEventPayload = DistributiveOmit<RunnerEvent, 'timestamp' | 'runId'>

export class RunnerEventEmitter {
  private listeners: Set<RunnerEventCallback> = new Set()
  private runId: string

  constructor(runId: string) {
    this.runId = runId
  }

  subscribe(callback: RunnerEventCallback): () => void {
    this.listeners.add(callback)
    return () => this.listeners.delete(callback)
  }

  emit(event: RunnerEventPayload): void {
    const fullEvent = {
      ...event,
      timestamp: Date.now(),
      runId: this.runId
    } as RunnerEvent

    this.listeners.forEach((cb) => {
      try {
        cb(fullEvent)
      } catch (e) {
        console.error('Event listener error:', e)
      }
    })
  }

  clear(): void {
    this.listeners.clear()
  }
}
