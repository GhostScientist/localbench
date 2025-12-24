import { openDB, DBSchema, IDBPDatabase } from 'idb'
import type { Recipe, Scenario } from '@/types/recipe'
import type { Run, ResultRow } from '@/types/result'
import type { DeviceProfile } from '@/types/device'

export const DB_NAME = 'localbench'
export const DB_VERSION = 1

export interface AppStateEntry {
  key: string
  value: unknown
}

export interface LocalBenchDB extends DBSchema {
  recipes: {
    key: string
    value: Recipe
    indexes: {
      'by-created': string
      'by-name': string
    }
  }

  runs: {
    key: string
    value: Run
    indexes: {
      'by-recipe': string
      'by-status': string
      'by-started': string
    }
  }

  rows: {
    key: [string, number]
    value: ResultRow
    indexes: {
      'by-run': string
      'by-model': string
      'by-status': string
      'by-scenario': string
    }
  }

  scenarios: {
    key: [string, string]
    value: Scenario
    indexes: {
      'by-recipe': string
    }
  }

  device_profiles: {
    key: string
    value: DeviceProfile
    indexes: {
      'by-created': string
    }
  }

  app_state: {
    key: string
    value: AppStateEntry
  }
}

let dbInstance: IDBPDatabase<LocalBenchDB> | null = null

export async function getDB(): Promise<IDBPDatabase<LocalBenchDB>> {
  if (dbInstance) {
    return dbInstance
  }

  dbInstance = await openDB<LocalBenchDB>(DB_NAME, DB_VERSION, {
    upgrade(db) {
      // Recipes store
      if (!db.objectStoreNames.contains('recipes')) {
        const recipeStore = db.createObjectStore('recipes', { keyPath: 'recipe_id' })
        recipeStore.createIndex('by-created', 'created_at')
        recipeStore.createIndex('by-name', 'name')
      }

      // Runs store
      if (!db.objectStoreNames.contains('runs')) {
        const runStore = db.createObjectStore('runs', { keyPath: 'run_id' })
        runStore.createIndex('by-recipe', 'recipe_id')
        runStore.createIndex('by-status', 'status')
        runStore.createIndex('by-started', 'started_at')
      }

      // Rows store (append-only results)
      if (!db.objectStoreNames.contains('rows')) {
        const rowStore = db.createObjectStore('rows', { keyPath: ['run_id', 'sequence'] })
        rowStore.createIndex('by-run', 'run_id')
        rowStore.createIndex('by-model', 'model_id')
        rowStore.createIndex('by-status', 'status')
        rowStore.createIndex('by-scenario', 'scenario_id')
      }

      // Scenarios store
      if (!db.objectStoreNames.contains('scenarios')) {
        const scenarioStore = db.createObjectStore('scenarios', {
          keyPath: ['recipe_id', 'scenario_id']
        })
        scenarioStore.createIndex('by-recipe', 'recipe_id')
      }

      // Device profiles store
      if (!db.objectStoreNames.contains('device_profiles')) {
        const profileStore = db.createObjectStore('device_profiles', {
          keyPath: 'device_profile_id'
        })
        profileStore.createIndex('by-created', 'created_at')
      }

      // App state store (key-value)
      if (!db.objectStoreNames.contains('app_state')) {
        db.createObjectStore('app_state', { keyPath: 'key' })
      }
    }
  })

  return dbInstance
}

export async function closeDB(): Promise<void> {
  if (dbInstance) {
    dbInstance.close()
    dbInstance = null
  }
}

// For testing purposes
export function resetDBInstance(): void {
  dbInstance = null
}
