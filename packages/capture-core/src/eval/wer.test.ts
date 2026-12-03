import { describe, expect, it } from 'vitest';
import { normalizeWords, wordErrorRate } from './wer';

describe('normalizeWords', () => {
  it('lowercases, strips punctuation and collapses spaces', () => {
    expect(normalizeWords('Hello,   World!')).toEqual(['hello', 'world']);
    expect(normalizeWords('   ')).toEqual([]);
  });
});

describe('wordErrorRate', () => {
  it('reports 10% for one substitution in ten words', () => {
    const reference = 'one two three four five six seven eight nine ten';
    const hypothesis = 'one two three four five six seven eight nine eleven';
    const result = wordErrorRate(reference, hypothesis);
    expect(result.wer).toBeCloseTo(0.1);
    expect(result.substitutions).toBe(1);
    expect(result.insertions).toBe(0);
    expect(result.deletions).toBe(0);
  });

  it('counts insertions', () => {
    const result = wordErrorRate('hello world', 'hello big world');
    expect(result.insertions).toBe(1);
    expect(result.wer).toBeCloseTo(0.5);
  });

  it('counts deletions', () => {
    const result = wordErrorRate('hello big world', 'hello world');
    expect(result.deletions).toBe(1);
  });

  it('is zero for identical text', () => {
    expect(wordErrorRate('Hello, world!', 'hello world').wer).toBe(0);
  });

  it('returns 1 when the reference is empty but the hypothesis is not', () => {
    expect(wordErrorRate('', 'extra words').wer).toBe(1);
    expect(wordErrorRate('', '').wer).toBe(0);
  });
});
