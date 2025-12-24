interface Step {
  id: string
  label: string
}

interface StepperProps {
  steps: Step[]
  currentStep: number
  onStepClick?: (index: number) => void
}

export default function Stepper({ steps, currentStep, onStepClick }: StepperProps) {
  return (
    <nav className="flex items-center justify-center">
      <ol className="flex items-center space-x-2">
        {steps.map((step, index) => {
          const isCompleted = index < currentStep
          const isCurrent = index === currentStep
          const isClickable = onStepClick && index <= currentStep

          return (
            <li key={step.id} className="flex items-center">
              <button
                onClick={() => isClickable && onStepClick(index)}
                disabled={!isClickable}
                className={`flex items-center gap-2 px-3 py-2 rounded transition-colors ${
                  isCurrent
                    ? 'bg-white text-black'
                    : isCompleted
                    ? 'bg-gray-800 text-white hover:bg-gray-700'
                    : 'bg-gray-900 text-gray-500 cursor-not-allowed'
                } ${isClickable ? 'cursor-pointer' : ''}`}
              >
                <span
                  className={`w-6 h-6 flex items-center justify-center rounded-full text-sm font-medium ${
                    isCurrent
                      ? 'bg-black text-white'
                      : isCompleted
                      ? 'bg-white text-black'
                      : 'bg-gray-700 text-gray-400'
                  }`}
                >
                  {isCompleted ? '✓' : index + 1}
                </span>
                <span className="text-sm font-medium hidden sm:inline">{step.label}</span>
              </button>

              {index < steps.length - 1 && (
                <div
                  className={`w-8 h-px mx-2 ${
                    index < currentStep ? 'bg-white' : 'bg-gray-700'
                  }`}
                />
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
