export interface Recipe {
  recipe_id: string
  recipe_version: '1.0'
  name: string
  description: string
  tags: string[]
  created_at: string
  updated_at: string

  scenario_source: ScenarioSource
  templates: PromptTemplates
  arms: ArmName[]
  replicates: number
  models: ModelConfig[]
  gen_defaults: GenerationParams
  runtime_policy: RuntimePolicy
}

export interface ScenarioSource {
  type: 'jsonl' | 'csv' | 'demo'
  filename: string
  row_count: number
  field_map: FieldMap
}

export interface FieldMap {
  id: string
  input: string
  expected?: string
  meta: string[]
}

export interface PromptTemplates {
  system?: string
  control: string
  experiment: string
}

export type ArmName = 'control' | 'experiment'

export interface ModelConfig {
  model_id: string
  runtime_override?: RuntimeName | null
  params_override?: Partial<GenerationParams>
  quantization?: string
}

export interface GenerationParams {
  temperature: number
  top_p: number
  max_tokens: number
  seed?: number
}

export interface RuntimePolicy {
  mode: 'auto' | 'manual'
  manual_runtime?: RuntimeName | null
}

export type RuntimeName = 'webllm' | 'transformersjs'

export interface Scenario {
  recipe_id: string
  scenario_id: string
  input: string
  expected?: string
  meta: Record<string, unknown>
}

// Helper type for creating a new recipe
export type CreateRecipeInput = Omit<Recipe, 'recipe_id' | 'created_at' | 'updated_at'>
