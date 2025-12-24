import type { ResultRow } from '@/types/result'
import { streamRows } from '@/storage/rows'

/**
 * Convert a ResultRow to a JSONL-compatible export format
 */
export function rowToExportFormat(row: ResultRow): Record<string, unknown> {
  return {
    sequence: row.sequence,
    scenario_id: row.scenario_id,
    model_id: row.model_id,
    runtime: row.runtime,
    arm: row.arm,
    replicate: row.replicate,
    input: row.input.text,
    prompt: row.rendered.prompt,
    system: row.rendered.system,
    output: row.output.text,
    finish_reason: row.output.finish_reason,
    status: row.status,
    error: row.error,
    timing_ms: row.timing_ms.total,
    prompt_tokens: row.counts.prompt_tokens,
    output_tokens: row.counts.output_tokens,
    chars: row.counts.chars,
    params: row.params,
    prompt_sha256: row.hashes.prompt_sha256,
    output_sha256: row.hashes.output_sha256,
    meta: row.meta
  }
}

/**
 * Stream rows as JSONL string lines
 */
export async function* streamJSONL(runId: string): AsyncGenerator<string> {
  for await (const row of streamRows(runId)) {
    yield JSON.stringify(rowToExportFormat(row)) + '\n'
  }
}

/**
 * Export all rows as a JSONL string
 */
export async function exportJSONL(runId: string): Promise<string> {
  const lines: string[] = []
  for await (const line of streamJSONL(runId)) {
    lines.push(line)
  }
  return lines.join('')
}

/**
 * Export all rows as a JSONL Blob
 */
export async function exportJSONLBlob(runId: string): Promise<Blob> {
  const content = await exportJSONL(runId)
  return new Blob([content], { type: 'application/jsonl' })
}

/**
 * Create a streaming JSONL file download
 */
export async function downloadJSONL(runId: string, filename: string): Promise<void> {
  const blob = await exportJSONLBlob(runId)
  const url = URL.createObjectURL(blob)

  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)

  URL.revokeObjectURL(url)
}
