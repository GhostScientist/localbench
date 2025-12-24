import { useState, useEffect, useCallback } from 'react'
import { Card, CardContent, CardHeader, Button, Badge } from '@/ui/common'
import {
  runBenchmarkSuite,
  createProfileFromBenchmark,
  type BenchmarkProgress,
  type BenchmarkSuiteResult
} from '@/benchmark'
import {
  createDeviceProfile,
  getActiveDeviceProfile,
  listDeviceProfiles
} from '@/storage/device-profiles'
import { getRuntimeRegistry } from '@/runtime'
import type { DeviceProfile } from '@/types/device'

export default function RuntimeLabPage() {
  const [isRunning, setIsRunning] = useState(false)
  const [progress, setProgress] = useState<BenchmarkProgress | null>(null)
  const [result, setResult] = useState<BenchmarkSuiteResult | null>(null)
  const [activeProfile, setActiveProfile] = useState<DeviceProfile | null>(null)
  const [profiles, setProfiles] = useState<DeviceProfile[]>([])
  const [error, setError] = useState<string | null>(null)

  // Load existing profiles
  useEffect(() => {
    async function loadProfiles() {
      try {
        const active = await getActiveDeviceProfile()
        const all = await listDeviceProfiles()
        setActiveProfile(active ?? null)
        setProfiles(all)

        // Set the registry's device profile for auto-selection
        if (active) {
          getRuntimeRegistry().setDeviceProfile(active)
        }
      } catch (e) {
        console.error('Failed to load profiles:', e)
      }
    }
    loadProfiles()
  }, [])

  const handleRunBenchmark = useCallback(async () => {
    setIsRunning(true)
    setError(null)
    setResult(null)

    try {
      const benchmarkResult = await runBenchmarkSuite((p) => {
        setProgress(p)
      })

      setResult(benchmarkResult)

      // Save as a new device profile
      const profileData = createProfileFromBenchmark(benchmarkResult)
      await createDeviceProfile(profileData)

      // Refresh profiles
      const active = await getActiveDeviceProfile()
      const all = await listDeviceProfiles()
      setActiveProfile(active ?? null)
      setProfiles(all)

      // Update registry
      if (active) {
        getRuntimeRegistry().setDeviceProfile(active)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Benchmark failed')
    } finally {
      setIsRunning(false)
    }
  }, [])

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold">Runtime Lab</h1>
          <p className="text-gray-400 mt-1">
            Benchmark your device and discover the best runtime
          </p>
        </div>
        <Button onClick={handleRunBenchmark} disabled={isRunning}>
          {isRunning ? 'Running...' : 'Run Benchmark'}
        </Button>
      </div>

      {/* Progress */}
      {isRunning && progress && (
        <Card className="mb-6">
          <CardContent>
            <div className="space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-400">{progress.message}</span>
                <span className="text-white font-medium">
                  {Math.round(progress.progress)}%
                </span>
              </div>
              <div className="h-2 bg-gray-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-white transition-all duration-300"
                  style={{ width: `${progress.progress}%` }}
                />
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Error */}
      {error && (
        <Card className="mb-6 border-red-500">
          <CardContent>
            <p className="text-red-500">{error}</p>
          </CardContent>
        </Card>
      )}

      {/* Results */}
      {result && !isRunning && (
        <Card className="mb-6">
          <CardHeader>
            <h2 className="text-lg font-medium">Benchmark Results</h2>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {/* Capabilities */}
              <div className="p-4 bg-gray-900 rounded">
                <h3 className="text-sm font-medium text-gray-300 mb-2">Device Capabilities</h3>
                <div className="flex gap-4">
                  <div className="flex items-center gap-2">
                    <div
                      className={`w-2 h-2 rounded-full ${
                        result.capabilities.webgpu ? 'bg-green-500' : 'bg-red-500'
                      }`}
                    />
                    <span className="text-sm">WebGPU</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div
                      className={`w-2 h-2 rounded-full ${
                        result.capabilities.wasm ? 'bg-green-500' : 'bg-red-500'
                      }`}
                    />
                    <span className="text-sm">WASM</span>
                  </div>
                </div>
                {result.capabilities.notes.length > 0 && (
                  <p className="text-xs text-gray-500 mt-2">
                    {result.capabilities.notes.join(' • ')}
                  </p>
                )}
              </div>

              {/* Benchmark Results Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-700">
                      <th className="text-left py-2 px-3 text-gray-400 font-medium">Runtime</th>
                      <th className="text-left py-2 px-3 text-gray-400 font-medium">Model</th>
                      <th className="text-right py-2 px-3 text-gray-400 font-medium">Load Time</th>
                      <th className="text-right py-2 px-3 text-gray-400 font-medium">TTFT</th>
                      <th className="text-right py-2 px-3 text-gray-400 font-medium">Tokens/sec</th>
                      <th className="text-center py-2 px-3 text-gray-400 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.benchmarks.map((bench, idx) => (
                      <tr key={idx} className="border-b border-gray-800">
                        <td className="py-2 px-3">
                          <div className="flex items-center gap-2">
                            <span className="font-medium">
                              {bench.runtime === 'transformersjs' ? 'Transformers.js' : 'WebLLM'}
                            </span>
                            <Badge variant="default">{bench.backend.toUpperCase()}</Badge>
                          </div>
                        </td>
                        <td className="py-2 px-3 text-gray-400 font-mono text-xs">
                          {bench.model_id.split('/').pop()}
                        </td>
                        <td className="py-2 px-3 text-right">
                          {bench.success ? `${(bench.load_ms / 1000).toFixed(1)}s` : '-'}
                        </td>
                        <td className="py-2 px-3 text-right">
                          {bench.success ? `${bench.ttft_ms}ms` : '-'}
                        </td>
                        <td className="py-2 px-3 text-right font-medium">
                          {bench.success ? bench.tps.toFixed(1) : '-'}
                        </td>
                        <td className="py-2 px-3 text-center">
                          <Badge variant={bench.success ? 'success' : 'error'}>
                            {bench.success ? 'OK' : 'Failed'}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Recommendation */}
              <div className="p-4 bg-gray-900 rounded border border-white">
                <h3 className="text-sm font-medium text-gray-300 mb-2">Recommendation</h3>
                <div className="flex items-center gap-3 mb-3">
                  <span className="text-gray-400">Default Runtime:</span>
                  <Badge variant="success">
                    {result.recommendation.default_runtime === 'transformersjs'
                      ? 'Transformers.js'
                      : 'WebLLM'}
                  </Badge>
                </div>
                <div className="space-y-1">
                  {result.recommendation.rules.map((rule, idx) => (
                    <p key={idx} className="text-sm text-gray-400">
                      • {rule}
                    </p>
                  ))}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Device Profile History */}
      {profiles.length > 0 && (
        <Card>
          <CardHeader>
            <h2 className="text-lg font-medium">Profile History</h2>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {profiles.map((profile) => (
                <div
                  key={profile.device_profile_id}
                  className={`p-3 rounded border ${
                    activeProfile?.device_profile_id === profile.device_profile_id
                      ? 'bg-gray-800 border-white'
                      : 'bg-gray-900 border-gray-700'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs text-gray-500">
                        {profile.device_profile_id.slice(0, 8)}
                      </span>
                      <span className="text-sm">
                        {new Date(profile.created_at).toLocaleDateString()} at{' '}
                        {new Date(profile.created_at).toLocaleTimeString()}
                      </span>
                      {activeProfile?.device_profile_id === profile.device_profile_id && (
                        <Badge variant="success">Active</Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-4 text-sm text-gray-400">
                      <span>
                        Default:{' '}
                        {profile.recommendation.default_runtime === 'transformersjs'
                          ? 'Transformers.js'
                          : 'WebLLM'}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Quick Status (when no results yet) */}
      {!result && !isRunning && profiles.length === 0 && (
        <>
          <Card className="mb-6">
            <CardContent className="text-center py-12">
              <p className="text-gray-400 mb-2">
                Run a benchmark to discover the best runtime for your device
              </p>
              <p className="text-gray-500 text-sm">
                This will test WebGPU and WASM performance
              </p>
            </CardContent>
          </Card>

          <div className="grid grid-cols-2 gap-4">
            <Card>
              <CardContent>
                <h3 className="font-medium mb-2">WebGPU Status</h3>
                <div className="flex items-center gap-2">
                  <div
                    className={`w-2 h-2 rounded-full ${
                      'gpu' in navigator ? 'bg-green-500' : 'bg-red-500'
                    }`}
                  />
                  <span className="text-sm text-gray-400">
                    {'gpu' in navigator ? 'Available' : 'Not available'}
                  </span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent>
                <h3 className="font-medium mb-2">WASM Status</h3>
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-green-500" />
                  <span className="text-sm text-gray-400">Available</span>
                </div>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  )
}
