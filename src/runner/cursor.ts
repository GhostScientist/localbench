import type { Recipe } from '@/types/recipe'
import type { RunCursor } from '@/types/result'

export interface TaskCoordinates {
  modelIndex: number
  scenarioIndex: number
  armIndex: number
  replicate: number
}

/**
 * Manages the cursor position for sequential experiment runs
 */
export class CursorManager {
  private modelCount: number
  private scenarioCount: number
  private armCount: number
  private replicateCount: number
  private totalTasks: number

  constructor(recipe: Recipe, scenarioCount: number) {
    this.modelCount = recipe.models.length
    this.scenarioCount = scenarioCount
    this.armCount = recipe.arms.length
    this.replicateCount = recipe.replicates
    this.totalTasks = this.modelCount * this.scenarioCount * this.armCount * this.replicateCount
  }

  /**
   * Create an initial cursor at the start of the run
   */
  createInitialCursor(): RunCursor {
    return {
      model_index: 0,
      scenario_index: 0,
      arm_index: 0,
      replicate: 0,
      total_tasks: this.totalTasks,
      completed_tasks: 0
    }
  }

  /**
   * Calculate total tasks for a given recipe
   */
  getTotalTasks(): number {
    return this.totalTasks
  }

  /**
   * Convert a cursor to task coordinates
   */
  cursorToCoordinates(cursor: RunCursor): TaskCoordinates {
    return {
      modelIndex: cursor.model_index,
      scenarioIndex: cursor.scenario_index,
      armIndex: cursor.arm_index,
      replicate: cursor.replicate
    }
  }

  /**
   * Advance the cursor to the next task
   * Returns null if we've reached the end
   */
  advance(cursor: RunCursor): RunCursor | null {
    // Copy the cursor
    const next: RunCursor = { ...cursor }
    next.completed_tasks++

    // Advance through dimensions: replicate -> arm -> scenario -> model
    next.replicate++

    if (next.replicate >= this.replicateCount) {
      next.replicate = 0
      next.arm_index++

      if (next.arm_index >= this.armCount) {
        next.arm_index = 0
        next.scenario_index++

        if (next.scenario_index >= this.scenarioCount) {
          next.scenario_index = 0
          next.model_index++

          if (next.model_index >= this.modelCount) {
            // We've completed all tasks
            return null
          }
        }
      }
    }

    return next
  }

  /**
   * Calculate the flat index from cursor position
   */
  cursorToIndex(cursor: RunCursor): number {
    return (
      cursor.model_index * (this.scenarioCount * this.armCount * this.replicateCount) +
      cursor.scenario_index * (this.armCount * this.replicateCount) +
      cursor.arm_index * this.replicateCount +
      cursor.replicate
    )
  }

  /**
   * Convert a flat index back to cursor position
   */
  indexToCursor(index: number, completedTasks: number): RunCursor {
    let remaining = index

    const modelIndex = Math.floor(remaining / (this.scenarioCount * this.armCount * this.replicateCount))
    remaining %= this.scenarioCount * this.armCount * this.replicateCount

    const scenarioIndex = Math.floor(remaining / (this.armCount * this.replicateCount))
    remaining %= this.armCount * this.replicateCount

    const armIndex = Math.floor(remaining / this.replicateCount)
    const replicate = remaining % this.replicateCount

    return {
      model_index: modelIndex,
      scenario_index: scenarioIndex,
      arm_index: armIndex,
      replicate,
      total_tasks: this.totalTasks,
      completed_tasks: completedTasks
    }
  }

  /**
   * Check if the cursor has completed all tasks
   */
  isComplete(cursor: RunCursor): boolean {
    return cursor.completed_tasks >= this.totalTasks
  }

  /**
   * Get progress as a percentage
   */
  getProgress(cursor: RunCursor): number {
    if (this.totalTasks === 0) return 100
    return (cursor.completed_tasks / this.totalTasks) * 100
  }
}
