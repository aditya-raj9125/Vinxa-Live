import { AppError, toAppError } from './errors';

export interface RetryOptions {
  /** Number of retries after the first attempt. Default 2. */
  retries?: number;
  /** Base delay in ms. Default 300. */
  baseDelayMs?: number;
  /** Maximum delay in ms. Default 5000. */
  maxDelayMs?: number;
  /** Abort signal checked before each attempt and during backoff. */
  signal?: AbortSignal;
  /** Jitter source in [0,1). Default `Math.random` (injectable for tests). */
  jitter?: () => number;
  /** Decide whether an error is worth retrying. Default: always. */
  shouldRetry?: (error: unknown, attempt: number) => boolean;
}

function abortError(): AppError {
  return new AppError('INTERNAL', 'Operation aborted', { retryable: true });
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted === true) {
      reject(abortError());
      return;
    }

    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };

    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Retry an idempotent async operation with exponential backoff and jitter.
 * Throws the final failure as an {@link AppError}; aborts promptly.
 */
export async function withRetry<T>(
  operation: (attempt: number) => Promise<T>,
  options: RetryOptions = {},
): Promise<T> {
  const retries = options.retries ?? 2;
  const baseDelayMs = options.baseDelayMs ?? 300;
  const maxDelayMs = options.maxDelayMs ?? 5000;
  const jitter = options.jitter ?? Math.random;
  const shouldRetry = options.shouldRetry ?? (() => true);
  const signal = options.signal;

  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    if (signal?.aborted === true) throw abortError();

    try {
      return await operation(attempt);
    } catch (error) {
      lastError = error;

      const canRetry = attempt < retries && !signal?.aborted && shouldRetry(error, attempt);
      if (!canRetry) break;

      const exponential = Math.min(maxDelayMs, baseDelayMs * 2 ** attempt);
      const delay = Math.round(exponential * (0.5 + jitter() * 0.5));
      await sleep(delay, signal);
    }
  }

  throw toAppError(lastError);
}
