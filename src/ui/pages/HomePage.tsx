import { Link } from 'react-router-dom'
import { useRecipes } from '@/hooks/useRecipes'
import { Card, CardContent, Button, Badge } from '@/ui/common'
import { formatRelativeTime, truncate } from '@/utils'

export default function HomePage() {
  const { recipes, isLoading, remove } = useRecipes()

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold">Experiments</h1>
          <p className="text-gray-400 mt-1">
            Run prompt experiments locally against HuggingFace models
          </p>
        </div>
        <Link to="/builder">
          <Button>New Experiment</Button>
        </Link>
      </div>

      {isLoading ? (
        <div className="text-center py-12 text-gray-400">Loading...</div>
      ) : recipes.length === 0 ? (
        <Card>
          <CardContent className="text-center py-12">
            <h3 className="text-lg font-medium mb-2">No experiments yet</h3>
            <p className="text-gray-400 mb-4">
              Create your first experiment to get started
            </p>
            <Link to="/builder">
              <Button>Create Experiment</Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {recipes.map((recipe) => (
            <Card key={recipe.recipe_id}>
              <CardContent>
                <div className="flex items-start justify-between">
                  <div className="flex-1 min-w-0">
                    <Link
                      to={`/builder/${recipe.recipe_id}`}
                      className="text-lg font-medium hover:underline"
                    >
                      {recipe.name || 'Untitled Experiment'}
                    </Link>
                    {recipe.description && (
                      <p className="text-gray-400 text-sm mt-1">
                        {truncate(recipe.description, 100)}
                      </p>
                    )}
                    <div className="flex items-center gap-4 mt-3 text-sm text-gray-500">
                      <span>{recipe.scenario_source.row_count} scenarios</span>
                      <span>{recipe.models.length} models</span>
                      <span>Created {formatRelativeTime(recipe.created_at)}</span>
                    </div>
                    {recipe.tags.length > 0 && (
                      <div className="flex gap-2 mt-2">
                        {recipe.tags.map((tag) => (
                          <Badge key={tag}>{tag}</Badge>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 ml-4">
                    <Link to={`/builder/${recipe.recipe_id}`}>
                      <Button variant="secondary" size="sm">
                        Edit
                      </Button>
                    </Link>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        if (confirm('Delete this experiment?')) {
                          remove(recipe.recipe_id)
                        }
                      }}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <div className="mt-12 pt-8 border-t border-gray-800">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-medium">Runtime Lab</h2>
            <p className="text-gray-400 text-sm mt-1">
              Benchmark your device and discover the best runtime for your models
            </p>
          </div>
          <Link to="/lab">
            <Button variant="secondary">Open Runtime Lab</Button>
          </Link>
        </div>
      </div>
    </div>
  )
}
