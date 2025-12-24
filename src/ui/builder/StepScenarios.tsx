import { FileDropzone, Select, Badge, Button } from '@/ui/common'
import type { ImportState } from '@/hooks/useFileImport'
import type { FieldMap, Scenario } from '@/types/recipe'

interface StepScenariosProps {
  fileImport: ImportState
  fieldMap: FieldMap
  scenarios: Omit<Scenario, 'recipe_id'>[]
  onFileImport: (file: File) => Promise<void>
  onFieldMapChange: (fieldMap: FieldMap) => void
  onLoadDemo?: () => void
}

export default function StepScenarios({
  fileImport,
  fieldMap,
  scenarios,
  onFileImport,
  onFieldMapChange,
  onLoadDemo
}: StepScenariosProps) {
  const fields = fileImport.parseResult?.fields || []
  const hasFields = fields.length > 0
  const hasDemoData = scenarios.length > 0 && !fileImport.parseResult

  const fieldOptions = [
    { value: '', label: 'Select field...' },
    ...fields.map((f) => ({ value: f, label: f }))
  ]

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-medium text-gray-300">Import Scenarios</h3>
          {onLoadDemo && !hasDemoData && (
            <Button variant="ghost" size="sm" onClick={onLoadDemo}>
              Load Demo Data
            </Button>
          )}
        </div>
        <FileDropzone
          onFile={onFileImport}
          disabled={fileImport.isLoading}
        />

        {fileImport.isLoading && (
          <p className="text-sm text-gray-400 mt-2">Parsing file...</p>
        )}

        {fileImport.error && (
          <p className="text-sm text-red-500 mt-2">{fileImport.error.message}</p>
        )}

        {fileImport.parseResult && (
          <div className="mt-4 p-3 bg-gray-900 rounded border border-gray-700">
            <div className="flex items-center gap-4 text-sm">
              <span className="text-gray-400">
                File: <span className="text-white">{fileImport.file?.name}</span>
              </span>
              <Badge>{fileImport.parseResult.rows.length} rows</Badge>
              <Badge>{fields.length} fields</Badge>
            </div>

            {fileImport.parseResult.errors.length > 0 && (
              <div className="mt-2 text-sm text-yellow-500">
                {fileImport.parseResult.errors.length} parsing warnings
              </div>
            )}
          </div>
        )}

        {hasDemoData && (
          <div className="mt-4 p-3 bg-gray-900 rounded border border-gray-700">
            <div className="flex items-center gap-4 text-sm">
              <span className="text-gray-400">
                Source: <span className="text-white">Demo Data</span>
              </span>
              <Badge>{scenarios.length} scenarios</Badge>
              <Badge variant="success">Ready</Badge>
            </div>
          </div>
        )}
      </div>

      {hasFields && (
        <div>
          <h3 className="text-sm font-medium text-gray-300 mb-3">Field Mapping</h3>
          <div className="grid grid-cols-2 gap-4">
            <Select
              label="ID Field"
              options={fieldOptions}
              value={fieldMap.id}
              onChange={(e) =>
                onFieldMapChange({ ...fieldMap, id: e.target.value })
              }
            />

            <Select
              label="Input Field (required)"
              options={fieldOptions}
              value={fieldMap.input}
              onChange={(e) =>
                onFieldMapChange({ ...fieldMap, input: e.target.value })
              }
            />

            <Select
              label="Expected Output Field (optional)"
              options={fieldOptions}
              value={fieldMap.expected || ''}
              onChange={(e) =>
                onFieldMapChange({
                  ...fieldMap,
                  expected: e.target.value || undefined
                })
              }
            />
          </div>

          <div className="mt-4">
            <label className="block text-sm font-medium text-gray-300 mb-2">
              Metadata Fields (optional)
            </label>
            <div className="flex flex-wrap gap-2">
              {fields
                .filter(
                  (f) =>
                    f !== fieldMap.id &&
                    f !== fieldMap.input &&
                    f !== fieldMap.expected
                )
                .map((field) => {
                  const isSelected = fieldMap.meta.includes(field)
                  return (
                    <button
                      key={field}
                      type="button"
                      onClick={() =>
                        onFieldMapChange({
                          ...fieldMap,
                          meta: isSelected
                            ? fieldMap.meta.filter((f) => f !== field)
                            : [...fieldMap.meta, field]
                        })
                      }
                      className={`px-3 py-1 text-sm rounded border transition-colors ${
                        isSelected
                          ? 'bg-white text-black border-white'
                          : 'bg-transparent text-gray-400 border-gray-700 hover:border-gray-500'
                      }`}
                    >
                      {field}
                    </button>
                  )
                })}
            </div>
          </div>
        </div>
      )}

      {scenarios.length > 0 && (fieldMap.input || hasDemoData) && (
        <div>
          <h3 className="text-sm font-medium text-gray-300 mb-3">Preview</h3>
          <div className="border border-gray-700 rounded overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-800">
                <tr>
                  <th className="px-3 py-2 text-left text-gray-400 font-medium">ID</th>
                  <th className="px-3 py-2 text-left text-gray-400 font-medium">Input</th>
                  {fieldMap.expected && (
                    <th className="px-3 py-2 text-left text-gray-400 font-medium">Expected</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800">
                {scenarios.slice(0, 5).map((scenario) => (
                  <tr key={scenario.scenario_id}>
                    <td className="px-3 py-2 font-mono text-xs text-gray-500">
                      {scenario.scenario_id.slice(0, 8)}
                    </td>
                    <td className="px-3 py-2 truncate max-w-xs">
                      {scenario.input}
                    </td>
                    {fieldMap.expected && (
                      <td className="px-3 py-2 truncate max-w-xs text-gray-400">
                        {scenario.expected || '-'}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            {scenarios.length > 5 && (
              <div className="px-3 py-2 text-sm text-gray-500 bg-gray-900 border-t border-gray-800">
                + {scenarios.length - 5} more scenarios
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
