/**
 * NETWORK UTILITY SERVICE
 * 
 * Provides retry logic and error handling for network operations.
 */

export interface RetryOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  backoffMultiplier?: number;
  retryCondition?: (error: unknown) => boolean;
  onRetry?: (attempt: number, error: unknown) => void;
}

const DEFAULT_OPTIONS: Required<Omit<RetryOptions, 'onRetry'>> & { onRetry?: RetryOptions['onRetry'] } = {
  maxAttempts: 3,
  baseDelayMs: 1000,
  maxDelayMs: 10000,
  backoffMultiplier: 2,
  retryCondition: isRetryableError,
};

/**
 * Check if an error is retryable (network issues, temporary failures).
 */
export function isRetryableError(error: unknown): boolean {
  if (!error) return false;
  
  // Check for common network error patterns
  const errorMessage = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  
  const retryablePatterns = [
    'network',
    'timeout',
    'econnreset',
    'econnrefused',
    'enotfound',
    'unavailable',
    'too many requests',
    '429',
    '500',
    '502',
    '503',
    '504',
    'failed to fetch',
    'load failed',
    'aborted',
    'quota exceeded',
  ];
  
  return retryablePatterns.some(pattern => errorMessage.includes(pattern));
}

/**
 * Check if error is a rate limit error.
 */
export function isRateLimitError(error: unknown): boolean {
  const errorMessage = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return errorMessage.includes('rate') || errorMessage.includes('429') || errorMessage.includes('quota');
}

/**
 * Sleep for a specified duration.
 */
const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Execute a function with automatic retry on failure.
 * Uses exponential backoff with jitter.
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  let lastError: unknown;
  
  for (let attempt = 1; attempt <= opts.maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      
      // Don't retry if it's not a retryable error
      if (!opts.retryCondition(error)) {
        throw error;
      }
      
      // Don't retry if we've exhausted attempts
      if (attempt >= opts.maxAttempts) {
        break;
      }
      
      // Calculate delay with exponential backoff and jitter
      const exponentialDelay = opts.baseDelayMs * Math.pow(opts.backoffMultiplier, attempt - 1);
      const jitter = Math.random() * 0.3 * exponentialDelay; // 0-30% jitter
      const delay = Math.min(exponentialDelay + jitter, opts.maxDelayMs);
      
      // Call onRetry callback
      opts.onRetry?.(attempt, error);
      
      console.warn(`Retry attempt ${attempt}/${opts.maxAttempts} after ${Math.round(delay)}ms:`, error);
      
      await sleep(delay);
    }
  }
  
  throw lastError;
}

/**
 * Wrapper for Firestore operations with retry logic.
 */
export async function firestoreWithRetry<T>(
  operation: () => Promise<T>,
  operationName: string = 'Firestore operation'
): Promise<T> {
  return withRetry(operation, {
    maxAttempts: 3,
    baseDelayMs: 500,
    maxDelayMs: 5000,
    onRetry: (attempt, error) => {
      console.warn(`${operationName} failed (attempt ${attempt}), retrying...`, error);
    }
  });
}

/**
 * Parse error message for user display.
 */
export function getUserFriendlyError(error: unknown): string {
  if (!error) return 'An unknown error occurred';
  
  const message = error instanceof Error ? error.message : String(error);
  
  // Map technical errors to user-friendly messages
  const errorMappings: [RegExp | string, string][] = [
    [/network|fetch|timeout|connection/i, 'Network error. Please check your internet connection and try again.'],
    [/permission|unauthorized|forbidden/i, 'You don\'t have permission to perform this action.'],
    [/not found|404/i, 'The requested item was not found.'],
    [/rate|429|quota|too many/i, 'Too many requests. Please wait a moment and try again.'],
    [/session.*expired|auth.*invalid/i, 'Your session has expired. Please sign in again.'],
    [/duplicate/i, message], // Keep duplicate detection messages
    [/anonymous.*limit/i, message], // Keep anonymous limit messages
    [/at least|must be|invalid/i, message], // Keep validation messages
  ];
  
  for (const [pattern, friendlyMessage] of errorMappings) {
    if (typeof pattern === 'string' ? message.includes(pattern) : pattern.test(message)) {
      return friendlyMessage;
    }
  }
  
  // Default: return original message if it's not too technical
  if (message.length < 200 && !message.includes('at ') && !message.includes('Error:')) {
    return message;
  }
  
  return 'An error occurred. Please try again.';
}

/**
 * Create a debounced version of a function.
 */
export function debounce<T extends (...args: unknown[]) => unknown>(
  fn: T,
  delayMs: number
): (...args: Parameters<T>) => void {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  
  return (...args: Parameters<T>) => {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
    timeoutId = setTimeout(() => {
      fn(...args);
      timeoutId = null;
    }, delayMs);
  };
}

/**
 * Create a throttled version of a function.
 */
export function throttle<T extends (...args: unknown[]) => unknown>(
  fn: T,
  limitMs: number
): (...args: Parameters<T>) => void {
  let lastCall = 0;
  
  return (...args: Parameters<T>) => {
    const now = Date.now();
    if (now - lastCall >= limitMs) {
      lastCall = now;
      fn(...args);
    }
  };
}

/**
 * Wrap a promise with a timeout.
 * Rejects with TimeoutError if the operation takes too long.
 */
export class TimeoutError extends Error {
  constructor(message: string = 'Operation timed out') {
    super(message);
    this.name = 'TimeoutError';
  }
}

export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  operationName: string = 'Operation'
): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(new TimeoutError(`${operationName} timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });
  
  try {
    const result = await Promise.race([promise, timeoutPromise]);
    return result;
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  }
}

/**
 * Firestore operation with both timeout and retry.
 */
export async function firestoreWithTimeoutAndRetry<T>(
  operation: () => Promise<T>,
  options: {
    timeoutMs?: number;
    operationName?: string;
    maxRetries?: number;
  } = {}
): Promise<T> {
  const {
    timeoutMs = 15000, // 15 second default timeout
    operationName = 'Firestore operation',
    maxRetries = 3
  } = options;
  
  return withRetry(
    () => withTimeout(operation(), timeoutMs, operationName),
    {
      maxAttempts: maxRetries,
      baseDelayMs: 500,
      maxDelayMs: 5000,
      onRetry: (attempt, error) => {
        console.warn(`${operationName} failed (attempt ${attempt}), retrying...`, error);
      }
    }
  );
}
