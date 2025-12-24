import { Outlet, Link, useLocation } from 'react-router-dom'
import { useDatabase } from '@/context/DatabaseContext'

export default function MainLayout() {
  const { isReady, error } = useDatabase()
  const location = useLocation()

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-8">
        <div className="card p-6 max-w-md text-center">
          <h1 className="text-xl font-bold mb-2">Database Error</h1>
          <p className="text-gray-400">{error.message}</p>
        </div>
      </div>
    )
  }

  if (!isReady) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-gray-400">Loading...</div>
      </div>
    )
  }

  const isHome = location.pathname === '/'

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-gray-800 bg-black sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <span className="text-xl font-bold tracking-tight">LocalBench</span>
          </Link>

          <nav className="flex items-center gap-4">
            <Link
              to="/lab"
              className={`text-sm hover:text-white transition-colors ${
                location.pathname === '/lab' ? 'text-white' : 'text-gray-400'
              }`}
            >
              Runtime Lab
            </Link>
            {!isHome && (
              <Link to="/builder" className="btn btn-primary text-sm">
                New Experiment
              </Link>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-gray-800 py-4 mt-auto">
        <div className="max-w-7xl mx-auto px-4 text-center text-sm text-gray-500">
          LocalBench v0.1.0 — Local-first experiment runner
        </div>
      </footer>
    </div>
  )
}
