import Papa from 'papaparse'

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

export function parseCSV(content: string): ParseResult {
  const result = Papa.parse<ParsedRow>(content, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (header) => header.trim(),
    transform: (value) => value.trim()
  })

  const errors: ParseError[] = result.errors.map((e) => ({
    line: e.row !== undefined ? e.row + 1 : 0,
    message: e.message
  }))

  return {
    rows: result.data,
    fields: result.meta.fields || [],
    errors
  }
}

export async function parseCSVFile(file: File): Promise<ParseResult> {
  const content = await file.text()
  return parseCSV(content)
}

export function stringifyCSV(rows: ParsedRow[], fields: string[]): string {
  return Papa.unparse(rows, {
    columns: fields
  })
}
