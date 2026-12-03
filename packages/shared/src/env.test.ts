import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { AppError } from './errors';
import { parseEnv } from './env';

const schema = z.object({
  API_URL: z.string().url(),
  PORT: z.coerce.number().int().positive(),
});

describe('parseEnv', () => {
  it('returns parsed values', () => {
    const env = parseEnv(schema, { API_URL: 'https://example.com', PORT: '3000' });
    expect(env).toEqual({ API_URL: 'https://example.com', PORT: 3000 });
  });

  it('treats empty strings as unset so defaults apply', () => {
    const withDefault = z.object({
      PORT: z.coerce.number().int().positive().default(3000),
      KEY: z.string().min(10).optional(),
    });
    expect(parseEnv(withDefault, { PORT: '', KEY: '   ' })).toEqual({ PORT: 3000 });
  });

  it('reports a required field whose value is empty', () => {
    try {
      parseEnv(schema, { API_URL: '', PORT: '3000' });
      throw new Error('expected parseEnv to throw');
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).message).toContain('API_URL');
    }
  });

  it('throws a readable AppError listing field paths, not values', () => {
    try {
      parseEnv(schema, { API_URL: 'not-a-url', PORT: '0' });
      throw new Error('expected parseEnv to throw');
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      const appError = error as AppError;
      expect(appError.message).toContain('API_URL');
      expect(appError.message).toContain('PORT');
      expect(appError.message).not.toContain('not-a-url');
    }
  });
});
