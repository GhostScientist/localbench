import type { Recipe } from '@/types/recipe'
import type { Run } from '@/types/result'
import type { ExportManifest } from './manifest'

/**
 * Generate a README dataset card for the export
 * Includes HuggingFace YAML front matter for proper dataset configuration
 */
export function generateReadme(
  recipe: Recipe,
  run: Run,
  manifest: ExportManifest
): string {
  const successRate = manifest.run.stats.total > 0
    ? ((manifest.run.stats.ok / manifest.run.stats.total) * 100).toFixed(1)
    : '0'

  const avgLatency = manifest.run.stats.avg_latency_ms > 0
    ? `${manifest.run.stats.avg_latency_ms.toFixed(0)}ms`
    : 'N/A'

  // Generate tags for HuggingFace
  const hfTags = [
    'localbench',
    'llm-evaluation',
    ...recipe.tags
  ]

  // YAML front matter for HuggingFace Dataset Card
  const yamlFrontMatter = `---
configs:
  - config_name: default
    data_files:
      - split: train
        path: data/results.jsonl
license: mit
tags:
${hfTags.map(t => `  - ${t}`).join('\n')}
size_categories:
  - ${getSizeCategory(manifest.run.stats.total)}
---

`

  return `${yamlFrontMatter}# ${recipe.name}

${recipe.description || 'No description provided.'}

## Dataset Overview

| Property | Value |
|----------|-------|
| Run ID | \`${run.run_id}\` |
| Status | ${run.status} |
| Created | ${new Date(manifest.created_at).toLocaleString()} |
| Generator | ${manifest.generator.name} v${manifest.generator.version} |

## Statistics

| Metric | Value |
|--------|-------|
| Total Generations | ${manifest.run.stats.total.toLocaleString()} |
| Successful | ${manifest.run.stats.ok.toLocaleString()} (${successRate}%) |
| Failed | ${manifest.run.stats.failed.toLocaleString()} |
| Average Latency | ${avgLatency} |
| Total Duration | ${formatDuration(manifest.run.duration_ms)} |

## Configuration

### Models

${recipe.models.map((m) => `- \`${m.model_id}\``).join('\n')}

### Arms

${recipe.arms.map((a) => `- ${a}`).join('\n')}

### Generation Parameters

| Parameter | Value |
|-----------|-------|
| Temperature | ${recipe.gen_defaults.temperature} |
| Top P | ${recipe.gen_defaults.top_p} |
| Max Tokens | ${recipe.gen_defaults.max_tokens} |
| Seed | ${recipe.gen_defaults.seed ?? 'Random'} |

### Templates

**System Prompt:**
\`\`\`
${recipe.templates.system || '(none)'}
\`\`\`

**Control:**
\`\`\`
${recipe.templates.control}
\`\`\`

**Experiment:**
\`\`\`
${recipe.templates.experiment}
\`\`\`

## Schema

Each row in \`results.jsonl\` contains:

| Field | Type | Description |
|-------|------|-------------|
| sequence | number | Row sequence number |
| scenario_id | string | Unique scenario identifier |
| model_id | string | HuggingFace model ID |
| runtime | object | Runtime info (name, backend, version) |
| arm | string | "control" or "experiment" |
| replicate | number | Replicate number (0-indexed) |
| input | string | Original input text |
| prompt | string | Rendered prompt sent to model |
| system | string | System prompt (if any) |
| output | string | Generated text output |
| finish_reason | string | "stop", "length", or "error" |
| status | string | "ok" or "failed" |
| error | object | Error details (if failed) |
| timing_ms | number | Total generation time in ms |
| prompt_tokens | number | Prompt token count (if available) |
| output_tokens | number | Output token count (if available) |
| chars | number | Character count of output |
| params | object | Generation parameters used |
| prompt_sha256 | string | SHA-256 hash of prompt |
| output_sha256 | string | SHA-256 hash of output |
| meta | object | Additional metadata |

## Files

${manifest.files.map((f) => `- \`${f.name}\` (${formatBytes(f.size)}, SHA-256: \`${f.sha256.slice(0, 12)}...\`)`).join('\n')}

## Reproduction

This dataset was generated using [LocalBench](https://github.com/example/localbench), a local-first experiment runner for HuggingFace models.

To reproduce:
1. Install LocalBench
2. Import the recipe configuration
3. Run the experiment with the same seed

## License

Please ensure you comply with the license terms of the models used in this experiment.

---

*Generated with LocalBench v${manifest.generator.version}*
`
}

/**
 * Format duration in milliseconds to human readable string
 */
function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`
  if (ms < 3600000) {
    const mins = Math.floor(ms / 60000)
    const secs = Math.floor((ms % 60000) / 1000)
    return `${mins}m ${secs}s`
  }
  const hours = Math.floor(ms / 3600000)
  const mins = Math.floor((ms % 3600000) / 60000)
  return `${hours}h ${mins}m`
}

/**
 * Format bytes to human readable string
 */
function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`
}

/**
 * Get HuggingFace size category based on row count
 * See: https://huggingface.co/docs/hub/datasets-cards#size-categories
 */
function getSizeCategory(count: number): string {
  if (count < 1000) return 'n<1K'
  if (count < 10000) return '1K<n<10K'
  if (count < 100000) return '10K<n<100K'
  if (count < 1000000) return '100K<n<1M'
  if (count < 10000000) return '1M<n<10M'
  if (count < 100000000) return '10M<n<100M'
  if (count < 1000000000) return '100M<n<1B'
  return 'n>1B'
}
