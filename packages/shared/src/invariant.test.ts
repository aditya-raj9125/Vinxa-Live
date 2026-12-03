import { describe, expect, it } from 'vitest';
import { AppError } from './errors';
import { assertNever, invariant } from './invariant';

describe('invariant', () => {
  it('passes truthy conditions through', () => {
    const value: string | null = 'ok';
    invariant(value, 'must exist');
    expect(value).toBe('ok');
  });

  it('throws a typed AppError for falsy conditions', () => {
    expect(() => invariant(false, 'broken state')).toThrow(AppError);
    try {
      invariant(0, 'zero is falsy');
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe('INTERNAL');
    }
  });
});

describe('assertNever', () => {
  it('throws when reached', () => {
    expect(() => assertNever('unexpected' as never)).toThrow(AppError);
  });
});
