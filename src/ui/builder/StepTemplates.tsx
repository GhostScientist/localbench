import { useState, useMemo } from 'react'
import { Textarea } from '@/ui/common'
import { renderTemplate, extractVariables } from '@/utils/template'
import type { PromptTemplates, Scenario } from '@/types/recipe'

interface StepTemplatesProps {
  templates: PromptTemplates
  sampleScenario?: Omit<Scenario, 'recipe_id'>
  onChange: (templates: PromptTemplates) => void
}

export default function StepTemplates({
  templates,
  sampleScenario,
  onChange
}: StepTemplatesProps) {
  const [activeTab, setActiveTab] = useState<'control' | 'experiment' | 'system'>('control')

  const sampleContext = useMemo(() => {
    if (!sampleScenario) {
      return { input: '<sample input text>' }
    }
    return {
      input: sampleScenario.input,
      expected: sampleScenario.expected,
      ...sampleScenario.meta
    }
  }, [sampleScenario])

  const currentTemplate =
    activeTab === 'system'
      ? templates.system || ''
      : activeTab === 'control'
      ? templates.control
      : templates.experiment

  const preview = useMemo(() => {
    if (!currentTemplate.trim()) return ''
    try {
      return renderTemplate(currentTemplate, sampleContext)
    } catch {
      return 'Error rendering template'
    }
  }, [currentTemplate, sampleContext])

  const variables = useMemo(() => extractVariables(currentTemplate), [currentTemplate])

  const handleChange = (value: string) => {
    onChange({
      ...templates,
      [activeTab]: value
    })
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="flex border-b border-gray-700 mb-4">
          {(['control', 'experiment', 'system'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                activeTab === tab
                  ? 'border-white text-white'
                  : 'border-transparent text-gray-400 hover:text-white'
              }`}
            >
              {tab === 'system' ? 'System (optional)' : tab.charAt(0).toUpperCase() + tab.slice(1)}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <Textarea
              label="Template"
              value={currentTemplate}
              onChange={(e) => handleChange(e.target.value)}
              placeholder={
                activeTab === 'system'
                  ? 'Optional system prompt...'
                  : 'Enter your prompt template using {{variable}} syntax...'
              }
              className="h-48"
            />

            {variables.length > 0 && (
              <div className="mt-2 text-sm text-gray-400">
                Variables:{' '}
                {variables.map((v, i) => (
                  <span key={v}>
                    <code className="text-white bg-gray-800 px-1 rounded">{`{{${v}}}`}</code>
                    {i < variables.length - 1 ? ', ' : ''}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">
              Preview
            </label>
            <div className="h-48 bg-gray-900 border border-gray-700 rounded p-3 overflow-auto">
              <pre className="text-sm text-gray-300 whitespace-pre-wrap font-mono">
                {preview || <span className="text-gray-500">Preview will appear here...</span>}
              </pre>
            </div>
            {sampleScenario && (
              <p className="mt-2 text-sm text-gray-500">
                Using first scenario as sample data
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="p-4 bg-gray-900 rounded border border-gray-700">
        <h4 className="text-sm font-medium mb-2">Template Tips</h4>
        <ul className="text-sm text-gray-400 space-y-1">
          <li>
            • Use <code className="text-white bg-gray-800 px-1 rounded">{`{{input}}`}</code> to
            insert the scenario input text
          </li>
          <li>
            • Access metadata fields like{' '}
            <code className="text-white bg-gray-800 px-1 rounded">{`{{topic}}`}</code>
          </li>
          <li>
            • The <strong>control</strong> template is your baseline prompt
          </li>
          <li>
            • The <strong>experiment</strong> template is the variation you're testing
          </li>
        </ul>
      </div>
    </div>
  )
}
