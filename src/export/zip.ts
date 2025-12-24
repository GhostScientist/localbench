import JSZip from 'jszip'
import type { Recipe } from '@/types/recipe'
import type { Run } from '@/types/result'
import { exportJSONL } from './jsonl'
import { generateManifest, manifestToJSON } from './manifest'
import { generateReadme } from './readme'

export interface ExportPackResult {
  filename: string
  blob: Blob
  size: number
}

/**
 * Create a complete export pack as a ZIP file
 */
export async function createExportPack(
  recipe: Recipe,
  run: Run
): Promise<ExportPackResult> {
  const zip = new JSZip()

  // Create folder structure:
  // - data/results.jsonl (main dataset, referenced in README YAML)
  // - .localbench/ (metadata files, ignored by HuggingFace auto-detection)
  // - README.md (dataset card with YAML front matter)
  const dataFolder = zip.folder('data')!
  const metaFolder = zip.folder('.localbench')!

  // Generate JSONL results - put in data/ folder
  const jsonlContent = await exportJSONL(run.run_id)
  dataFolder.file('results.jsonl', jsonlContent)

  // Generate manifest - put in .localbench/ folder (hidden from HF)
  const manifest = await generateManifest(recipe, run, [
    { name: 'data/results.jsonl', content: jsonlContent }
  ])
  const manifestContent = manifestToJSON(manifest)
  metaFolder.file('manifest.json', manifestContent)

  // Generate README with YAML front matter for HuggingFace
  const readmeContent = generateReadme(recipe, run, manifest)
  zip.file('README.md', readmeContent)

  // Add recipe config (sanitized) - put in .localbench/ folder
  const recipeConfig = {
    recipe_version: recipe.recipe_version,
    name: recipe.name,
    description: recipe.description,
    tags: recipe.tags,
    scenario_source: {
      type: recipe.scenario_source.type,
      row_count: recipe.scenario_source.row_count,
      field_map: recipe.scenario_source.field_map
    },
    templates: recipe.templates,
    arms: recipe.arms,
    replicates: recipe.replicates,
    models: recipe.models,
    gen_defaults: recipe.gen_defaults,
    runtime_policy: recipe.runtime_policy
  }
  metaFolder.file('recipe.json', JSON.stringify(recipeConfig, null, 2))

  // Generate the ZIP blob
  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 }
  })

  // Generate filename
  const safeName = recipe.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 50)
  const timestamp = new Date().toISOString().slice(0, 10)
  const filename = `${safeName}-${timestamp}.zip`

  return {
    filename,
    blob,
    size: blob.size
  }
}

/**
 * Download an export pack
 */
export async function downloadExportPack(
  recipe: Recipe,
  run: Run
): Promise<void> {
  const pack = await createExportPack(recipe, run)

  const url = URL.createObjectURL(pack.blob)
  const a = document.createElement('a')
  a.href = url
  a.download = pack.filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
