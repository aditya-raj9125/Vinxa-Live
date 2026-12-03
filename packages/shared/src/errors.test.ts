import { describe, expect, it } from 'vitest';
import { AppError, serializeError, toAppError } from './errors';

describe('AppError', () => {
  it('derives status and retryability from the code', () => {
    const error = new AppError('VALIDATION', 'bad input');
    expect(error.status).toBe(400);
    expect(error.retryable).toBe(false);
    expect(error.userMessage).toContain('not valid');
    expect(error.name).toBe('AppError');
  });

  it('honours explicit overrides', () => {
    const error = new AppError('INTERNAL', 'boom', {
      status: 418,
      retryable: true,
      userMessage: 'Teapot',
    });
    expect(error.status).toBe(418);
    expect(error.retryable).toBe(true);
    expect(error.userMessage).toBe('Teapot');
  });
});

describe('toAppError', () => {
  it('returns an AppError unchanged', () => {
    const original = new AppError('FORBIDDEN', 'nope');
    expect(toAppError(original)).toBe(original);
  });

  it('maps Postgrest error codes', () => {
    expect(toAppError({ code: '23505', message: 'dup' }).code).toBe('CONFLICT');
    expect(toAppError({ code: '42501', message: 'rls' }).code).toBe('FORBIDDEN');
    expect(toAppError({ code: 'PGRST116', message: 'missing' }).code).toBe('NOT_FOUND');
    expect(toAppError({ code: 'P0002', message: 'missing' }).code).toBe('NOT_FOUND');
    expect(toAppError({ code: '28000', message: 'anon' }).code).toBe('UNAUTHENTICATED');
    expect(toAppError({ code: '99999', message: 'odd' }).code).toBe('INTERNAL');
  });

  it('maps DOMException names', () => {
    expect(toAppError(new DOMException('denied', 'NotAllowedError')).code).toBe('FORBIDDEN');
    expect(toAppError(new DOMException('gone', 'NotFoundError')).code).toBe('NOT_FOUND');
    const aborted = toAppError(new DOMException('stop', 'AbortError'));
    expect(aborted.code).toBe('INTERNAL');
    expect(aborted.retryable).toBe(true);
  });

  it('converts unknown values with the requested fallback', () => {
    const fromString = toAppError('weird', 'DB_ERROR');
    expect(fromString.code).toBe('DB_ERROR');
    expect(fromString.cause).toBe('weird');
  });
});

describe('serializeError', () => {
  it('returns only user-safe fields', () => {
    const serialized = serializeError(new AppError('RATE_LIMITED', 'raw detail'), 'req-1');
    expect(serialized.code).toBe('RATE_LIMITED');
    expect(typeof serialized.message).toBe('string');
    expect(serialized.retryable).toBe(true);
    expect(serialized.requestId).toBe('req-1');
    expect(JSON.stringify(serialized)).not.toContain('raw detail');
  });
});
