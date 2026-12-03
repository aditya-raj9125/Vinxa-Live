import { describe, expect, it } from 'vitest';
import {
  CaptureSurfaceSchema,
  LanguageSchema,
  PlatformSchema,
  SourceSchema,
  WordSchema,
} from './common';

describe('common schemas', () => {
  it('accepts contract values', () => {
    expect(SourceSchema.parse('mic')).toBe('mic');
    expect(CaptureSurfaceSchema.parse('web_tab')).toBe('web_tab');
    expect(PlatformSchema.parse('google_meet')).toBe('google_meet');
    expect(LanguageSchema.parse('en-IN')).toBe('en-IN');
    expect(WordSchema.parse({ w: 'hello', s: 0, e: 300, c: 0.9 })).toEqual({
      w: 'hello',
      s: 0,
      e: 300,
      c: 0.9,
    });
  });

  it('rejects unknown values', () => {
    expect(SourceSchema.safeParse('speaker').success).toBe(false);
    expect(LanguageSchema.safeParse('fr-FR').success).toBe(false);
    expect(WordSchema.safeParse({ w: 'x', s: -1, e: 0 }).success).toBe(false);
  });
});
