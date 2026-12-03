import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppError } from './errors';
import { withRetry } from './retry';

describe('withRetry', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('retries failures and returns the eventual value', async () => {
    vi.useFakeTimers();
    let calls = 0;

    const promise = withRetry(
      () => {
        calls += 1;
        if (calls < 3) return Promise.reject(new Error('transient'));
        return Promise.resolve('ok');
      },
      { retries: 2, baseDelayMs: 100, jitter: () => 0 },
    );

    await vi.runAllTimersAsync();
    await expect(promise).resolves.toBe('ok');
    expect(calls).toBe(3);
  });

  it('throws a typed AppError after exhausting retries', async () => {
    vi.useFakeTimers();
    let calls = 0;

    const promise = withRetry(
      () => {
        calls += 1;
        return Promise.reject(new Error('always'));
      },
      { retries: 2, baseDelayMs: 10, jitter: () => 0 },
    );

    const assertion = expect(promise).rejects.toBeInstanceOf(AppError);
    await vi.runAllTimersAsync();
    await assertion;
    expect(calls).toBe(3);
  });

  it('stops when shouldRetry returns false', async () => {
    let calls = 0;
    await expect(
      withRetry(
        () => {
          calls += 1;
          return Promise.reject(new Error('hopeless'));
        },
        { retries: 5, shouldRetry: () => false },
      ),
    ).rejects.toBeInstanceOf(AppError);
    expect(calls).toBe(1);
  });

  it('rejects immediately when the signal is already aborted', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(
      withRetry(() => Promise.resolve('never'), { signal: controller.signal }),
    ).rejects.toBeInstanceOf(AppError);
  });
});
