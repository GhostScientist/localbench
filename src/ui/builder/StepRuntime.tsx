import { useEffect, useState } from 'react'
import { Select, Badge } from '@/ui/common'
import { getRuntimeRegistry } from '@/runtime'
import type { RuntimePolicy, RuntimeName } from '@/types/recipe'

interface StepRuntimeProps {
  policy: RuntimePolicy
  onChange: (policy: RuntimePolicy) => void
}

interface RuntimeStatus {
  transformersjs: { available: boolean; notes: string[] }
  webllm: { available: boolean; notes: string[] }
}

export default function StepRuntime({ policy, onChange }: StepRuntimeProps) {
  const [runtimeStatus, setRuntimeStatus] = useState<RuntimeStatus>({
    transformersjs: { available: false, notes: ['Checking...'] },
    webllm: { available: false, notes: ['Checking...'] }
  })
  const [isChecking, setIsChecking] = useState(true)

  useEffect(() => {
    async function checkCapabilities() {
      setIsChecking(true)
      try {
        const registry = getRuntimeRegistry()
        const caps = await registry.getAllCapabilities()

        const tjsCaps = caps.get('transformersjs')
        const webllmCaps = caps.get('webllm')

        setRuntimeStatus({
          transformersjs: {
            available: tjsCaps?.wasm ?? false,
            notes: tjsCaps?.notes ?? ['Not available']
          },
          webllm: {
            available: webllmCaps?.webgpu ?? false,
            notes: webllmCaps?.notes ?? ['Not available']
          }
        })
      } catch (e) {
        console.error('Failed to check runtime capabilities:', e)
      } finally {
        setIsChecking(false)
      }
    }

    checkCapabilities()
  }, [])

  return (
    <div className="space-y-6">
      <div>
        <Select
          label="Runtime Selection Mode"
          options={[
            { value: 'auto', label: 'Auto (Recommended)' },
            { value: 'manual', label: 'Manual' }
          ]}
          value={policy.mode}
          onChange={(e) =>
            onChange({
              ...policy,
              mode: e.target.value as 'auto' | 'manual'
            })
          }
        />
        <p className="mt-2 text-sm text-gray-400">
          {policy.mode === 'auto'
            ? 'The best runtime will be selected based on your device capabilities and model requirements.'
            : 'You choose which runtime to use for all models.'}
        </p>
      </div>

      {policy.mode === 'manual' && (
        <div>
          <Select
            label="Runtime"
            options={[
              { value: 'transformersjs', label: 'Transformers.js (WASM)' },
              { value: 'webllm', label: 'WebLLM (WebGPU)' }
            ]}
            value={policy.manual_runtime || 'transformersjs'}
            onChange={(e) =>
              onChange({
                ...policy,
                manual_runtime: e.target.value as RuntimeName
              })
            }
          />
          {policy.manual_runtime === 'webllm' && !runtimeStatus.webllm.available && (
            <p className="mt-2 text-sm text-yellow-500">
              Warning: WebGPU is not available on this device. The run may fail.
            </p>
          )}
        </div>
      )}

      <div className="p-4 bg-gray-900 rounded border border-gray-700">
        <h4 className="text-sm font-medium mb-3">
          Runtime Availability
          {isChecking && <span className="text-gray-500 ml-2">(checking...)</span>}
        </h4>

        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <div
              className={`w-2 h-2 rounded-full mt-2 ${
                runtimeStatus.transformersjs.available ? 'bg-green-500' : 'bg-red-500'
              }`}
            />
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <h5 className="font-medium">Transformers.js</h5>
                <Badge variant={runtimeStatus.transformersjs.available ? 'success' : 'error'}>
                  {runtimeStatus.transformersjs.available ? 'Available' : 'Unavailable'}
                </Badge>
              </div>
              <p className="text-sm text-gray-400">
                Runs on any browser using WebAssembly. Slower but widely compatible.
              </p>
              {runtimeStatus.transformersjs.notes.length > 0 && (
                <p className="text-xs text-gray-500 mt-1">
                  {runtimeStatus.transformersjs.notes.join(' • ')}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div
              className={`w-2 h-2 rounded-full mt-2 ${
                runtimeStatus.webllm.available ? 'bg-green-500' : 'bg-yellow-500'
              }`}
            />
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <h5 className="font-medium">WebLLM</h5>
                <Badge variant={runtimeStatus.webllm.available ? 'success' : 'warning'}>
                  {runtimeStatus.webllm.available ? 'Available' : 'No WebGPU'}
                </Badge>
              </div>
              <p className="text-sm text-gray-400">
                Uses GPU acceleration for faster inference. Requires WebGPU support.
              </p>
              {runtimeStatus.webllm.notes.length > 0 && (
                <p className="text-xs text-gray-500 mt-1">
                  {runtimeStatus.webllm.notes.join(' • ')}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-gray-700">
          <p className="text-sm text-gray-400">
            Tip: Use the <strong>Runtime Lab</strong> to benchmark your device and see which
            runtime performs best.
          </p>
        </div>
      </div>
    </div>
  )
}
