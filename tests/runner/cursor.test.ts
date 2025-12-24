import { describe, it, expect } from 'vitest'
import { CursorManager } from '@/runner/cursor'
import type { Recipe } from '@/types/recipe'

// Helper to create a minimal recipe
function createTestRecipe(
  modelCount: number,
  armCount: number,
  replicates: number
): Recipe {
  return {
    recipe_id: 'test-recipe',
    recipe_version: '1.0',
    name: 'Test Recipe',
    description: '',
    tags: [],
    scenario_source: {
      type: 'jsonl',
      filename: 'test.jsonl',
      row_count: 0,
      field_map: { id: 'id', input: 'input', expected: undefined, meta: [] }
    },
    templates: {
      system: '',
      control: '{{input}}',
      experiment: '{{input}}'
    },
    arms: armCount === 1 ? ['control'] : ['control', 'experiment'],
    replicates,
    models: Array.from({ length: modelCount }, (_, i) => ({
      model_id: `model-${i}`,
      runtime_override: null,
      params_override: {}
    })),
    gen_defaults: {
      temperature: 0.7,
      top_p: 0.9,
      max_tokens: 256
    },
    runtime_policy: {
      mode: 'auto',
      manual_runtime: null
    },
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  }
}

describe('CursorManager', () => {
  describe('createInitialCursor', () => {
    it('should create a cursor at the start position', () => {
      const recipe = createTestRecipe(2, 2, 3)
      const manager = new CursorManager(recipe, 5)

      const cursor = manager.createInitialCursor()

      expect(cursor.model_index).toBe(0)
      expect(cursor.scenario_index).toBe(0)
      expect(cursor.arm_index).toBe(0)
      expect(cursor.replicate).toBe(0)
      expect(cursor.completed_tasks).toBe(0)
    })

    it('should calculate total tasks correctly', () => {
      const recipe = createTestRecipe(2, 2, 3)
      const manager = new CursorManager(recipe, 5)

      const cursor = manager.createInitialCursor()

      // 2 models * 5 scenarios * 2 arms * 3 replicates = 60
      expect(cursor.total_tasks).toBe(60)
    })
  })

  describe('getTotalTasks', () => {
    it('should calculate total tasks for simple case', () => {
      const recipe = createTestRecipe(1, 1, 1)
      const manager = new CursorManager(recipe, 1)

      expect(manager.getTotalTasks()).toBe(1)
    })

    it('should calculate total tasks for complex case', () => {
      const recipe = createTestRecipe(3, 2, 4)
      const manager = new CursorManager(recipe, 10)

      // 3 models * 10 scenarios * 2 arms * 4 replicates = 240
      expect(manager.getTotalTasks()).toBe(240)
    })
  })

  describe('cursorToCoordinates', () => {
    it('should convert cursor to coordinates', () => {
      const recipe = createTestRecipe(2, 2, 3)
      const manager = new CursorManager(recipe, 5)

      const cursor = {
        model_index: 1,
        scenario_index: 3,
        arm_index: 1,
        replicate: 2,
        total_tasks: 60,
        completed_tasks: 35
      }

      const coords = manager.cursorToCoordinates(cursor)

      expect(coords.modelIndex).toBe(1)
      expect(coords.scenarioIndex).toBe(3)
      expect(coords.armIndex).toBe(1)
      expect(coords.replicate).toBe(2)
    })
  })

  describe('advance', () => {
    it('should advance replicate first', () => {
      const recipe = createTestRecipe(2, 2, 3)
      const manager = new CursorManager(recipe, 5)

      const cursor = manager.createInitialCursor()
      const next = manager.advance(cursor)

      expect(next).not.toBeNull()
      expect(next!.replicate).toBe(1)
      expect(next!.arm_index).toBe(0)
      expect(next!.scenario_index).toBe(0)
      expect(next!.model_index).toBe(0)
      expect(next!.completed_tasks).toBe(1)
    })

    it('should advance arm after all replicates', () => {
      const recipe = createTestRecipe(2, 2, 2)
      const manager = new CursorManager(recipe, 5)

      let cursor = manager.createInitialCursor()
      cursor = manager.advance(cursor)! // replicate 0 -> 1
      cursor = manager.advance(cursor)! // replicate 1 -> arm 0 -> 1

      expect(cursor.replicate).toBe(0)
      expect(cursor.arm_index).toBe(1)
      expect(cursor.scenario_index).toBe(0)
      expect(cursor.model_index).toBe(0)
    })

    it('should advance scenario after all arms', () => {
      const recipe = createTestRecipe(2, 2, 1)
      const manager = new CursorManager(recipe, 5)

      let cursor = manager.createInitialCursor()
      cursor = manager.advance(cursor)! // arm 0 -> 1
      cursor = manager.advance(cursor)! // arm 1 -> scenario 0 -> 1

      expect(cursor.replicate).toBe(0)
      expect(cursor.arm_index).toBe(0)
      expect(cursor.scenario_index).toBe(1)
      expect(cursor.model_index).toBe(0)
    })

    it('should advance model after all scenarios', () => {
      const recipe = createTestRecipe(2, 1, 1)
      const manager = new CursorManager(recipe, 2)

      let cursor = manager.createInitialCursor()
      cursor = manager.advance(cursor)! // scenario 0 -> 1
      cursor = manager.advance(cursor)! // scenario 1 -> model 0 -> 1

      expect(cursor.replicate).toBe(0)
      expect(cursor.arm_index).toBe(0)
      expect(cursor.scenario_index).toBe(0)
      expect(cursor.model_index).toBe(1)
    })

    it('should return null when all tasks are complete', () => {
      const recipe = createTestRecipe(1, 1, 1)
      const manager = new CursorManager(recipe, 1)

      const cursor = manager.createInitialCursor()
      const next = manager.advance(cursor)

      expect(next).toBeNull()
    })

    it('should complete all tasks in order', () => {
      const recipe = createTestRecipe(2, 2, 2)
      const manager = new CursorManager(recipe, 2)

      // 2 models * 2 scenarios * 2 arms * 2 replicates = 16 tasks
      let cursor = manager.createInitialCursor()
      let count = 0

      while (cursor) {
        count++
        const next = manager.advance(cursor)
        if (!next) break
        cursor = next
      }

      expect(count).toBe(16)
    })
  })

  describe('cursorToIndex and indexToCursor', () => {
    it('should convert cursor to index correctly', () => {
      const recipe = createTestRecipe(2, 2, 2)
      const manager = new CursorManager(recipe, 3)

      const cursor = {
        model_index: 0,
        scenario_index: 0,
        arm_index: 0,
        replicate: 0,
        total_tasks: 24,
        completed_tasks: 0
      }

      expect(manager.cursorToIndex(cursor)).toBe(0)
    })

    it('should convert index back to cursor correctly', () => {
      const recipe = createTestRecipe(2, 2, 2)
      const manager = new CursorManager(recipe, 3)

      const cursor = manager.indexToCursor(0, 0)

      expect(cursor.model_index).toBe(0)
      expect(cursor.scenario_index).toBe(0)
      expect(cursor.arm_index).toBe(0)
      expect(cursor.replicate).toBe(0)
    })

    it('should be reversible', () => {
      const recipe = createTestRecipe(2, 2, 2)
      const manager = new CursorManager(recipe, 3)

      const original = {
        model_index: 1,
        scenario_index: 2,
        arm_index: 1,
        replicate: 1,
        total_tasks: 24,
        completed_tasks: 19
      }

      const index = manager.cursorToIndex(original)
      const result = manager.indexToCursor(index, original.completed_tasks)

      expect(result.model_index).toBe(original.model_index)
      expect(result.scenario_index).toBe(original.scenario_index)
      expect(result.arm_index).toBe(original.arm_index)
      expect(result.replicate).toBe(original.replicate)
    })
  })

  describe('isComplete', () => {
    it('should return false when not complete', () => {
      const recipe = createTestRecipe(2, 2, 2)
      const manager = new CursorManager(recipe, 3)

      const cursor = manager.createInitialCursor()

      expect(manager.isComplete(cursor)).toBe(false)
    })

    it('should return true when all tasks are complete', () => {
      const recipe = createTestRecipe(1, 1, 1)
      const manager = new CursorManager(recipe, 1)

      const cursor = {
        model_index: 0,
        scenario_index: 0,
        arm_index: 0,
        replicate: 0,
        total_tasks: 1,
        completed_tasks: 1
      }

      expect(manager.isComplete(cursor)).toBe(true)
    })
  })

  describe('getProgress', () => {
    it('should return 0 at the start', () => {
      const recipe = createTestRecipe(2, 2, 2)
      const manager = new CursorManager(recipe, 5)

      const cursor = manager.createInitialCursor()

      expect(manager.getProgress(cursor)).toBe(0)
    })

    it('should return 50 when half complete', () => {
      const recipe = createTestRecipe(1, 1, 2)
      const manager = new CursorManager(recipe, 1)

      const cursor = {
        model_index: 0,
        scenario_index: 0,
        arm_index: 0,
        replicate: 1,
        total_tasks: 2,
        completed_tasks: 1
      }

      expect(manager.getProgress(cursor)).toBe(50)
    })

    it('should return 100 when complete', () => {
      const recipe = createTestRecipe(1, 1, 1)
      const manager = new CursorManager(recipe, 1)

      const cursor = {
        model_index: 0,
        scenario_index: 0,
        arm_index: 0,
        replicate: 0,
        total_tasks: 1,
        completed_tasks: 1
      }

      expect(manager.getProgress(cursor)).toBe(100)
    })

    it('should return 100 when no tasks', () => {
      const recipe = createTestRecipe(0, 1, 1)
      const manager = new CursorManager(recipe, 0)

      const cursor = {
        model_index: 0,
        scenario_index: 0,
        arm_index: 0,
        replicate: 0,
        total_tasks: 0,
        completed_tasks: 0
      }

      expect(manager.getProgress(cursor)).toBe(100)
    })
  })
})
