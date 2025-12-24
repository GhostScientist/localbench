import Mustache from 'mustache'

export interface TemplateContext {
  [key: string]: unknown
}

/**
 * Render a mustache-style template with the given context
 */
export function renderTemplate(template: string, context: TemplateContext): string {
  // Disable HTML escaping for raw text output
  Mustache.escape = (text: string) => text
  return Mustache.render(template, context)
}

/**
 * Extract variable names from a mustache template
 */
export function extractVariables(template: string): string[] {
  const parsed = Mustache.parse(template)
  const variables = new Set<string>()

  function extractFromTokens(tokens: Mustache.TemplateSpans): void {
    for (const token of tokens) {
      const [type, name, , , children] = token

      if (type === 'name' || type === '&' || type === '#' || type === '^') {
        // Handle nested paths like "meta.topic"
        const rootName = name.split('.')[0]
        variables.add(rootName)
      }

      // Recursively process section children
      if (children && Array.isArray(children)) {
        extractFromTokens(children as Mustache.TemplateSpans)
      }
    }
  }

  extractFromTokens(parsed)
  return Array.from(variables).sort()
}

/**
 * Validate that all required variables are present in the context
 */
export function validateTemplate(
  template: string,
  context: TemplateContext
): { valid: boolean; missing: string[] } {
  const required = extractVariables(template)
  const missing = required.filter((v) => !(v in context))

  return {
    valid: missing.length === 0,
    missing
  }
}

/**
 * Preview a template with sample data
 */
export function previewTemplate(
  template: string,
  sampleContext: TemplateContext
): { rendered: string; error?: string } {
  try {
    const rendered = renderTemplate(template, sampleContext)
    return { rendered }
  } catch (e) {
    return {
      rendered: '',
      error: e instanceof Error ? e.message : 'Template rendering failed'
    }
  }
}
