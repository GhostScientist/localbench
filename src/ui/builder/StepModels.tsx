import { useState } from 'react'
import { Input, Button } from '@/ui/common'
import type { ModelConfig, GenerationParams } from '@/types/recipe'

interface StepModelsProps {
  models: ModelConfig[]
  genDefaults: GenerationParams
  onChange: (models: ModelConfig[]) => void
  onDefaultsChange: (defaults: GenerationParams) => void
}

const SUGGESTED_MODELS = [
  { id: 'Xenova/gpt2', label: 'GPT-2 (Small)', size: '124M' },
  { id: 'Xenova/distilgpt2', label: 'DistilGPT-2', size: '82M' },
  { id: 'Xenova/TinyLlama-1.1B-Chat-v1.0', label: 'TinyLlama 1.1B', size: '1.1B' },
  { id: 'Xenova/Phi-3-mini-4k-instruct', label: 'Phi-3 Mini', size: '3.8B' }
]

export default function StepModels({
  models,
  genDefaults,
  onChange,
  onDefaultsChange
}: StepModelsProps) {
  const [newModelId, setNewModelId] = useState('')

  const addModel = (modelId: string) => {
    if (!modelId.trim()) return
    if (models.some((m) => m.model_id === modelId)) return

    onChange([
      ...models,
      {
        model_id: modelId.trim(),
        runtime_override: null,
        params_override: {}
      }
    ])
    setNewModelId('')
  }

  const removeModel = (modelId: string) => {
    onChange(models.filter((m) => m.model_id !== modelId))
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-sm font-medium text-gray-300 mb-3">Add Models</h3>

        <div className="flex gap-2 mb-4">
          <Input
            placeholder="Enter HuggingFace model ID (e.g., Xenova/gpt2)"
            value={newModelId}
            onChange={(e) => setNewModelId(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                addModel(newModelId)
              }
            }}
          />
          <Button onClick={() => addModel(newModelId)} disabled={!newModelId.trim()}>
            Add
          </Button>
        </div>

        <div className="flex flex-wrap gap-2 mb-4">
          <span className="text-sm text-gray-400 mr-2">Suggestions:</span>
          {SUGGESTED_MODELS.map((model) => {
            const isAdded = models.some((m) => m.model_id === model.id)
            return (
              <button
                key={model.id}
                onClick={() => addModel(model.id)}
                disabled={isAdded}
                className={`px-3 py-1 text-sm rounded border transition-colors ${
                  isAdded
                    ? 'bg-gray-800 text-gray-500 border-gray-700 cursor-not-allowed'
                    : 'bg-transparent text-gray-300 border-gray-700 hover:border-white hover:text-white'
                }`}
              >
                {model.label}
                <span className="ml-1 text-gray-500">({model.size})</span>
              </button>
            )
          })}
        </div>
      </div>

      {models.length > 0 && (
        <div>
          <h3 className="text-sm font-medium text-gray-300 mb-3">
            Selected Models ({models.length})
          </h3>
          <div className="space-y-2">
            {models.map((model, index) => (
              <div
                key={model.model_id}
                className="flex items-center justify-between p-3 bg-gray-900 border border-gray-700 rounded"
              >
                <div className="flex items-center gap-3">
                  <span className="text-gray-500 text-sm w-6">{index + 1}.</span>
                  <code className="text-sm">{model.model_id}</code>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => removeModel(model.model_id)}
                >
                  Remove
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div>
        <h3 className="text-sm font-medium text-gray-300 mb-3">Generation Defaults</h3>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm text-gray-400 mb-1">Temperature</label>
            <Input
              type="number"
              min="0"
              max="2"
              step="0.1"
              value={genDefaults.temperature}
              onChange={(e) =>
                onDefaultsChange({ ...genDefaults, temperature: parseFloat(e.target.value) || 0 })
              }
            />
          </div>
          <div>
            <label className="block text-sm text-gray-400 mb-1">Top P</label>
            <Input
              type="number"
              min="0"
              max="1"
              step="0.1"
              value={genDefaults.top_p}
              onChange={(e) =>
                onDefaultsChange({ ...genDefaults, top_p: parseFloat(e.target.value) || 0 })
              }
            />
          </div>
          <div>
            <label className="block text-sm text-gray-400 mb-1">Max Tokens</label>
            <Input
              type="number"
              min="1"
              max="4096"
              value={genDefaults.max_tokens}
              onChange={(e) =>
                onDefaultsChange({ ...genDefaults, max_tokens: parseInt(e.target.value) || 256 })
              }
            />
          </div>
          <div>
            <label className="block text-sm text-gray-400 mb-1">Seed (for reproducibility)</label>
            <Input
              type="number"
              min="0"
              value={genDefaults.seed ?? ''}
              placeholder="Optional"
              onChange={(e) =>
                onDefaultsChange({
                  ...genDefaults,
                  seed: e.target.value ? parseInt(e.target.value) : undefined
                })
              }
            />
          </div>
        </div>
      </div>

      {models.length === 0 && (
        <div className="text-center py-8 text-gray-500">
          Add at least one model to continue
        </div>
      )}
    </div>
  )
}
