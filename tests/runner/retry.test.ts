import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  isTransientError,
  calculateRetryDelay,
  createRetryState,
  shouldRetry,
  updateRetryState,
  withRetry,
  DEFAULT_RETRY_POLICY,
  type RetryPolicy
} from '@/runner/retry'

describe('isTransientError', () => {
  it('should return true for network errors', () => {
    expect(isTransientError(new Error('Network error'))).toBe(true)
    expect(isTransientError(new Error('Failed to fetch'))).toBe(true)
    expect(isTransientError(new Error('Connection refused'))).toBe(true)
    expect(isTransientError(new Error('Request timeout'))).toBe(true)
  })

  it('should return true for memory errors', () => {
    expect(isTransientError(new Error('Out of memory'))).toBe(true)
    expect(isTransientError(new Error('Memory allocation failed'))).toBe(true)
    expect(isTransientError(new Error('Insufficient resource'))).toBe(true)
  })

  it('should return true for rate limiting errors', () => {
    expect(isTransientError(new Error('Rate limit exceeded'))).toBe(true)
    expect(isTransientError(new Error('Error 429: Too many requests'))).toBe(true)
  })

  it('should return false for permanent errors', () => {
    expect(isTransientError(new Error('Invalid model ID'))).toBe(false)
    expect(isTransientError(new Error('Syntax error'))).toBe(false)
    expect(isTransientError(new Error('Permission denied'))).toBe(false)
  })

  it('should be case insensitive', () => {
    expect(isTransientError(new Error('NETWORK ERROR'))).toBe(true)
    expect(isTransientError(new Error('TIMEOUT'))).toBe(true)
  })
})

describe('calculateRetryDelay', () => {
  beforeEach(() => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5) // No jitter
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('should return initial delay on first attempt', () => {
    const state = { attempt: 1, lastError: null, nextDelayMs: 0 }
    const policy: RetryPolicy = {
      maxRetries: 3,
      initialDelayMs: 1000,
      maxDelayMs: 30000,
      backoffMultiplier: 2
    }

    const delay = calculateRetryDelay(state, policy)

    expect(delay).toBe(1000)
  })

  it('should apply exponential backoff', () => {
    const policy: RetryPolicy = {
      maxRetries: 5,
      initialDelayMs: 1000,
      maxDelayMs: 30000,
      backoffMultiplier: 2
    }

    expect(calculateRetryDelay({ attempt: 1, lastError: null, nextDelayMs: 0 }, policy)).toBe(1000)
    expect(calculateRetryDelay({ attempt: 2, lastError: null, nextDelayMs: 0 }, policy)).toBe(2000)
    expect(calculateRetryDelay({ attempt: 3, lastError: null, nextDelayMs: 0 }, policy)).toBe(4000)
    expect(calculateRetryDelay({ attempt: 4, lastError: null, nextDelayMs: 0 }, policy)).toBe(8000)
  })

  it('should not exceed max delay', () => {
    const state = { attempt: 10, lastError: null, nextDelayMs: 0 }
    const policy: RetryPolicy = {
      maxRetries: 10,
      initialDelayMs: 1000,
      maxDelayMs: 5000,
      backoffMultiplier: 2
    }

    const delay = calculateRetryDelay(state, policy)

    expect(delay).toBe(5000)
  })

  it('should add jitter within ±10%', () => {
    vi.restoreAllMocks()

    const state = { attempt: 1, lastError: null, nextDelayMs: 0 }
    const policy: RetryPolicy = {
      maxRetries: 3,
      initialDelayMs: 1000,
      maxDelayMs: 30000,
      backoffMultiplier: 2
    }

    // Run multiple times to check jitter range
    const delays: number[] = []
    for (let i = 0; i < 100; i++) {
      delays.push(calculateRetryDelay(state, policy))
    }

    const minDelay = Math.min(...delays)
    const maxDelay = Math.max(...delays)

    expect(minDelay).toBeGreaterThanOrEqual(900) // 1000 - 10%
    expect(maxDelay).toBeLessThanOrEqual(1100) // 1000 + 10%
  })
})

describe('createRetryState', () => {
  it('should create initial state', () => {
    const state = createRetryState()

    expect(state.attempt).toBe(0)
    expect(state.lastError).toBeNull()
    expect(state.nextDelayMs).toBe(0)
  })
})

describe('shouldRetry', () => {
  it('should return true for transient errors under max retries', () => {
    const error = new Error('Network error')
    const state = { attempt: 0, lastError: null, nextDelayMs: 0 }
    const policy = DEFAULT_RETRY_POLICY

    expect(shouldRetry(error, state, policy)).toBe(true)
  })

  it('should return false for non-transient errors', () => {
    const error = new Error('Invalid input')
    const state = { attempt: 0, lastError: null, nextDelayMs: 0 }
    const policy = DEFAULT_RETRY_POLICY

    expect(shouldRetry(error, state, policy)).toBe(false)
  })

  it('should return false when max retries reached', () => {
    const error = new Error('Network error')
    const state = { attempt: 3, lastError: null, nextDelayMs: 0 }
    const policy: RetryPolicy = { ...DEFAULT_RETRY_POLICY, maxRetries: 3 }

    expect(shouldRetry(error, state, policy)).toBe(false)
  })

  it('should allow retries up to maxRetries - 1', () => {
    const error = new Error('Network error')
    const policy: RetryPolicy = { ...DEFAULT_RETRY_POLICY, maxRetries: 3 }

    expect(shouldRetry(error, { attempt: 0, lastError: null, nextDelayMs: 0 }, policy)).toBe(true)
    expect(shouldRetry(error, { attempt: 1, lastError: null, nextDelayMs: 0 }, policy)).toBe(true)
    expect(shouldRetry(error, { attempt: 2, lastError: null, nextDelayMs: 0 }, policy)).toBe(true)
    expect(shouldRetry(error, { attempt: 3, lastError: null, nextDelayMs: 0 }, policy)).toBe(false)
  })
})

describe('updateRetryState', () => {
  beforeEach(() => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('should increment attempt count', () => {
    const state = createRetryState()
    const error = new Error('Network error')
    const policy = DEFAULT_RETRY_POLICY

    const newState = updateRetryState(state, error, policy)

    expect(newState.attempt).toBe(1)
  })

  it('should store the last error', () => {
    const state = createRetryState()
    const error = new Error('Network error')
    const policy = DEFAULT_RETRY_POLICY

    const newState = updateRetryState(state, error, policy)

    expect(newState.lastError).toBe(error)
  })

  it('should calculate next delay', () => {
    const state = createRetryState()
    const error = new Error('Network error')
    const policy: RetryPolicy = {
      maxRetries: 3,
      initialDelayMs: 1000,
      maxDelayMs: 30000,
      backoffMultiplier: 2
    }

    const newState = updateRetryState(state, error, policy)

    expect(newState.nextDelayMs).toBe(1000)
  })
})

describe('withRetry', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should return result on first success', async () => {
    const fn = vi.fn().mockResolvedValue('success')
    const policy: RetryPolicy = { ...DEFAULT_RETRY_POLICY, maxRetries: 3 }

    const result = await withRetry(fn, policy)

    expect(result).toBe('success')
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('should retry on transient error', async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce('success')

    const policy: RetryPolicy = {
      maxRetries: 3,
      initialDelayMs: 100,
      maxDelayMs: 1000,
      backoffMultiplier: 2
    }

    const promise = withRetry(fn, policy)

    // Fast-forward past the retry delay
    await vi.advanceTimersByTimeAsync(200)

    const result = await promise

    expect(result).toBe('success')
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('should throw after max retries', async () => {
    vi.useRealTimers() // Use real timers for this test to avoid unhandled rejection issues

    const error = new Error('Network error')
    const fn = vi.fn().mockRejectedValue(error)

    const policy: RetryPolicy = {
      maxRetries: 2,
      initialDelayMs: 10, // Use very small delays for real timers
      maxDelayMs: 20,
      backoffMultiplier: 2
    }

    await expect(withRetry(fn, policy)).rejects.toThrow('Network error')
    expect(fn).toHaveBeenCalledTimes(3) // Initial + 2 retries

    vi.useFakeTimers() // Restore fake timers for other tests
  })

  it('should throw immediately for non-transient errors', async () => {
    const error = new Error('Invalid input')
    const fn = vi.fn().mockRejectedValue(error)

    const policy = DEFAULT_RETRY_POLICY

    await expect(withRetry(fn, policy)).rejects.toThrow('Invalid input')
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('should call onRetry callback', async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce('success')

    const onRetry = vi.fn()
    const policy: RetryPolicy = {
      maxRetries: 3,
      initialDelayMs: 100,
      maxDelayMs: 1000,
      backoffMultiplier: 2
    }

    const promise = withRetry(fn, policy, onRetry)
    await vi.advanceTimersByTimeAsync(200)
    await promise

    expect(onRetry).toHaveBeenCalledTimes(1)
    expect(onRetry).toHaveBeenCalledWith(
      expect.objectContaining({
        attempt: 1,
        lastError: expect.any(Error)
      })
    )
  })

  it('should use default policy when not provided', async () => {
    const fn = vi.fn().mockResolvedValue('success')

    const result = await withRetry(fn)

    expect(result).toBe('success')
  })

  it('should convert non-Error objects to Error', async () => {
    const fn = vi.fn().mockRejectedValue('string error')
    const policy: RetryPolicy = { ...DEFAULT_RETRY_POLICY, maxRetries: 0 }

    await expect(withRetry(fn, policy)).rejects.toThrow('string error')
  })
})

describe('DEFAULT_RETRY_POLICY', () => {
  it('should have sensible defaults', () => {
    expect(DEFAULT_RETRY_POLICY.maxRetries).toBe(3)
    expect(DEFAULT_RETRY_POLICY.initialDelayMs).toBe(1000)
    expect(DEFAULT_RETRY_POLICY.maxDelayMs).toBe(30000)
    expect(DEFAULT_RETRY_POLICY.backoffMultiplier).toBe(2)
  })
})
