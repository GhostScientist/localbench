export interface RetryPolicy {
  maxRetries: number
  initialDelayMs: number
  maxDelayMs: number
  backoffMultiplier: number
}

export const DEFAULT_RETRY_POLICY: RetryPolicy = {
  maxRetries: 3,
  initialDelayMs: 1000,
  maxDelayMs: 30000,
  backoffMultiplier: 2
}

export interface RetryState {
  attempt: number
  lastError: Error | null
  nextDelayMs: number
}

/**
 * Determines if an error is transient and should be retried
 */
export function isTransientError(error: Error): boolean {
  const message = error.message.toLowerCase()

  // Network-related errors
  if (
    message.includes('network') ||
    message.includes('fetch') ||
    message.includes('timeout') ||
    message.includes('connection')
  ) {
    return true
  }

  // Memory/resource errors (might succeed on retry after GC)
  if (
    message.includes('out of memory') ||
    message.includes('memory') ||
    message.includes('resource')
  ) {
    return true
  }

  // Rate limiting
  if (message.includes('rate limit') || message.includes('429')) {
    return true
  }

  return false
}

/**
 * Calculate the delay for the next retry attempt
 */
export function calculateRetryDelay(state: RetryState, policy: RetryPolicy): number {
  const delay = Math.min(
    policy.initialDelayMs * Math.pow(policy.backoffMultiplier, state.attempt - 1),
    policy.maxDelayMs
  )
  // Add some jitter (±10%)
  const jitter = delay * 0.1 * (Math.random() * 2 - 1)
  return Math.round(delay + jitter)
}

/**
 * Create initial retry state
 */
export function createRetryState(): RetryState {
  return {
    attempt: 0,
    lastError: null,
    nextDelayMs: 0
  }
}

/**
 * Check if we should retry based on the current state and policy
 */
export function shouldRetry(
  error: Error,
  state: RetryState,
  policy: RetryPolicy
): boolean {
  if (state.attempt >= policy.maxRetries) {
    return false
  }

  return isTransientError(error)
}

/**
 * Update retry state after a failed attempt
 */
export function updateRetryState(
  state: RetryState,
  error: Error,
  policy: RetryPolicy
): RetryState {
  const newAttempt = state.attempt + 1
  return {
    attempt: newAttempt,
    lastError: error,
    nextDelayMs: calculateRetryDelay({ ...state, attempt: newAttempt }, policy)
  }
}

/**
 * Sleep for the specified duration
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Execute a function with retry logic
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  policy: RetryPolicy = DEFAULT_RETRY_POLICY,
  onRetry?: (state: RetryState) => void
): Promise<T> {
  let state = createRetryState()

  while (true) {
    try {
      return await fn()
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error))

      if (!shouldRetry(err, state, policy)) {
        throw err
      }

      state = updateRetryState(state, err, policy)
      onRetry?.(state)

      await sleep(state.nextDelayMs)
    }
  }
}
