import { useState, useEffect, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { v4 as uuidv4 } from 'uuid'
import { useRecipe } from '@/hooks/useRecipe'
import { useRecipes } from '@/hooks/useRecipes'
import { useFileImport } from '@/hooks/useFileImport'
import { addScenarios } from '@/storage/recipes'
import { Stepper, Button, Card, CardContent, CardHeader } from '@/ui/common'
import StepScenarios from '@/ui/builder/StepScenarios'
import StepTemplates from '@/ui/builder/StepTemplates'
import StepModels from '@/ui/builder/StepModels'
import StepRuntime from '@/ui/builder/StepRuntime'
import StepReview from '@/ui/builder/StepReview'
import type { Recipe, CreateRecipeInput, FieldMap, Scenario } from '@/types/recipe'

const STEPS = [
  { id: 'scenarios', label: 'Scenarios' },
  { id: 'templates', label: 'Templates' },
  { id: 'models', label: 'Models' },
  { id: 'runtime', label: 'Runtime' },
  { id: 'review', label: 'Review' }
]

// Demo data for testing the builder flow
const DEMO_SCENARIOS: Omit<Scenario, 'recipe_id'>[] = [
  {
    scenario_id: 'demo-1',
    input: 'What is the capital of France?',
    expected: 'Paris',
    meta: { category: 'geography', difficulty: 'easy' }
  },
  {
    scenario_id: 'demo-2',
    input: 'Explain photosynthesis in simple terms.',
    expected: 'Plants convert sunlight, water, and CO2 into glucose and oxygen.',
    meta: { category: 'science', difficulty: 'medium' }
  },
  {
    scenario_id: 'demo-3',
    input: 'Write a haiku about coding.',
    expected: undefined,
    meta: { category: 'creative', difficulty: 'medium' }
  },
  {
    scenario_id: 'demo-4',
    input: 'What is 15 * 23?',
    expected: '345',
    meta: { category: 'math', difficulty: 'easy' }
  },
  {
    scenario_id: 'demo-5',
    input: 'Summarize the plot of Romeo and Juliet in one sentence.',
    expected: 'Two young lovers from feuding families tragically die due to miscommunication.',
    meta: { category: 'literature', difficulty: 'medium' }
  }
]

const DEMO_FIELD_MAP: FieldMap = {
  id: 'scenario_id',
  input: 'input',
  expected: 'expected',
  meta: ['category', 'difficulty']
}

const DEFAULT_RECIPE: Omit<Recipe, 'recipe_id' | 'created_at' | 'updated_at'> = {
  recipe_version: '1.0',
  name: '',
  description: '',
  tags: [],
  scenario_source: {
    type: 'jsonl',
    filename: '',
    row_count: 0,
    field_map: {
      id: '',
      input: '',
      expected: undefined,
      meta: []
    }
  },
  templates: {
    system: '',
    control: '{{input}}',
    experiment: '{{input}}'
  },
  arms: ['control', 'experiment'],
  replicates: 1,
  models: [],
  gen_defaults: {
    temperature: 0.7,
    top_p: 0.9,
    max_tokens: 256,
    seed: 42
  },
  runtime_policy: {
    mode: 'auto',
    manual_runtime: null
  }
}

export default function ExperimentBuilderPage() {
  const { recipeId } = useParams<{ recipeId: string }>()
  const navigate = useNavigate()
  const { recipe: existingRecipe, scenarios, update: updateRecipe, setScenarios } = useRecipe(recipeId)
  const { create: createRecipe } = useRecipes()
  const fileImport = useFileImport()

  const [currentStep, setCurrentStep] = useState(0)
  const [draft, setDraft] = useState<Omit<Recipe, 'recipe_id' | 'created_at' | 'updated_at'>>(DEFAULT_RECIPE)
  const [draftScenarios, setDraftScenarios] = useState<Omit<Scenario, 'recipe_id'>[]>([])
  const [isSaving, setIsSaving] = useState(false)

  // Load existing recipe data
  useEffect(() => {
    if (existingRecipe) {
      setDraft({
        recipe_version: existingRecipe.recipe_version,
        name: existingRecipe.name,
        description: existingRecipe.description,
        tags: existingRecipe.tags,
        scenario_source: existingRecipe.scenario_source,
        templates: existingRecipe.templates,
        arms: existingRecipe.arms,
        replicates: existingRecipe.replicates,
        models: existingRecipe.models,
        gen_defaults: existingRecipe.gen_defaults,
        runtime_policy: existingRecipe.runtime_policy
      })
      setDraftScenarios(scenarios.map(s => ({
        scenario_id: s.scenario_id,
        input: s.input,
        expected: s.expected,
        meta: s.meta
      })))
    }
  }, [existingRecipe, scenarios])

  const updateDraft = useCallback((updates: Partial<typeof draft>) => {
    setDraft((prev) => ({ ...prev, ...updates }))
  }, [])

  const handleSave = useCallback(async () => {
    setIsSaving(true)
    try {
      if (recipeId && existingRecipe) {
        await updateRecipe(draft)
        await setScenarios(draftScenarios)
      } else {
        // Create new recipe and save scenarios
        const newId = await createRecipe(draft as CreateRecipeInput)
        await addScenarios(newId, draftScenarios)
        // Navigate to the new recipe
        navigate(`/builder/${newId}`, { replace: true })
      }
    } finally {
      setIsSaving(false)
    }
  }, [recipeId, existingRecipe, draft, draftScenarios, updateRecipe, setScenarios, createRecipe, navigate])

  const handleFileImport = useCallback(
    async (file: File) => {
      const result = await fileImport.importFile(file)

      // Create scenarios from parsed rows
      const newScenarios: Omit<Scenario, 'recipe_id'>[] = result.rows.map((row) => ({
        scenario_id: String(row.id || uuidv4()),
        input: String(row[draft.scenario_source.field_map.input] || ''),
        expected: draft.scenario_source.field_map.expected
          ? String(row[draft.scenario_source.field_map.expected] || '')
          : undefined,
        meta: draft.scenario_source.field_map.meta.reduce(
          (acc, field) => {
            if (field in row) acc[field] = row[field]
            return acc
          },
          {} as Record<string, unknown>
        )
      }))

      setDraftScenarios(newScenarios)
      updateDraft({
        scenario_source: {
          ...draft.scenario_source,
          type: fileImport.fileType || 'jsonl',
          filename: file.name,
          row_count: result.rows.length
        }
      })
    },
    [fileImport, draft.scenario_source, updateDraft]
  )

  const handleFieldMapChange = useCallback(
    (fieldMap: FieldMap) => {
      updateDraft({
        scenario_source: {
          ...draft.scenario_source,
          field_map: fieldMap
        }
      })

      // Re-map scenarios with new field mapping
      if (fileImport.parseResult) {
        const newScenarios: Omit<Scenario, 'recipe_id'>[] = fileImport.parseResult.rows.map((row) => ({
          scenario_id: String(row[fieldMap.id] || uuidv4()),
          input: String(row[fieldMap.input] || ''),
          expected: fieldMap.expected ? String(row[fieldMap.expected] || '') : undefined,
          meta: fieldMap.meta.reduce(
            (acc, field) => {
              if (field in row) acc[field] = row[field]
              return acc
            },
            {} as Record<string, unknown>
          )
        }))
        setDraftScenarios(newScenarios)
      }
    },
    [draft.scenario_source, fileImport.parseResult, updateDraft]
  )

  // Load demo data for testing the flow
  const loadDemoData = useCallback(() => {
    setDraftScenarios(DEMO_SCENARIOS)
    updateDraft({
      scenario_source: {
        type: 'demo',
        filename: 'demo-scenarios.jsonl',
        row_count: DEMO_SCENARIOS.length,
        field_map: DEMO_FIELD_MAP
      },
      templates: {
        system: 'You are a helpful assistant. Answer concisely.',
        control: '{{input}}',
        experiment: 'Think step by step, then answer: {{input}}'
      },
      models: [
        { model_id: 'Xenova/distilgpt2', runtime_override: null, params_override: {} }
      ],
      name: 'Demo Experiment',
      description: 'A demo experiment to test the builder flow with various question types.'
    })
  }, [updateDraft])

  const canProceed = useCallback(() => {
    switch (currentStep) {
      case 0: // Scenarios - demo data doesn't need field mapping
        return draftScenarios.length > 0 && (draft.scenario_source.field_map.input !== '' || draft.scenario_source.type === 'demo')
      case 1: // Templates
        return draft.templates.control.trim() !== '' && draft.templates.experiment.trim() !== ''
      case 2: // Models
        return draft.models.length > 0
      case 3: // Runtime
        return true
      case 4: // Review
        return draft.name.trim() !== ''
      default:
        return false
    }
  }, [currentStep, draftScenarios.length, draft])

  const nextStep = useCallback(() => {
    if (currentStep < STEPS.length - 1 && canProceed()) {
      setCurrentStep((prev) => prev + 1)
    }
  }, [currentStep, canProceed])

  const prevStep = useCallback(() => {
    if (currentStep > 0) {
      setCurrentStep((prev) => prev - 1)
    }
  }, [currentStep])

  // Handle starting a run
  const handleStartRun = useCallback(async () => {
    if (!canProceed()) return

    setIsSaving(true)
    try {
      // First, save the recipe
      let recipeIdToRun = recipeId

      if (recipeId && existingRecipe) {
        await updateRecipe(draft)
        await setScenarios(draftScenarios)
      } else {
        // Create new recipe and save scenarios
        recipeIdToRun = await createRecipe(draft as CreateRecipeInput)
        await addScenarios(recipeIdToRun, draftScenarios)
      }

      // Navigate to run page with the recipe ID
      // The run page will handle starting the actual run
      navigate(`/run/new/${recipeIdToRun}`)
    } catch (error) {
      console.error('Failed to start run:', error)
    } finally {
      setIsSaving(false)
    }
  }, [canProceed, recipeId, existingRecipe, draft, draftScenarios, updateRecipe, setScenarios, createRecipe, navigate])

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="mb-8">
        <Stepper steps={STEPS} currentStep={currentStep} onStepClick={setCurrentStep} />
      </div>

      <Card>
        <CardHeader>
          <h2 className="text-lg font-medium">{STEPS[currentStep].label}</h2>
        </CardHeader>
        <CardContent>
          {currentStep === 0 && (
            <StepScenarios
              fileImport={fileImport}
              fieldMap={draft.scenario_source.field_map}
              scenarios={draftScenarios}
              onFileImport={handleFileImport}
              onFieldMapChange={handleFieldMapChange}
              onLoadDemo={loadDemoData}
            />
          )}
          {currentStep === 1 && (
            <StepTemplates
              templates={draft.templates}
              sampleScenario={draftScenarios[0]}
              onChange={(templates) => updateDraft({ templates })}
            />
          )}
          {currentStep === 2 && (
            <StepModels
              models={draft.models}
              genDefaults={draft.gen_defaults}
              onChange={(models) => updateDraft({ models })}
              onDefaultsChange={(gen_defaults) => updateDraft({ gen_defaults })}
            />
          )}
          {currentStep === 3 && (
            <StepRuntime
              policy={draft.runtime_policy}
              onChange={(runtime_policy) => updateDraft({ runtime_policy })}
            />
          )}
          {currentStep === 4 && (
            <StepReview
              draft={draft}
              scenarioCount={draftScenarios.length}
              onNameChange={(name) => updateDraft({ name })}
              onDescriptionChange={(description) => updateDraft({ description })}
            />
          )}
        </CardContent>
      </Card>

      <div className="flex items-center justify-between mt-6">
        <Button variant="secondary" onClick={prevStep} disabled={currentStep === 0}>
          Back
        </Button>

        <div className="flex items-center gap-3">
          <Button variant="ghost" onClick={handleSave} disabled={isSaving}>
            {isSaving ? 'Saving...' : 'Save Draft'}
          </Button>

          {currentStep < STEPS.length - 1 ? (
            <Button onClick={nextStep} disabled={!canProceed()}>
              Next
            </Button>
          ) : (
            <Button onClick={handleStartRun} disabled={!canProceed() || isSaving}>
              {isSaving ? 'Starting...' : 'Start Run'}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
