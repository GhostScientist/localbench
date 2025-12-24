import { createContext, useContext, useEffect, useState, ReactNode } from 'react'
import { IDBPDatabase } from 'idb'
import { getDB, LocalBenchDB } from '@/storage/db'

interface DatabaseContextValue {
  db: IDBPDatabase<LocalBenchDB> | null
  isReady: boolean
  error: Error | null
}

const DatabaseContext = createContext<DatabaseContextValue>({
  db: null,
  isReady: false,
  error: null
})

export function DatabaseProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<IDBPDatabase<LocalBenchDB> | null>(null)
  const [isReady, setIsReady] = useState(false)
  const [error, setError] = useState<Error | null>(null)

  useEffect(() => {
    let mounted = true

    async function init() {
      try {
        const database = await getDB()
        if (mounted) {
          setDb(database)
          setIsReady(true)
        }
      } catch (e) {
        if (mounted) {
          setError(e instanceof Error ? e : new Error('Failed to initialize database'))
        }
      }
    }

    init()

    return () => {
      mounted = false
    }
  }, [])

  return (
    <DatabaseContext.Provider value={{ db, isReady, error }}>
      {children}
    </DatabaseContext.Provider>
  )
}

export function useDatabase() {
  const context = useContext(DatabaseContext)

  if (context === undefined) {
    throw new Error('useDatabase must be used within a DatabaseProvider')
  }

  return context
}
