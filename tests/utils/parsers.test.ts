import { describe, it, expect } from 'vitest'
import { parseJSONL, stringifyJSONL } from '@/utils/jsonl-parser'
import { parseCSV, stringifyCSV } from '@/utils/csv-parser'

describe('JSONL Parser', () => {
  it('parses valid JSONL content', () => {
    const content = `{"id": 1, "text": "Hello"}
{"id": 2, "text": "World"}`

    const result = parseJSONL(content)

    expect(result.rows.length).toBe(2)
    expect(result.rows[0]).toEqual({ id: 1, text: 'Hello' })
    expect(result.rows[1]).toEqual({ id: 2, text: 'World' })
    expect(result.fields).toEqual(['id', 'text'])
    expect(result.errors.length).toBe(0)
  })

  it('handles empty lines', () => {
    const content = `{"id": 1}

{"id": 2}
`

    const result = parseJSONL(content)
    expect(result.rows.length).toBe(2)
  })

  it('collects all unique field names', () => {
    const content = `{"a": 1, "b": 2}
{"b": 2, "c": 3}`

    const result = parseJSONL(content)
    expect(result.fields).toEqual(['a', 'b', 'c'])
  })

  it('reports errors for invalid JSON lines', () => {
    const content = `{"id": 1}
not valid json
{"id": 2}`

    const result = parseJSONL(content)

    expect(result.rows.length).toBe(2)
    expect(result.errors.length).toBe(1)
    expect(result.errors[0].line).toBe(2)
  })

  it('rejects non-object JSON values', () => {
    const content = `{"id": 1}
[1, 2, 3]
"string"
42`

    const result = parseJSONL(content)

    expect(result.rows.length).toBe(1)
    expect(result.errors.length).toBe(3)
  })
})

describe('JSONL Stringify', () => {
  it('converts rows to JSONL string', () => {
    const rows = [
      { id: 1, text: 'Hello' },
      { id: 2, text: 'World' }
    ]

    const result = stringifyJSONL(rows)

    expect(result).toBe('{"id":1,"text":"Hello"}\n{"id":2,"text":"World"}')
  })
})

describe('CSV Parser', () => {
  it('parses valid CSV content', () => {
    const content = `id,text
1,Hello
2,World`

    const result = parseCSV(content)

    expect(result.rows.length).toBe(2)
    expect(result.rows[0]).toEqual({ id: '1', text: 'Hello' })
    expect(result.rows[1]).toEqual({ id: '2', text: 'World' })
    expect(result.fields).toEqual(['id', 'text'])
  })

  it('handles quoted values with commas', () => {
    const content = `id,text
1,"Hello, World"
2,Simple`

    const result = parseCSV(content)

    expect(result.rows[0].text).toBe('Hello, World')
  })

  it('trims whitespace from headers and values', () => {
    const content = ` id , text
 1 , Hello `

    const result = parseCSV(content)

    expect(result.fields).toEqual(['id', 'text'])
    expect(result.rows[0]).toEqual({ id: '1', text: 'Hello' })
  })

  it('skips empty lines', () => {
    const content = `id,text
1,Hello

2,World
`

    const result = parseCSV(content)
    expect(result.rows.length).toBe(2)
  })
})

describe('CSV Stringify', () => {
  it('converts rows to CSV string', () => {
    const rows = [
      { id: '1', text: 'Hello' },
      { id: '2', text: 'World' }
    ]

    const result = stringifyCSV(rows, ['id', 'text'])

    expect(result).toContain('id,text')
    expect(result).toContain('1,Hello')
    expect(result).toContain('2,World')
  })
})
