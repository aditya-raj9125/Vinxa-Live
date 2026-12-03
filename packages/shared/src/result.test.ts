import { describe, expect, it } from 'vitest';
import { AppError } from './errors';
import { err, isErr, isOk, mapResult, ok, tryAsync, unwrapOr } from './result';

describe('Result helpers', () => {
  it('constructs and narrows values', () => {
    const success = ok(42);
    const failure = err(new AppError('NOT_FOUND', 'missing'));

    expect(isOk(success)).toBe(true);
    expect(isErr(failure)).toBe(true);
    expect(unwrapOr(success, 0)).toBe(42);
    expect(unwrapOr(failure, 0)).toBe(0);
    expect(mapResult(success, (value) => value * 2)).toEqual({ ok: true, value: 84 });
    expect(mapResult(failure, (value: number) => value * 2)).toBe(failure);
  });
});

describe('tryAsync', () => {
  it('wraps successful promises', async () => {
    await expect(tryAsync(() => Promise.resolve('done'))).resolves.toEqual({
      ok: true,
      value: 'done',
    });
  });

  it('converts thrown errors to AppError results', async () => {
    const result = await tryAsync(
      () => Promise.reject(new Error('network down')),
      'DB_ERROR',
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBeInstanceOf(AppError);
      expect(result.error.code).toBe('DB_ERROR');
      expect(result.error.message).toBe('network down');
    }
  });
});
