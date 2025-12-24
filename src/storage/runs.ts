import { getDB } from './db'
import type { Run, RunStatus, RunCursor } from '@/types/result'

export async function createRun(run: Run): Promise<void> {
  const db = await getDB()
  await db.add('runs', run)
}

export async function getRun(runId: string): Promise<Run | undefined> {
  const db = await getDB()
  return db.get('runs', runId)
}

export async function updateRun(
  runId: string,
  updates: Partial<Omit<Run, 'run_id' | 'recipe_id'>>
): Promise<void> {
  const db = await getDB()
  const existing = await db.get('runs', runId)

  if (!existing) {
    throw new Error(`Run not found: ${runId}`)
  }

  const updated: Run = {
    ...existing,
    ...updates
  }

  await db.put('runs', updated)
}

export async function updateRunCursor(runId: string, cursor: RunCursor): Promise<void> {
  await updateRun(runId, { cursor })
}

export async function updateRunStatus(runId: string, status: RunStatus): Promise<void> {
  const updates: Partial<Run> = { status }

  if (status === 'completed' || status === 'failed') {
    updates.ended_at = new Date().toISOString()
  }

  await updateRun(runId, updates)
}

export async function getRunsByRecipe(recipeId: string): Promise<Run[]> {
  const db = await getDB()
  return db.getAllFromIndex('runs', 'by-recipe', recipeId)
}

export async function getRunsByStatus(status: RunStatus): Promise<Run[]> {
  const db = await getDB()
  return db.getAllFromIndex('runs', 'by-status', status)
}

export async function getActiveRun(): Promise<Run | undefined> {
  const running = await getRunsByStatus('running')
  if (running.length > 0) return running[0]

  const paused = await getRunsByStatus('paused')
  if (paused.length > 0) return paused[0]

  return undefined
}

export async function listRuns(options?: {
  limit?: number
  offset?: number
}): Promise<Run[]> {
  const db = await getDB()
  const { limit = 50, offset = 0 } = options || {}

  const all = await db.getAllFromIndex('runs', 'by-started')
  return all.reverse().slice(offset, offset + limit)
}

export async function deleteRun(runId: string): Promise<void> {
  const db = await getDB()

  // Delete associated rows first
  const rows = await db.getAllFromIndex('rows', 'by-run', runId)
  const tx = db.transaction(['runs', 'rows'], 'readwrite')

  await Promise.all([
    ...rows.map((r) => tx.objectStore('rows').delete([r.run_id, r.sequence])),
    tx.objectStore('runs').delete(runId),
    tx.done
  ])
}
