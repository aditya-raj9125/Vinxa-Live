import { describe, expect, it } from 'vitest';
import { corsHeaders, parseAllowedExtensionIds } from './cors';

describe('parseAllowedExtensionIds', () => {
  it('splits, trims and drops blanks', () => {
    expect(parseAllowedExtensionIds(' abc , def ,, ')).toEqual(['abc', 'def']);
    expect(parseAllowedExtensionIds(undefined)).toEqual([]);
  });
});

describe('corsHeaders', () => {
  it('allows exact extension origins', () => {
    const headers = corsHeaders('chrome-extension://abc', ['abc', 'def']);
    expect(headers?.['Access-Control-Allow-Origin']).toBe('chrome-extension://abc');
    expect(headers?.Vary).toBe('Origin');
  });

  it('rejects other origins and missing origins', () => {
    expect(corsHeaders('https://evil.example', ['abc'])).toBeNull();
    expect(corsHeaders('chrome-extension://def', ['abc'])).toBeNull();
    expect(corsHeaders(null, ['abc'])).toBeNull();
  });
});
