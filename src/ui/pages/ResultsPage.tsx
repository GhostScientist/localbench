import { useState, useEffect, useMemo } from 'react'
import { useParams, Link } from 'react-router-dom'
import { Card, CardContent, CardHeader, Button, Badge, Select } from '@/ui/common'
import { getRun } from '@/storage/runs'
import { getRecipe } from '@/storage/recipes'
import { getRowsByRun } from '@/storage/rows'
import { formatDuration, truncate } from '@/utils'
import type { Recipe } from '@/types/recipe'
import type { Run, ResultRow } from '@/types/result'

type FilterArm = 'all' | 'control' | 'experiment'
type FilterStatus = 'all' | 'ok' | 'failed'

export default function ResultsPage() {
  const { runId } = useParams<{ runId: string }>()
  const [run, setRun] = useState<Run | null>(null)
  const [recipe, setRecipe] = useState<Recipe | null>(null)
  const [rows, setRows] = useState<ResultRow[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Filters
  const [filterArm, setFilterArm] = useState<FilterArm>('all')
  const [filterStatus, setFilterStatus] = useState<FilterStatus>('all')
  const [filterScenario, setFilterScenario] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')

  // Pagination
  const [page, setPage] = useState(0)
  const pageSize = 20

  useEffect(() => {
    async function loadData() {
      if (!runId) return

      try {
        const loadedRun = await getRun(runId)
        if (!loadedRun) {
          setError('Run not found')
          return
        }
        setRun(loadedRun)

        const loadedRecipe = await getRecipe(loadedRun.recipe_id)
        if (!loadedRecipe) {
          setError('Recipe not found')
          return
        }
        setRecipe(loadedRecipe)

        const loadedRows = await getRowsByRun(runId)
        setRows(loadedRows)
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load data')
      } finally {
        setIsLoading(false)
      }
    }

    loadData()
  }, [runId])

  // Get unique scenario IDs for filter
  const scenarioIds = useMemo(() => {
    const ids = new Set(rows.map((r) => r.scenario_id))
    return Array.from(ids).sort()
  }, [rows])

  // Apply filters
  const filteredRows = useMemo(() => {
    return rows.filter((row) => {
      if (filterArm !== 'all' && row.arm !== filterArm) return false
      if (filterStatus !== 'all' && row.status !== filterStatus) return false
      if (filterScenario !== 'all' && row.scenario_id !== filterScenario) return false
      if (searchQuery) {
        const query = searchQuery.toLowerCase()
        const matchesInput = row.input.text.toLowerCase().includes(query)
        const matchesOutput = row.output.text.toLowerCase().includes(query)
        const matchesPrompt = row.rendered.prompt.toLowerCase().includes(query)
        if (!matchesInput && !matchesOutput && !matchesPrompt) return false
      }
      return true
    })
  }, [rows, filterArm, filterStatus, filterScenario, searchQuery])

  // Paginate
  const paginatedRows = useMemo(() => {
    const start = page * pageSize
    return filteredRows.slice(start, start + pageSize)
  }, [filteredRows, page, pageSize])

  const totalPages = Math.ceil(filteredRows.length / pageSize)

  // Calculate stats
  const stats = useMemo(() => {
    const controlRows = rows.filter((r) => r.arm === 'control')
    const experimentRows = rows.filter((r) => r.arm === 'experiment')

    const avgLatency = rows.length > 0
      ? rows.reduce((sum, r) => sum + r.timing_ms.total, 0) / rows.length
      : 0

    const controlOk = controlRows.filter((r) => r.status === 'ok').length
    const experimentOk = experimentRows.filter((r) => r.status === 'ok').length

    return {
      total: rows.length,
      ok: rows.filter((r) => r.status === 'ok').length,
      failed: rows.filter((r) => r.status === 'failed').length,
      avgLatency,
      controlTotal: controlRows.length,
      controlOk,
      experimentTotal: experimentRows.length,
      experimentOk
    }
  }, [rows])

  if (isLoading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-8">
        <div className="text-center py-12 text-gray-400">Loading results...</div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-8">
        <Card>
          <CardContent className="text-center py-12">
            <h2 className="text-xl font-bold text-red-500 mb-2">Error</h2>
            <p className="text-gray-400">{error}</p>
            <Link to="/" className="mt-4 inline-block">
              <Button variant="secondary">Back to Home</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (!run || !recipe) {
    return null
  }

  const successRate = stats.total > 0 ? ((stats.ok / stats.total) * 100).toFixed(1) : '0'

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">{recipe.name}</h1>
          <p className="text-gray-400 text-sm mt-1">
            Run {runId?.slice(0, 8)} - {new Date(run.started_at).toLocaleDateString()}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link to={`/export/${runId}`}>
            <Button>Export & Publish</Button>
          </Link>
        </div>
      </div>

      {/* Summary Stats */}
      <Card className="mb-6">
        <CardHeader>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-medium">Summary</h2>
            <Badge variant={run.status === 'completed' ? 'success' : run.status === 'failed' ? 'error' : 'default'}>
              {run.status.toUpperCase()}
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
            <div className="p-4 bg-gray-800 rounded text-center">
              <div className="text-3xl font-bold">{stats.total}</div>
              <div className="text-sm text-gray-400">Total Results</div>
            </div>
            <div className="p-4 bg-gray-800 rounded text-center">
              <div className="text-3xl font-bold text-green-400">{successRate}%</div>
              <div className="text-sm text-gray-400">Success Rate</div>
            </div>
            <div className="p-4 bg-gray-800 rounded text-center">
              <div className="text-3xl font-bold">{formatDuration(stats.avgLatency)}</div>
              <div className="text-sm text-gray-400">Avg Latency</div>
            </div>
            <div className="p-4 bg-gray-800 rounded text-center">
              <div className="text-3xl font-bold">{formatDuration(run.stats.total_duration_ms)}</div>
              <div className="text-sm text-gray-400">Total Time</div>
            </div>
          </div>

          {/* Arm Comparison */}
          <div className="grid grid-cols-2 gap-4">
            <div className="p-4 bg-gray-900 rounded border border-gray-700">
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-medium">Control</h3>
                <Badge variant="default">Baseline</Badge>
              </div>
              <div className="text-2xl font-bold">
                {stats.controlOk}/{stats.controlTotal}
                <span className="text-sm text-gray-400 font-normal ml-2">
                  ({stats.controlTotal > 0 ? ((stats.controlOk / stats.controlTotal) * 100).toFixed(0) : 0}%)
                </span>
              </div>
            </div>
            <div className="p-4 bg-gray-900 rounded border border-gray-700">
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-medium">Experiment</h3>
                <Badge variant="success">Treatment</Badge>
              </div>
              <div className="text-2xl font-bold">
                {stats.experimentOk}/{stats.experimentTotal}
                <span className="text-sm text-gray-400 font-normal ml-2">
                  ({stats.experimentTotal > 0 ? ((stats.experimentOk / stats.experimentTotal) * 100).toFixed(0) : 0}%)
                </span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Filters */}
      <Card className="mb-6">
        <CardContent>
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex-1 min-w-[200px]">
              <input
                type="text"
                placeholder="Search results..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setPage(0)
                }}
                className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded text-white placeholder-gray-500 focus:outline-none focus:border-white"
              />
            </div>
            <Select
              options={[
                { value: 'all', label: 'All Arms' },
                { value: 'control', label: 'Control' },
                { value: 'experiment', label: 'Experiment' }
              ]}
              value={filterArm}
              onChange={(e) => {
                setFilterArm(e.target.value as FilterArm)
                setPage(0)
              }}
            />
            <Select
              options={[
                { value: 'all', label: 'All Status' },
                { value: 'ok', label: 'Success' },
                { value: 'failed', label: 'Failed' }
              ]}
              value={filterStatus}
              onChange={(e) => {
                setFilterStatus(e.target.value as FilterStatus)
                setPage(0)
              }}
            />
            <Select
              options={[
                { value: 'all', label: 'All Scenarios' },
                ...scenarioIds.map((id) => ({ value: id, label: truncate(id, 20) }))
              ]}
              value={filterScenario}
              onChange={(e) => {
                setFilterScenario(e.target.value)
                setPage(0)
              }}
            />
            <div className="text-sm text-gray-400">
              {filteredRows.length} of {rows.length} results
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Results Table */}
      <Card className="mb-6">
        <CardHeader>
          <h2 className="text-lg font-medium">Results</h2>
        </CardHeader>
        <CardContent>
          {paginatedRows.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              {rows.length === 0 ? 'No results yet' : 'No results match your filters'}
            </div>
          ) : (
            <div className="space-y-4">
              {paginatedRows.map((row) => (
                <div
                  key={`${row.run_id}-${row.sequence}`}
                  className="p-4 bg-gray-800 rounded border-l-4"
                  style={{
                    borderLeftColor: row.status === 'ok' ? '#22c55e' : '#ef4444'
                  }}
                >
                  {/* Row Header */}
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <Badge variant={row.status === 'ok' ? 'success' : 'error'}>
                        {row.status}
                      </Badge>
                      <Badge variant={row.arm === 'control' ? 'default' : 'warning'}>
                        {row.arm}
                      </Badge>
                      <span className="text-xs text-gray-500">#{row.sequence}</span>
                      <span className="text-xs text-gray-500">Rep {row.replicate + 1}</span>
                    </div>
                    <div className="flex items-center gap-4 text-xs text-gray-500">
                      <span>{formatDuration(row.timing_ms.total)}</span>
                      {row.counts.output_tokens && (
                        <span>{row.counts.output_tokens} tokens</span>
                      )}
                    </div>
                  </div>

                  {/* Scenario ID */}
                  <div className="text-xs text-gray-500 mb-2">
                    Scenario: {row.scenario_id}
                  </div>

                  {/* Input */}
                  <div className="mb-3">
                    <div className="text-xs text-gray-500 mb-1">Input</div>
                    <div className="text-sm text-gray-300 bg-gray-900 p-2 rounded">
                      {row.input.text}
                    </div>
                  </div>

                  {/* Rendered Prompt */}
                  <div className="mb-3">
                    <div className="text-xs text-gray-500 mb-1">Rendered Prompt</div>
                    <div className="text-xs text-gray-400 bg-gray-900 p-2 rounded font-mono">
                      {row.rendered.system && (
                        <div className="text-blue-400 mb-1">[System] {truncate(row.rendered.system, 100)}</div>
                      )}
                      {truncate(row.rendered.prompt, 200)}
                    </div>
                  </div>

                  {/* Output */}
                  <div>
                    <div className="text-xs text-gray-500 mb-1">Output</div>
                    {row.status === 'ok' ? (
                      <div className="text-sm text-white bg-gray-900 p-2 rounded">
                        {row.output.text || <span className="text-gray-500 italic">(empty output)</span>}
                      </div>
                    ) : (
                      <div className="text-sm text-red-400 bg-gray-900 p-2 rounded">
                        Error: {row.error?.message || 'Unknown error'}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between mt-6 pt-4 border-t border-gray-700">
              <Button
                variant="secondary"
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={page === 0}
              >
                Previous
              </Button>
              <span className="text-sm text-gray-400">
                Page {page + 1} of {totalPages}
              </span>
              <Button
                variant="secondary"
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                disabled={page >= totalPages - 1}
              >
                Next
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Export CTA */}
      <Card>
        <CardContent>
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-medium">Ready to share your results?</h3>
              <p className="text-sm text-gray-400 mt-1">
                Export your data as JSONL or a complete dataset pack for HuggingFace.
              </p>
            </div>
            <Link to={`/export/${runId}`}>
              <Button>Export & Publish</Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
