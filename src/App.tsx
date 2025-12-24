import { useEffect } from 'react'
import { Routes, Route } from 'react-router-dom'
import { DatabaseProvider } from '@/context/DatabaseContext'
import { initializeRuntimeRegistry } from '@/runtime'
import MainLayout from '@/ui/layouts/MainLayout'
import HomePage from '@/ui/pages/HomePage'
import ExperimentBuilderPage from '@/ui/pages/ExperimentBuilderPage'
import RunBenchPage from '@/ui/pages/RunBenchPage'
import ResultsPage from '@/ui/pages/ResultsPage'
import ExportPage from '@/ui/pages/ExportPage'
import RuntimeLabPage from '@/ui/pages/RuntimeLabPage'

function App() {
  // Initialize runtime providers on startup
  useEffect(() => {
    initializeRuntimeRegistry()
  }, [])
  return (
    <DatabaseProvider>
      <Routes>
        <Route element={<MainLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/builder" element={<ExperimentBuilderPage />} />
          <Route path="/builder/:recipeId" element={<ExperimentBuilderPage />} />
          <Route path="/run/:runId" element={<RunBenchPage />} />
          <Route path="/run/new/:recipeId" element={<RunBenchPage />} />
          <Route path="/results/:runId" element={<ResultsPage />} />
          <Route path="/export/:runId" element={<ExportPage />} />
          <Route path="/lab" element={<RuntimeLabPage />} />
        </Route>
      </Routes>
    </DatabaseProvider>
  )
}

export default App
