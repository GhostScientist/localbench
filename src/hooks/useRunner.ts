import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Recipe } from '@/types/recipe'
import type { Run, ResultRow } from '@/types/result'
import { RunnerEngine, createRunnerEngine, type RunnerState } from '@/runner/engine'
import type { RunnerEvent } from '@/runner/events'
import { getRun } from '@/storage/runs'
import { getRowsByRun } from '@/storage/rows'

export interface RunnerProgress {
  completedTasks: number
  totalTasks: number
  percentage: number
  currentModel: string | null
  currentScenario: string | null
  okCount: number
  failedCount: number
}

export interface UseRunnerReturn {
  run: Run | null
  state: RunnerState
  progress: RunnerProgress
  recentRows: ResultRow[]
  currentEvent: RunnerEvent | null
  isLoading: boolean
  error: Error | null

  start: () => Promise<void>
  pause: () => Promise<void>
  resume: () => Promise<void>
  abort: () => Promise<void>
}

const INITIAL_PROGRESS: RunnerProgress = {
  completedTasks: 0,
  totalTasks: 0,
  percentage: 0,
  currentModel: null,
  currentScenario: null,
  okCount: 0,
  failedCount: 0
}

export function useRunner(recipe: Recipe | null, runId?: string): UseRunnerReturn {
  const navigate = useNavigate()
  const engineRef = useRef<RunnerEngine | null>(null)

  const [run, setRun] = useState<Run | null>(null)
  const [state, setState] = useState<RunnerState>('idle')
  const [progress, setProgress] = useState<RunnerProgress>(INITIAL_PROGRESS)
  const [recentRows, setRecentRows] = useState<ResultRow[]>([])
  const [currentEvent, setCurrentEvent] = useState<RunnerEvent | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)

  // Load existing run if resuming
  useEffect(() => {
    async function loadRun() {
      if (!runId) {
        setIsLoading(false)
        return
      }

      try {
        const existingRun = await getRun(runId)
        if (existingRun) {
          setRun(existingRun)
          setProgress({
            completedTasks: existingRun.cursor.completed_tasks,
            totalTasks: existingRun.cursor.total_tasks,
            percentage: (existingRun.cursor.completed_tasks / existingRun.cursor.total_tasks) * 100,
            currentModel: null,
            currentScenario: null,
            okCount: existingRun.stats.ok_count,
            failedCount: existingRun.stats.failed_count
          })

          // Load recent rows
          const rows = await getRowsByRun(runId)
          setRecentRows(rows.slice(-10))

          if (existingRun.status === 'running' || existingRun.status === 'paused') {
            setState(existingRun.status === 'running' ? 'running' : 'paused')
          } else if (existingRun.status === 'completed') {
            setState('completed')
          } else if (existingRun.status === 'failed') {
            setState('failed')
          }
        }
      } catch (e) {
        setError(e instanceof Error ? e : new Error('Failed to load run'))
      } finally {
        setIsLoading(false)
      }
    }

    loadRun()
  }, [runId])

  // Handle events from the engine
  const handleEvent = useCallback((event: RunnerEvent) => {
    setCurrentEvent(event)

    switch (event.type) {
      case 'run_started':
        setRun(event.run)
        setProgress({
          completedTasks: 0,
          totalTasks: event.run.cursor.total_tasks,
          percentage: 0,
          currentModel: null,
          currentScenario: null,
          okCount: 0,
          failedCount: 0
        })
        break

      case 'task_started':
        setProgress((prev) => ({
          ...prev,
          currentModel: event.modelId,
          currentScenario: event.scenarioId
        }))
        break

      case 'task_completed':
        setProgress((prev) => {
          const newCompleted = prev.completedTasks + 1
          return {
            ...prev,
            completedTasks: newCompleted,
            percentage: (newCompleted / prev.totalTasks) * 100,
            okCount: event.row.status === 'ok' ? prev.okCount + 1 : prev.okCount,
            failedCount: event.row.status === 'failed' ? prev.failedCount + 1 : prev.failedCount
          }
        })
        setRecentRows((prev) => [...prev.slice(-9), event.row])
        break

      case 'task_failed':
        if (!event.willRetry) {
          setProgress((prev) => ({
            ...prev,
            failedCount: prev.failedCount + 1
          }))
        }
        break

      case 'run_completed':
        setState('completed')
        break

      case 'run_failed':
        setState('failed')
        setError(event.error)
        break

      case 'run_paused':
        setState('paused')
        break

      case 'run_resumed':
        setState('running')
        break
    }
  }, [])

  const start = useCallback(async () => {
    if (!recipe) {
      setError(new Error('No recipe provided'))
      return
    }

    try {
      setError(null)
      const engine = createRunnerEngine(recipe)
      engineRef.current = engine

      // Subscribe to events
      engine.subscribe(handleEvent)

      setState('running')
      const newRunId = await engine.start()

      // Navigate to the run page
      navigate(`/run/${newRunId}`, { replace: true })
    } catch (e) {
      setError(e instanceof Error ? e : new Error('Failed to start run'))
      setState('failed')
    }
  }, [recipe, handleEvent, navigate])

  const pause = useCallback(async () => {
    try {
      await engineRef.current?.pause()
    } catch (e) {
      setError(e instanceof Error ? e : new Error('Failed to pause run'))
    }
  }, [])

  const resume = useCallback(async () => {
    if (!recipe || !runId) {
      setError(new Error('No recipe or run ID'))
      return
    }

    try {
      setError(null)
      const engine = createRunnerEngine(recipe)
      engineRef.current = engine

      engine.subscribe(handleEvent)
      await engine.resume(runId)
      setState('running')
    } catch (e) {
      setError(e instanceof Error ? e : new Error('Failed to resume run'))
      setState('failed')
    }
  }, [recipe, runId, handleEvent])

  const abort = useCallback(async () => {
    try {
      await engineRef.current?.abort()
      setState('failed')
    } catch (e) {
      setError(e instanceof Error ? e : new Error('Failed to abort run'))
    }
  }, [])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      engineRef.current?.pause()
    }
  }, [])

  return {
    run,
    state,
    progress,
    recentRows,
    currentEvent,
    isLoading,
    error,
    start,
    pause,
    resume,
    abort
  }
}
