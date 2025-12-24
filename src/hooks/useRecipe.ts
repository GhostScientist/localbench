import { useState, useEffect, useCallback } from 'react'
import { useDatabase } from '@/context/DatabaseContext'
import {
  getRecipe,
  updateRecipe,
  getScenarios,
  addScenarios,
  clearScenarios,
  getScenarioCount
} from '@/storage/recipes'
import type { Recipe, Scenario } from '@/types/recipe'

export function useRecipe(recipeId: string | undefined) {
  const { isReady } = useDatabase()
  const [recipe, setRecipe] = useState<Recipe | null>(null)
  const [scenarios, setScenarios] = useState<Scenario[]>([])
  const [scenarioCount, setScenarioCount] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)

  const refresh = useCallback(async () => {
    if (!isReady || !recipeId) {
      setIsLoading(false)
      return
    }

    try {
      setIsLoading(true)
      const [r, s, count] = await Promise.all([
        getRecipe(recipeId),
        getScenarios(recipeId),
        getScenarioCount(recipeId)
      ])

      setRecipe(r || null)
      setScenarios(s)
      setScenarioCount(count)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e : new Error('Failed to load recipe'))
    } finally {
      setIsLoading(false)
    }
  }, [isReady, recipeId])

  useEffect(() => {
    refresh()
  }, [refresh])

  const update = useCallback(
    async (updates: Partial<Omit<Recipe, 'recipe_id' | 'created_at'>>): Promise<void> => {
      if (!recipeId) return
      await updateRecipe(recipeId, updates)
      await refresh()
    },
    [recipeId, refresh]
  )

  const setScenarioData = useCallback(
    async (newScenarios: Omit<Scenario, 'recipe_id'>[]): Promise<void> => {
      if (!recipeId) return

      await clearScenarios(recipeId)
      await addScenarios(recipeId, newScenarios)
      await refresh()
    },
    [recipeId, refresh]
  )

  return {
    recipe,
    scenarios,
    scenarioCount,
    isLoading,
    error,
    update,
    setScenarios: setScenarioData,
    refresh
  }
}
