import { getDB } from './db'
import type { ResultRow } from '@/types/result'

export async function addRow(row: ResultRow): Promise<void> {
  const db = await getDB()
  await db.add('rows', row)
}

export async function getRowsByRun(runId: string): Promise<ResultRow[]> {
  const db = await getDB()
  return db.getAllFromIndex('rows', 'by-run', runId)
}

export async function getRowsByRunPaginated(
  runId: string,
  options?: { limit?: number; offset?: number }
): Promise<ResultRow[]> {
  const db = await getDB()
  const { limit = 100, offset = 0 } = options || {}

  const all = await db.getAllFromIndex('rows', 'by-run', runId)
  return all.slice(offset, offset + limit)
}

export async function getRowCount(runId: string): Promise<number> {
  const db = await getDB()
  return db.countFromIndex('rows', 'by-run', runId)
}

export async function getLastSequence(runId: string): Promise<number> {
  const db = await getDB()
  const rows = await db.getAllFromIndex('rows', 'by-run', runId)

  if (rows.length === 0) return -1

  return Math.max(...rows.map((r) => r.sequence))
}

export async function getFailedRows(runId: string): Promise<ResultRow[]> {
  const db = await getDB()
  const all = await db.getAllFromIndex('rows', 'by-run', runId)
  return all.filter((r) => r.status === 'failed')
}

export async function getRowsByModel(runId: string, modelId: string): Promise<ResultRow[]> {
  const db = await getDB()
  const all = await db.getAllFromIndex('rows', 'by-run', runId)
  return all.filter((r) => r.model_id === modelId)
}

export async function getRowsByScenario(runId: string, scenarioId: string): Promise<ResultRow[]> {
  const db = await getDB()
  const all = await db.getAllFromIndex('rows', 'by-run', runId)
  return all.filter((r) => r.scenario_id === scenarioId)
}

export async function getRunStats(runId: string): Promise<{
  total: number
  ok: number
  failed: number
  avgLatencyMs: number
}> {
  const rows = await getRowsByRun(runId)

  const ok = rows.filter((r) => r.status === 'ok').length
  const failed = rows.filter((r) => r.status === 'failed').length

  const totalLatency = rows.reduce((sum, r) => sum + r.timing_ms.total, 0)
  const avgLatencyMs = rows.length > 0 ? totalLatency / rows.length : 0

  return {
    total: rows.length,
    ok,
    failed,
    avgLatencyMs
  }
}

export async function clearRows(runId: string): Promise<void> {
  const db = await getDB()
  const rows = await db.getAllFromIndex('rows', 'by-run', runId)
  const tx = db.transaction('rows', 'readwrite')

  await Promise.all([
    ...rows.map((r) => tx.store.delete([r.run_id, r.sequence])),
    tx.done
  ])
}

// Stream rows for export (returns an async generator)
export async function* streamRows(runId: string): AsyncGenerator<ResultRow> {
  const db = await getDB()
  const tx = db.transaction('rows', 'readonly')
  const index = tx.store.index('by-run')

  let cursor = await index.openCursor(IDBKeyRange.only(runId))

  while (cursor) {
    yield cursor.value
    cursor = await cursor.continue()
  }
}
