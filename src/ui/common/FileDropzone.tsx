import { useCallback, useState, DragEvent, ChangeEvent } from 'react'

interface FileDropzoneProps {
  onFile: (file: File) => void
  accept?: string
  disabled?: boolean
}

export default function FileDropzone({
  onFile,
  accept = '.jsonl,.json,.csv',
  disabled = false
}: FileDropzoneProps) {
  const [isDragging, setIsDragging] = useState(false)

  const handleDragOver = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(true)
  }, [])

  const handleDragLeave = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
  }, [])

  const handleDrop = useCallback(
    (e: DragEvent<HTMLDivElement>) => {
      e.preventDefault()
      e.stopPropagation()
      setIsDragging(false)

      if (disabled) return

      const files = e.dataTransfer.files
      if (files.length > 0) {
        onFile(files[0])
      }
    },
    [onFile, disabled]
  )

  const handleChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      if (disabled) return

      const files = e.target.files
      if (files && files.length > 0) {
        onFile(files[0])
      }
    },
    [onFile, disabled]
  )

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`relative border-2 border-dashed rounded-lg p-8 text-center transition-colors ${
        isDragging
          ? 'border-white bg-gray-900'
          : 'border-gray-700 hover:border-gray-500'
      } ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
    >
      <input
        type="file"
        accept={accept}
        onChange={handleChange}
        disabled={disabled}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
      />

      <div className="space-y-2">
        <div className="text-gray-400">
          {isDragging ? (
            <span className="text-white">Drop file here</span>
          ) : (
            <>
              <span className="text-white">Drop a file here</span> or{' '}
              <span className="text-white underline">browse</span>
            </>
          )}
        </div>
        <div className="text-sm text-gray-500">Supports JSONL and CSV files</div>
      </div>
    </div>
  )
}
