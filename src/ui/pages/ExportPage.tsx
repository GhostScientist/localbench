import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { Card, CardContent, CardHeader, Button, Badge } from '@/ui/common'
import { getRun } from '@/storage/runs'
import { getRecipe } from '@/storage/recipes'
import { getRowCount } from '@/storage/rows'
import { downloadJSONL, downloadExportPack } from '@/export'
import type { Recipe } from '@/types/recipe'
import type { Run } from '@/types/result'

export default function ExportPage() {
  const { runId } = useParams<{ runId: string }>()
  const [run, setRun] = useState<Run | null>(null)
  const [recipe, setRecipe] = useState<Recipe | null>(null)
  const [rowCount, setRowCount] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [isExporting, setIsExporting] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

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

        const count = await getRowCount(runId)
        setRowCount(count)
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load data')
      } finally {
        setIsLoading(false)
      }
    }

    loadData()
  }, [runId])

  const handleExportJSONL = async () => {
    if (!runId || !recipe) return

    setIsExporting('jsonl')
    try {
      const safeName = recipe.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 50)
      await downloadJSONL(runId, `${safeName}-results.jsonl`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export failed')
    } finally {
      setIsExporting(null)
    }
  }

  const handleExportZip = async () => {
    if (!recipe || !run) return

    setIsExporting('zip')
    try {
      await downloadExportPack(recipe, run)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export failed')
    } finally {
      setIsExporting(null)
    }
  }

  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="text-center py-12 text-gray-400">Loading export options...</div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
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

  const successRate = run.cursor.total_tasks > 0
    ? ((run.stats.ok_count / run.cursor.total_tasks) * 100).toFixed(1)
    : '0'

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Export Results</h1>
          <p className="text-gray-400 text-sm mt-1">{recipe.name}</p>
        </div>
        <Link to={`/results/${runId}`}>
          <Button variant="secondary">Back to Results</Button>
        </Link>
      </div>

      {/* Run Summary */}
      <Card className="mb-6">
        <CardHeader>
          <h2 className="text-lg font-medium">Run Summary</h2>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-4 gap-4 text-center">
            <div className="p-3 bg-gray-800 rounded">
              <div className="text-2xl font-bold">{rowCount.toLocaleString()}</div>
              <div className="text-xs text-gray-400">Total Rows</div>
            </div>
            <div className="p-3 bg-gray-800 rounded">
              <div className="text-2xl font-bold">{run.stats.ok_count.toLocaleString()}</div>
              <div className="text-xs text-gray-400">Successful</div>
            </div>
            <div className="p-3 bg-gray-800 rounded">
              <div className="text-2xl font-bold text-red-400">{run.stats.failed_count.toLocaleString()}</div>
              <div className="text-xs text-gray-400">Failed</div>
            </div>
            <div className="p-3 bg-gray-800 rounded">
              <div className="text-2xl font-bold">{successRate}%</div>
              <div className="text-xs text-gray-400">Success Rate</div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Export Options */}
      <Card className="mb-6">
        <CardHeader>
          <h2 className="text-lg font-medium">Export Options</h2>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {/* JSONL Export */}
            <div className="flex items-center justify-between p-4 bg-gray-800 rounded">
              <div>
                <h3 className="font-medium">Results (JSONL)</h3>
                <p className="text-sm text-gray-400 mt-1">
                  Raw experiment results in JSON Lines format. One row per line.
                </p>
              </div>
              <Button
                onClick={handleExportJSONL}
                disabled={isExporting !== null}
              >
                {isExporting === 'jsonl' ? 'Exporting...' : 'Download'}
              </Button>
            </div>

            {/* Full Export Pack */}
            <div className="flex items-center justify-between p-4 bg-gray-800 rounded border border-white">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-medium">Full Export Pack</h3>
                  <Badge variant="success">Recommended</Badge>
                </div>
                <p className="text-sm text-gray-400 mt-1">
                  Complete ZIP with results, manifest, README, and recipe config.
                </p>
                <p className="text-xs text-gray-500 mt-1">
                  Includes: results.jsonl, manifest.json, README.md, recipe.json
                </p>
              </div>
              <Button
                onClick={handleExportZip}
                disabled={isExporting !== null}
              >
                {isExporting === 'zip' ? 'Exporting...' : 'Download ZIP'}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Publish Instructions */}
      <Card>
        <CardHeader>
          <h2 className="text-lg font-medium">Publish to HuggingFace</h2>
        </CardHeader>
        <CardContent>
          <div className="p-4 bg-gray-900 rounded border border-gray-700">
            <p className="text-sm text-gray-300 mb-4">
              To publish your dataset to HuggingFace Hub:
            </p>
            <ol className="list-decimal list-inside text-sm text-gray-300 mb-4 space-y-2">
              <li>Download the Full Export Pack (ZIP) above</li>
              <li>Extract the ZIP to a folder</li>
              <li>Run the commands below</li>
            </ol>
            <div className="bg-black p-3 rounded font-mono text-sm overflow-x-auto">
              <div className="text-gray-500"># Install huggingface_hub if needed</div>
              <div className="text-green-400">pip install -U huggingface_hub</div>
              <div className="text-gray-500 mt-3"># Login to HuggingFace</div>
              <div className="text-green-400">huggingface-cli login</div>
              <div className="text-gray-500 mt-3"># Navigate to extracted folder</div>
              <div className="text-green-400">cd ~/Downloads/{recipe.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-{run.run_id.slice(0, 8)}</div>
              <div className="text-gray-500 mt-3"># Upload (replace YOUR_USERNAME)</div>
              <div className="text-green-400">
                huggingface-cli upload YOUR_USERNAME/{recipe.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')} . --repo-type=dataset
              </div>
            </div>
            <div className="mt-4 p-3 bg-gray-800 rounded text-xs">
              <div className="text-gray-400 mb-2">Example with your dataset:</div>
              <code className="text-blue-400 break-all">
                huggingface-cli upload GhostScientist/{recipe.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')} . --repo-type=dataset
              </code>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
