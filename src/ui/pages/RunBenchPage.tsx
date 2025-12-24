import { useEffect, useState, useRef } from 'react'
import { useParams, Link, useLocation, useNavigate } from 'react-router-dom'
import { Card, CardContent, CardHeader, Button, Badge } from '@/ui/common'
import { useRunner } from '@/hooks/useRunner'
import { getRun } from '@/storage/runs'
import { getRecipe } from '@/storage/recipes'
import { formatDuration, truncate } from '@/utils'
import type { Recipe } from '@/types/recipe'

export default function RunBenchPage() {
  const { runId, recipeId } = useParams<{ runId?: string; recipeId?: string }>()
  const location = useLocation()
  const navigate = useNavigate()
  const [recipe, setRecipe] = useState<Recipe | null>(null)
  const [isLoadingRecipe, setIsLoadingRecipe] = useState(true)
  const hasStartedRef = useRef(false)

  // Check if this is a "new run" request
  const isNewRun = location.pathname.includes('/run/new/')

  // Load recipe from run or directly from recipeId
  useEffect(() => {
    async function loadRecipe() {
      setIsLoadingRecipe(true)
      try {
        if (isNewRun && recipeId) {
          // Loading recipe directly for new run
          const loadedRecipe = await getRecipe(recipeId)
          setRecipe(loadedRecipe || null)
        } else if (runId) {
          // Loading recipe from existing run
          const run = await getRun(runId)
          if (run) {
            const loadedRecipe = await getRecipe(run.recipe_id)
            setRecipe(loadedRecipe || null)
          }
        }
      } finally {
        setIsLoadingRecipe(false)
      }
    }

    loadRecipe()
  }, [runId, recipeId, isNewRun])

  const {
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
  } = useRunner(recipe, isNewRun ? undefined : runId)

  // Auto-start for new runs
  useEffect(() => {
    if (isNewRun && recipe && !isLoadingRecipe && !hasStartedRef.current && state === 'idle') {
      hasStartedRef.current = true
      start().catch(console.error)
    }
  }, [isNewRun, recipe, isLoadingRecipe, state, start])

  // Update URL when run starts
  useEffect(() => {
    if (isNewRun && run?.run_id) {
      navigate(`/run/${run.run_id}`, { replace: true })
    }
  }, [isNewRun, run?.run_id, navigate])

  if (isLoading || isLoadingRecipe) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="text-center py-12 text-gray-400">
          {isNewRun ? 'Starting run...' : 'Loading run...'}
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <Card>
          <CardContent className="text-center py-12">
            <h2 className="text-xl font-bold text-red-500 mb-2">Error</h2>
            <p className="text-gray-400">{error.message}</p>
            <Link to="/" className="mt-4 inline-block">
              <Button variant="secondary">Back to Home</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    )
  }

  const isRunning = state === 'running'
  const isPaused = state === 'paused'
  const isCompleted = state === 'completed'
  const isFailed = state === 'failed'
  const isIdle = state === 'idle'

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Run Bench</h1>
          <p className="text-gray-400 text-sm mt-1">
            {run?.run_id ? `Run ${run.run_id.slice(0, 8)}` : recipe?.name || 'Starting...'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isIdle && recipe && (
            <Button onClick={start}>Start Run</Button>
          )}
          {isRunning && (
            <>
              <Button variant="secondary" onClick={pause}>
                Pause
              </Button>
              <Button variant="danger" onClick={abort}>
                Abort
              </Button>
            </>
          )}
          {isPaused && (
            <>
              <Button onClick={resume}>Resume</Button>
              <Button variant="danger" onClick={abort}>
                Abort
              </Button>
            </>
          )}
          {(isCompleted || isFailed) && run && (
            <Link to={`/results/${run.run_id}`}>
              <Button>View Results</Button>
            </Link>
          )}
        </div>
      </div>

      {/* Progress Section */}
      <Card className="mb-6">
        <CardHeader>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-medium">Progress</h2>
            <Badge
              variant={
                isCompleted ? 'success' : isFailed ? 'error' : isRunning ? 'default' : 'warning'
              }
            >
              {state.toUpperCase()}
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          {/* Progress Bar */}
          <div className="mb-4">
            <div className="flex items-center justify-between text-sm mb-2">
              <span className="text-gray-400">
                {progress.completedTasks} / {progress.totalTasks} tasks
              </span>
              <span className="text-white font-medium">
                {progress.percentage.toFixed(1)}%
              </span>
            </div>
            <div className="h-2 bg-gray-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-white transition-all duration-300"
                style={{ width: `${progress.percentage}%` }}
              />
            </div>
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-4 gap-4 text-center">
            <div className="p-3 bg-gray-800 rounded">
              <div className="text-2xl font-bold">{progress.okCount}</div>
              <div className="text-xs text-gray-400">Completed</div>
            </div>
            <div className="p-3 bg-gray-800 rounded">
              <div className="text-2xl font-bold text-red-400">{progress.failedCount}</div>
              <div className="text-xs text-gray-400">Failed</div>
            </div>
            <div className="p-3 bg-gray-800 rounded">
              <div className="text-sm font-mono truncate">
                {progress.currentModel ? truncate(progress.currentModel, 20) : '-'}
              </div>
              <div className="text-xs text-gray-400">Current Model</div>
            </div>
            <div className="p-3 bg-gray-800 rounded">
              <div className="text-sm font-mono truncate">
                {progress.currentScenario ? truncate(progress.currentScenario, 15) : '-'}
              </div>
              <div className="text-xs text-gray-400">Current Scenario</div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Live Output */}
      <Card className="mb-6">
        <CardHeader>
          <h2 className="text-lg font-medium">Live Output</h2>
        </CardHeader>
        <CardContent>
          {recentRows.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              {isRunning ? 'Waiting for results...' : isIdle ? 'Run not started yet' : 'No results yet'}
            </div>
          ) : (
            <div className="space-y-3 max-h-96 overflow-y-auto">
              {recentRows.map((row) => (
                <div
                  key={`${row.run_id}-${row.sequence}`}
                  className="p-3 bg-gray-800 rounded border-l-2 border-gray-700"
                  style={{
                    borderLeftColor: row.status === 'ok' ? '#22c55e' : '#ef4444'
                  }}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <Badge variant={row.status === 'ok' ? 'success' : 'error'}>
                        {row.status}
                      </Badge>
                      <span className="text-xs text-gray-500">#{row.sequence}</span>
                      <span className="text-xs text-gray-400">{row.arm}</span>
                    </div>
                    <span className="text-xs text-gray-500">
                      {formatDuration(row.timing_ms.total)}
                    </span>
                  </div>

                  <div className="text-sm">
                    <div className="text-gray-400 mb-1">
                      <span className="text-gray-500">Prompt: </span>
                      {truncate(row.rendered.prompt, 100)}
                    </div>
                    {row.status === 'ok' ? (
                      <div className="text-white font-mono text-xs bg-gray-900 p-2 rounded">
                        {truncate(row.output.text, 200) || <span className="text-gray-500">(empty)</span>}
                      </div>
                    ) : (
                      <div className="text-red-400 text-xs">
                        {row.error?.message || 'Unknown error'}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Event Log */}
      {currentEvent && (
        <Card>
          <CardHeader>
            <h2 className="text-lg font-medium">Latest Event</h2>
          </CardHeader>
          <CardContent>
            <pre className="text-xs font-mono text-gray-400 overflow-x-auto">
              {JSON.stringify(currentEvent, null, 2)}
            </pre>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
