import 'fake-indexeddb/auto'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach } from 'vitest'
import { resetDBInstance, closeDB } from '@/storage/db'

// Cleanup after each test
afterEach(async () => {
  cleanup()
  await closeDB()
  resetDBInstance()

  // Clear IndexedDB
  const databases = await indexedDB.databases()
  for (const db of databases) {
    if (db.name) {
      indexedDB.deleteDatabase(db.name)
    }
  }
})

beforeEach(() => {
  resetDBInstance()
})
