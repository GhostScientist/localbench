import { describe, it, expect } from 'vitest'
import { renderTemplate, extractVariables, validateTemplate, previewTemplate } from '@/utils/template'

describe('Template Rendering', () => {
  it('renders simple {{field}} placeholders', () => {
    const result = renderTemplate('Hello, {{name}}!', { name: 'World' })
    expect(result).toBe('Hello, World!')
  })

  it('renders multiple placeholders', () => {
    const result = renderTemplate('{{greeting}}, {{name}}!', {
      greeting: 'Hello',
      name: 'World'
    })
    expect(result).toBe('Hello, World!')
  })

  it('handles missing fields gracefully', () => {
    const result = renderTemplate('Hello, {{name}}!', {})
    expect(result).toBe('Hello, !')
  })

  it('handles nested fields like {{meta.topic}}', () => {
    const result = renderTemplate('Topic: {{meta.topic}}', {
      meta: { topic: 'greeting' }
    })
    expect(result).toBe('Topic: greeting')
  })

  it('preserves special characters in values', () => {
    const result = renderTemplate('Code: {{code}}', {
      code: '<script>alert("xss")</script>'
    })
    // Should not escape since we disabled HTML escaping
    expect(result).toBe('Code: <script>alert("xss")</script>')
  })

  it('handles multiline templates', () => {
    const template = `First line: {{line1}}
Second line: {{line2}}`
    const result = renderTemplate(template, { line1: 'Hello', line2: 'World' })
    expect(result).toBe('First line: Hello\nSecond line: World')
  })
})

describe('Variable Extraction', () => {
  it('extracts simple variables', () => {
    const vars = extractVariables('Hello, {{name}}!')
    expect(vars).toEqual(['name'])
  })

  it('extracts multiple unique variables', () => {
    const vars = extractVariables('{{a}} {{b}} {{a}}')
    expect(vars).toEqual(['a', 'b'])
  })

  it('extracts root name from nested paths', () => {
    const vars = extractVariables('{{meta.topic}} {{meta.difficulty}}')
    expect(vars).toEqual(['meta'])
  })

  it('returns empty array for no variables', () => {
    const vars = extractVariables('No variables here')
    expect(vars).toEqual([])
  })

  it('handles mixed simple and nested variables', () => {
    const vars = extractVariables('{{input}} and {{meta.topic}}')
    expect(vars).toEqual(['input', 'meta'])
  })
})

describe('Template Validation', () => {
  it('returns valid when all variables present', () => {
    const result = validateTemplate('Hello, {{name}}!', { name: 'World' })
    expect(result.valid).toBe(true)
    expect(result.missing).toEqual([])
  })

  it('returns invalid with missing variables', () => {
    const result = validateTemplate('{{a}} {{b}} {{c}}', { a: 1, c: 3 })
    expect(result.valid).toBe(false)
    expect(result.missing).toEqual(['b'])
  })

  it('handles nested variable validation', () => {
    const result = validateTemplate('{{meta.topic}}', { meta: { topic: 'test' } })
    expect(result.valid).toBe(true)
  })
})

describe('Template Preview', () => {
  it('returns rendered output on success', () => {
    const result = previewTemplate('Hello, {{name}}!', { name: 'World' })
    expect(result.rendered).toBe('Hello, World!')
    expect(result.error).toBeUndefined()
  })

  it('returns empty string for empty template', () => {
    const result = previewTemplate('', { name: 'World' })
    expect(result.rendered).toBe('')
  })
})
