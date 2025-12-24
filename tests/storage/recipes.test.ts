import { describe, it, expect } from 'vitest'
import {
  createRecipe,
  getRecipe,
  updateRecipe,
  deleteRecipe,
  listRecipes,
  addScenarios,
  getScenarios,
  clearScenarios
} from '@/storage/recipes'
import type { CreateRecipeInput } from '@/types/recipe'

const mockRecipeInput: CreateRecipeInput = {
  recipe_version: '1.0',
  name: 'Test Experiment',
  description: 'A test experiment',
  tags: ['test', 'demo'],
  scenario_source: {
    type: 'jsonl',
    filename: 'test.jsonl',
    row_count: 10,
    field_map: {
      id: 'id',
      input: 'prompt',
      expected: 'expected',
      meta: ['topic']
    }
  },
  templates: {
    system: 'You are a helpful assistant.',
    control: '{{input}}',
    experiment: 'Please respond to: {{input}}'
  },
  arms: ['control', 'experiment'],
  replicates: 1,
  models: [
    { model_id: 'gpt2', runtime_override: null, params_override: {} }
  ],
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

describe('Recipe Storage', () => {
  it('creates a recipe and returns ID', async () => {
    const id = await createRecipe(mockRecipeInput)

    expect(id).toBeDefined()
    expect(typeof id).toBe('string')
    expect(id.length).toBeGreaterThan(0)
  })

  it('retrieves recipe by ID', async () => {
    const id = await createRecipe(mockRecipeInput)
    const recipe = await getRecipe(id)

    expect(recipe).toBeDefined()
    expect(recipe?.recipe_id).toBe(id)
    expect(recipe?.name).toBe('Test Experiment')
    expect(recipe?.description).toBe('A test experiment')
    expect(recipe?.tags).toEqual(['test', 'demo'])
  })

  it('sets created_at and updated_at on creation', async () => {
    const id = await createRecipe(mockRecipeInput)
    const recipe = await getRecipe(id)

    expect(recipe?.created_at).toBeDefined()
    expect(recipe?.updated_at).toBeDefined()
    expect(recipe?.created_at).toBe(recipe?.updated_at)
  })

  it('updates recipe and bumps updated_at', async () => {
    const id = await createRecipe(mockRecipeInput)
    const original = await getRecipe(id)

    // Wait a bit to ensure timestamp difference
    await new Promise((r) => setTimeout(r, 10))

    await updateRecipe(id, { name: 'Updated Name' })
    const updated = await getRecipe(id)

    expect(updated?.name).toBe('Updated Name')
    expect(updated?.created_at).toBe(original?.created_at)
    expect(updated?.updated_at).not.toBe(original?.updated_at)
  })

  it('deletes recipe', async () => {
    const id = await createRecipe(mockRecipeInput)
    await deleteRecipe(id)

    const recipe = await getRecipe(id)
    expect(recipe).toBeUndefined()
  })

  it('lists recipes sorted by created_at desc', async () => {
    await createRecipe({ ...mockRecipeInput, name: 'First' })
    await new Promise((r) => setTimeout(r, 10))
    await createRecipe({ ...mockRecipeInput, name: 'Second' })
    await new Promise((r) => setTimeout(r, 10))
    await createRecipe({ ...mockRecipeInput, name: 'Third' })

    const recipes = await listRecipes()

    expect(recipes.length).toBe(3)
    expect(recipes[0].name).toBe('Third')
    expect(recipes[1].name).toBe('Second')
    expect(recipes[2].name).toBe('First')
  })

  it('deletes recipe and cascades to scenarios', async () => {
    const id = await createRecipe(mockRecipeInput)

    await addScenarios(id, [
      { scenario_id: 's1', input: 'test1', meta: {} },
      { scenario_id: 's2', input: 'test2', meta: {} }
    ])

    let scenarios = await getScenarios(id)
    expect(scenarios.length).toBe(2)

    await deleteRecipe(id)

    scenarios = await getScenarios(id)
    expect(scenarios.length).toBe(0)
  })
})

describe('Scenario Storage', () => {
  it('adds scenarios to recipe', async () => {
    const id = await createRecipe(mockRecipeInput)

    await addScenarios(id, [
      { scenario_id: 's1', input: 'Hello', expected: 'Hi', meta: { topic: 'greeting' } },
      { scenario_id: 's2', input: 'Goodbye', meta: { topic: 'farewell' } }
    ])

    const scenarios = await getScenarios(id)

    expect(scenarios.length).toBe(2)
    expect(scenarios[0].recipe_id).toBe(id)
    expect(scenarios[0].scenario_id).toBe('s1')
    expect(scenarios[0].input).toBe('Hello')
    expect(scenarios[0].expected).toBe('Hi')
    expect(scenarios[0].meta).toEqual({ topic: 'greeting' })
  })

  it('clears scenarios from recipe', async () => {
    const id = await createRecipe(mockRecipeInput)

    await addScenarios(id, [
      { scenario_id: 's1', input: 'test1', meta: {} },
      { scenario_id: 's2', input: 'test2', meta: {} }
    ])

    await clearScenarios(id)

    const scenarios = await getScenarios(id)
    expect(scenarios.length).toBe(0)
  })
})
