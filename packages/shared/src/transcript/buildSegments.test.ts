import { describe, expect, it } from 'vitest';
import { buildSegments, groupWords } from './buildSegments';
import type { WordInput } from './types';

function word(
  text: string,
  startMs: number,
  endMs: number,
  extra: Partial<WordInput> = {},
): WordInput {
  return { word: text, startMs, endMs, confidence: 0.9, ...extra };
}

describe('buildSegments', () => {
  it('returns [] for no words', () => {
    expect(buildSegments([])).toEqual([]);
  });

  it('closes the trailing group and computes mean confidence', () => {
    const segments = buildSegments([
      word('hello', 0, 200, { confidence: 0.8 }),
      word('there', 250, 500, { confidence: 1 }),
    ]);
    expect(segments).toHaveLength(1);
    expect(segments[0]?.text).toBe('hello there');
    expect(segments[0]?.startMs).toBe(0);
    expect(segments[0]?.endMs).toBe(500);
    expect(segments[0]?.confidence).toBeCloseTo(0.9);
  });

  it('splits on speaker change', () => {
    const segments = buildSegments([
      word('one', 0, 200, { speaker: 0 }),
      word('two', 250, 500, { speaker: 1 }),
    ]);
    expect(segments.map((segment) => segment.text)).toEqual(['one', 'two']);
    expect(segments.map((segment) => segment.speaker)).toEqual([0, 1]);
  });

  it('keeps a single speaker together', () => {
    const segments = buildSegments([
      word('one', 0, 200, { speaker: 1 }),
      word('two', 250, 500, { speaker: 1 }),
    ]);
    expect(segments).toHaveLength(1);
  });

  it('splits when the gap exceeds 1200 ms but not at exactly 1200 ms', () => {
    const atLimit = buildSegments([word('a', 0, 1000), word('b', 2200, 2400)]);
    expect(atLimit).toHaveLength(1);

    const overLimit = buildSegments([word('a', 0, 1000), word('b', 2201, 2400)]);
    expect(overLimit).toHaveLength(2);
  });

  it('splits after a speech_final word', () => {
    const segments = buildSegments([
      word('a', 0, 200, { speechFinal: true }),
      word('b', 250, 500),
    ]);
    expect(segments.map((segment) => segment.text)).toEqual(['a', 'b']);
  });

  it('splits before exceeding 600 characters', () => {
    const long = 'x'.repeat(400);
    const segments = buildSegments([word(long, 0, 100), word(long, 150, 250)]);
    expect(segments).toHaveLength(2);
  });

  it('groupWords leaves the trailing group open', () => {
    const grouped = groupWords([word('a', 0, 200, { speechFinal: true }), word('b', 250, 500)]);
    expect(grouped.closed).toHaveLength(1);
    expect(grouped.open.map((entry) => entry.word)).toEqual(['b']);
  });
});
