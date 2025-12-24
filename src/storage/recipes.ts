import { v4 as uuidv4 } from 'uuid'
import { getDB } from './db'
import type { Recipe, CreateRecipeInput, Scenario } from '@/types/recipe'

export async function createRecipe(input: CreateRecipeInput): Promise<string> {
  const db = await getDB()
  const now = new Date().toISOString()

  const recipe: Recipe = {
    ...input,
    recipe_id: uuidv4(),
    created_at: now,
    updated_at: now
  }

  await db.add('recipes', recipe)
  return recipe.recipe_id
}

export async function getRecipe(recipeId: string): Promise<Recipe | undefined> {
  const db = await getDB()
  return db.get('recipes', recipeId)
}

export async function updateRecipe(
  recipeId: string,
  updates: Partial<Omit<Recipe, 'recipe_id' | 'created_at'>>
): Promise<void> {
  const db = await getDB()
  const existing = await db.get('recipes', recipeId)

  if (!existing) {
    throw new Error(`Recipe not found: ${recipeId}`)
  }

  const updated: Recipe = {
    ...existing,
    ...updates,
    updated_at: new Date().toISOString()
  }

  await db.put('recipes', updated)
}

export async function deleteRecipe(recipeId: string): Promise<void> {
  const db = await getDB()

  // Delete associated scenarios first
  const scenarios = await db.getAllFromIndex('scenarios', 'by-recipe', recipeId)
  const tx = db.transaction(['recipes', 'scenarios'], 'readwrite')

  await Promise.all([
    ...scenarios.map((s) => tx.objectStore('scenarios').delete([s.recipe_id, s.scenario_id])),
    tx.objectStore('recipes').delete(recipeId),
    tx.done
  ])
}

export async function listRecipes(options?: {
  limit?: number
  offset?: number
}): Promise<Recipe[]> {
  const db = await getDB()
  const { limit = 50, offset = 0 } = options || {}

  // Get all recipes sorted by created_at descending
  const all = await db.getAllFromIndex('recipes', 'by-created')

  // Sort descending (newest first) and paginate
  return all.reverse().slice(offset, offset + limit)
}

export async function getRecipeCount(): Promise<number> {
  const db = await getDB()
  return db.count('recipes')
}

// Scenario operations
export async function addScenarios(recipeId: string, scenarios: Omit<Scenario, 'recipe_id'>[]): Promise<void> {
  const db = await getDB()
  const tx = db.transaction('scenarios', 'readwrite')

  await Promise.all([
    ...scenarios.map((s) =>
      tx.store.add({
        ...s,
        recipe_id: recipeId
      })
    ),
    tx.done
  ])
}

export async function getScenarios(recipeId: string): Promise<Scenario[]> {
  const db = await getDB()
  return db.getAllFromIndex('scenarios', 'by-recipe', recipeId)
}

export async function getScenarioCount(recipeId: string): Promise<number> {
  const db = await getDB()
  return db.countFromIndex('scenarios', 'by-recipe', recipeId)
}

export async function clearScenarios(recipeId: string): Promise<void> {
  const db = await getDB()
  const scenarios = await db.getAllFromIndex('scenarios', 'by-recipe', recipeId)
  const tx = db.transaction('scenarios', 'readwrite')

  await Promise.all([
    ...scenarios.map((s) => tx.store.delete([s.recipe_id, s.scenario_id])),
    tx.done
  ])
}
