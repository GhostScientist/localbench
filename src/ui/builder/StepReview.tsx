import { Input, Textarea, Badge } from '@/ui/common'
import type { Recipe } from '@/types/recipe'

interface StepReviewProps {
  draft: Omit<Recipe, 'recipe_id' | 'created_at' | 'updated_at'>
  scenarioCount: number
  onNameChange: (name: string) => void
  onDescriptionChange: (description: string) => void
}

export default function StepReview({
  draft,
  scenarioCount,
  onNameChange,
  onDescriptionChange
}: StepReviewProps) {
  const totalRuns =
    scenarioCount * draft.models.length * draft.arms.length * draft.replicates

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4">
        <Input
          label="Experiment Name"
          placeholder="Give your experiment a name..."
          value={draft.name}
          onChange={(e) => onNameChange(e.target.value)}
        />
      </div>

      <Textarea
        label="Description (optional)"
        placeholder="Describe what you're testing..."
        value={draft.description}
        onChange={(e) => onDescriptionChange(e.target.value)}
        className="h-24"
      />

      <div className="p-4 bg-gray-900 rounded border border-gray-700">
        <h4 className="text-sm font-medium mb-4">Experiment Summary</h4>

        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-gray-400">Scenarios:</span>
            <span className="ml-2 text-white">{scenarioCount}</span>
          </div>
          <div>
            <span className="text-gray-400">Models:</span>
            <span className="ml-2 text-white">{draft.models.length}</span>
          </div>
          <div>
            <span className="text-gray-400">Arms:</span>
            <span className="ml-2 text-white">
              {draft.arms.join(', ')}
            </span>
          </div>
          <div>
            <span className="text-gray-400">Replicates:</span>
            <span className="ml-2 text-white">{draft.replicates}</span>
          </div>
          <div>
            <span className="text-gray-400">Runtime:</span>
            <span className="ml-2 text-white">
              {draft.runtime_policy.mode === 'auto'
                ? 'Auto'
                : draft.runtime_policy.manual_runtime}
            </span>
          </div>
          <div>
            <span className="text-gray-400">Temperature:</span>
            <span className="ml-2 text-white">{draft.gen_defaults.temperature}</span>
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-gray-700">
          <div className="flex items-center justify-between">
            <span className="text-gray-400">Total generations:</span>
            <Badge variant={totalRuns > 1000 ? 'warning' : 'default'}>
              {totalRuns.toLocaleString()}
            </Badge>
          </div>
          <p className="text-xs text-gray-500 mt-1">
            = {scenarioCount} scenarios × {draft.models.length} models × {draft.arms.length} arms ×{' '}
            {draft.replicates} replicates
          </p>
        </div>
      </div>

      <div>
        <h4 className="text-sm font-medium text-gray-300 mb-3">Models</h4>
        <div className="flex flex-wrap gap-2">
          {draft.models.map((model) => (
            <Badge key={model.model_id}>{model.model_id}</Badge>
          ))}
        </div>
      </div>

      <div>
        <h4 className="text-sm font-medium text-gray-300 mb-3">Templates Preview</h4>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-gray-500 mb-1">Control</label>
            <pre className="text-xs bg-gray-900 border border-gray-700 rounded p-2 overflow-auto max-h-24">
              {draft.templates.control || '-'}
            </pre>
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Experiment</label>
            <pre className="text-xs bg-gray-900 border border-gray-700 rounded p-2 overflow-auto max-h-24">
              {draft.templates.experiment || '-'}
            </pre>
          </div>
        </div>
      </div>

      {!draft.name.trim() && (
        <div className="p-3 bg-yellow-900/20 border border-yellow-800 rounded text-sm text-yellow-400">
          Please enter an experiment name to continue
        </div>
      )}
    </div>
  )
}
