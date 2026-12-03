import { describe, expect, it } from 'vitest';
import { normalize, shouldDropMicSegment, tokenSetSimilarity } from './echo';

describe('normalize', () => {
  it('lowercases and strips punctuation', () => {
    expect(normalize('  Hello,   World! ')).toBe('hello world');
  });
});

describe('tokenSetSimilarity', () => {
  it('is 1 for identical text with enough words', () => {
    expect(tokenSetSimilarity('we launch on friday', 'we launch on friday')).toBe(1);
  });

  it('computes Jaccard overlap', () => {
    expect(tokenSetSimilarity('we launch on friday', 'we launch on monday')).toBeCloseTo(0.6);
  });

  it('returns 0 for very short utterances', () => {
    expect(tokenSetSimilarity('yes okay', 'yes okay')).toBe(0);
  });
});

describe('shouldDropMicSegment', () => {
  const tab = { startMs: 1000, endMs: 4000, text: 'we launch on friday' };

  it('drops an echo inside the slack window', () => {
    expect(
      shouldDropMicSegment({ startMs: 1500, endMs: 4200, text: 'we launch on friday' }, [tab]),
    ).toBe(true);
  });

  it('keeps a dissimilar mic segment', () => {
    expect(
      shouldDropMicSegment({ startMs: 1500, endMs: 4200, text: 'totally different words here' }, [
        tab,
      ]),
    ).toBe(false);
  });

  it('keeps a mic segment outside the slack window', () => {
    expect(
      shouldDropMicSegment({ startMs: 9000, endMs: 9500, text: 'we launch on friday' }, [tab]),
    ).toBe(false);
  });

  it('keeps short utterances even when identical', () => {
    expect(
      shouldDropMicSegment({ startMs: 1500, endMs: 2000, text: 'yes okay' }, [
        { startMs: 1500, endMs: 2000, text: 'yes okay' },
      ]),
    ).toBe(false);
  });
});
