import type { Recipe } from '@/types/recipe'
import type { Run } from '@/types/result'
import { sha256 } from '@/utils/hash'
import { getRowsByRun } from '@/storage/rows'

export interface ExportManifest {
  version: '1.0'
  created_at: string
  generator: {
    name: string
    version: string
  }

  recipe: {
    recipe_id: string
    recipe_version: string
    name: string
    description: string
    tags: string[]
    models: string[]
    arms: string[]
    replicates: number
    scenario_count: number
    templates: {
      system?: string
      control: string
      experiment: string
    }
    gen_defaults: Record<string, unknown>
    runtime_policy: Record<string, unknown>
  }

  run: {
    run_id: string
    status: string
    started_at: string
    ended_at?: string
    duration_ms: number
    stats: {
      total: number
      ok: number
      failed: number
      avg_latency_ms: number
    }
    environment: {
      app_version: string
      user_agent: string
      platform: string
    }
  }

  files: {
    name: string
    size: number
    sha256: string
    row_count: number
  }[]

  checksums: {
    manifest_sha256: string
  }
}

/**
 * Generate an export manifest for a run
 */
export async function generateManifest(
  recipe: Recipe,
  run: Run,
  files: { name: string; content: string }[]
): Promise<ExportManifest> {
  const rows = await getRowsByRun(run.run_id)

  const fileHashes = await Promise.all(
    files.map(async (f) => ({
      name: f.name,
      size: new Blob([f.content]).size,
      sha256: await sha256(f.content),
      row_count: f.name.endsWith('.jsonl') ? rows.length : 0
    }))
  )

  const manifest: Omit<ExportManifest, 'checksums'> = {
    version: '1.0',
    created_at: new Date().toISOString(),
    generator: {
      name: 'LocalBench',
      version: '0.1.0'
    },

    recipe: {
      recipe_id: recipe.recipe_id,
      recipe_version: recipe.recipe_version,
      name: recipe.name,
      description: recipe.description,
      tags: recipe.tags,
      models: recipe.models.map((m) => m.model_id),
      arms: recipe.arms,
      replicates: recipe.replicates,
      scenario_count: recipe.scenario_source.row_count,
      templates: recipe.templates,
      gen_defaults: { ...recipe.gen_defaults },
      runtime_policy: { ...recipe.runtime_policy }
    },

    run: {
      run_id: run.run_id,
      status: run.status,
      started_at: run.started_at,
      ended_at: run.ended_at,
      duration_ms: run.stats.total_duration_ms,
      stats: {
        total: run.cursor.total_tasks,
        ok: run.stats.ok_count,
        failed: run.stats.failed_count,
        avg_latency_ms: run.stats.avg_latency_ms
      },
      environment: run.env
    },

    files: fileHashes
  }

  // Calculate manifest checksum (without the checksums field)
  const manifestContent = JSON.stringify(manifest, null, 2)
  const manifestHash = await sha256(manifestContent)

  return {
    ...manifest,
    checksums: {
      manifest_sha256: manifestHash
    }
  }
}

/**
 * Convert manifest to JSON string
 */
export function manifestToJSON(manifest: ExportManifest): string {
  return JSON.stringify(manifest, null, 2)
}
