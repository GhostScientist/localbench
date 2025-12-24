import { useState, useCallback } from 'react'
import { parseJSONLFile, parseCSVFile, type ParseResult } from '@/utils'

export type FileType = 'jsonl' | 'csv'

export interface ImportState {
  file: File | null
  fileType: FileType | null
  parseResult: ParseResult | null
  isLoading: boolean
  error: Error | null
}

export function useFileImport() {
  const [state, setState] = useState<ImportState>({
    file: null,
    fileType: null,
    parseResult: null,
    isLoading: false,
    error: null
  })

  const importFile = useCallback(async (file: File) => {
    setState((prev) => ({
      ...prev,
      file,
      isLoading: true,
      error: null
    }))

    try {
      const extension = file.name.split('.').pop()?.toLowerCase()
      let parseResult: ParseResult
      let fileType: FileType

      if (extension === 'jsonl' || extension === 'json') {
        parseResult = await parseJSONLFile(file)
        fileType = 'jsonl'
      } else if (extension === 'csv') {
        parseResult = await parseCSVFile(file)
        fileType = 'csv'
      } else {
        throw new Error(`Unsupported file type: ${extension}. Use .jsonl or .csv`)
      }

      setState({
        file,
        fileType,
        parseResult,
        isLoading: false,
        error: null
      })

      return parseResult
    } catch (e) {
      const error = e instanceof Error ? e : new Error('Failed to parse file')
      setState((prev) => ({
        ...prev,
        isLoading: false,
        error
      }))
      throw error
    }
  }, [])

  const reset = useCallback(() => {
    setState({
      file: null,
      fileType: null,
      parseResult: null,
      isLoading: false,
      error: null
    })
  }, [])

  return {
    ...state,
    importFile,
    reset
  }
}
