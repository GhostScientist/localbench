export interface ParsedRow {
  [key: string]: unknown
}

export interface ParseResult {
  rows: ParsedRow[]
  fields: string[]
  errors: ParseError[]
}

export interface ParseError {
  line: number
  message: string
}

export function parseJSONL(content: string): ParseResult {
  const lines = content.split('\n').filter((line) => line.trim() !== '')
  const rows: ParsedRow[] = []
  const errors: ParseError[] = []
  const fieldSet = new Set<string>()

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim()
    if (!line) continue

    try {
      const parsed = JSON.parse(line)

      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        errors.push({
          line: i + 1,
          message: 'Each line must be a JSON object'
        })
        continue
      }

      rows.push(parsed)

      // Collect field names
      Object.keys(parsed).forEach((key) => fieldSet.add(key))
    } catch (e) {
      errors.push({
        line: i + 1,
        message: e instanceof Error ? e.message : 'Invalid JSON'
      })
    }
  }

  return {
    rows,
    fields: Array.from(fieldSet).sort(),
    errors
  }
}

export function stringifyJSONL(rows: ParsedRow[]): string {
  return rows.map((row) => JSON.stringify(row)).join('\n')
}

export async function parseJSONLFile(file: File): Promise<ParseResult> {
  const content = await file.text()
  return parseJSONL(content)
}
