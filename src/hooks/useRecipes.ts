import { useState, useEffect, useCallback } from 'react'
import { useDatabase } from '@/context/DatabaseContext'
import {
  listRecipes,
  createRecipe,
  deleteRecipe,
  getRecipeCount
} from '@/storage/recipes'
import type { Recipe, CreateRecipeInput } from '@/types/recipe'

export function useRecipes() {
  const { isReady } = useDatabase()
  const [recipes, setRecipes] = useState<Recipe[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)

  const refresh = useCallback(async () => {
    if (!isReady) return

    try {
      setIsLoading(true)
      const data = await listRecipes()
      setRecipes(data)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e : new Error('Failed to load recipes'))
    } finally {
      setIsLoading(false)
    }
  }, [isReady])

  useEffect(() => {
    refresh()
  }, [refresh])

  const create = useCallback(
    async (input: CreateRecipeInput): Promise<string> => {
      const id = await createRecipe(input)
      await refresh()
      return id
    },
    [refresh]
  )

  const remove = useCallback(
    async (recipeId: string): Promise<void> => {
      await deleteRecipe(recipeId)
      await refresh()
    },
    [refresh]
  )

  const count = useCallback(async (): Promise<number> => {
    return getRecipeCount()
  }, [])

  return {
    recipes,
    isLoading,
    error,
    create,
    remove,
    refresh,
    count
  }
}
