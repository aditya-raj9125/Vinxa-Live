import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLogger, redact } from './logger';

describe('redact', () => {
  it('removes sensitive keys at any depth', () => {
    const result = redact({
      token: 'abc',
      nested: { email: 'a@b.com', safe: 'ok' },
      list: [{ text: 'secret words', count: 2 }],
    });

    expect(result).toEqual({
      token: '[redacted]',
      nested: { email: '[redacted]', safe: 'ok' },
      list: [{ text: '[redacted]', count: 2 }],
    });
  });

  it('stops at the depth limit instead of recursing forever', () => {
    const deep = { a: { b: { c: { d: { e: { f: { g: { h: 1 } } } } } } } };
    expect(() => redact(deep)).not.toThrow();
    expect(JSON.stringify(redact(deep))).toContain('max-depth');
  });

  it('serialises Error and Date values', () => {
    expect(redact(new Error('boom'))).toEqual({ name: 'Error', message: 'boom' });
    expect(redact(new Date('2026-12-03T00:00:00.000Z'))).toBe('2026-12-03T00:00:00.000Z');
  });
});

describe('createLogger', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('writes JSON lines with the scope and redacted metadata', () => {
    const spy = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const logger = createLogger('test-scope');

    logger.info('hello', { token: 'nope', requestId: 'r1' });

    expect(spy).toHaveBeenCalledTimes(1);
    const calls: unknown[][] = spy.mock.calls;
    const firstArg = calls[0]?.[0];
    if (typeof firstArg !== 'string') throw new Error('expected a string log line');
    const line = firstArg;
    expect(typeof line).toBe('string');
    const parsed: unknown = JSON.parse(line);
    if (typeof parsed !== 'object' || parsed === null) throw new Error('expected JSON object');
    const record = parsed as Record<string, unknown>;
    expect(record.scope).toBe('test-scope');
    expect(record.msg).toBe('hello');
    expect(record.token).toBe('[redacted]');
    expect(record.requestId).toBe('r1');
  });

  it('never throws into application code', () => {
    vi.spyOn(console, 'info').mockImplementation(() => {
      throw new Error('console exploded');
    });
    expect(() => createLogger('safe').info('still fine')).not.toThrow();
  });
});
