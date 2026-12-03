import { describe, expect, it } from 'vitest';
import { clamp, formatDuration, formatTimestamp } from './time';

describe('clamp', () => {
  it('keeps values inside the range', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-3, 0, 10)).toBe(0);
    expect(clamp(99, 0, 10)).toBe(10);
    expect(clamp(Number.NaN, 2, 10)).toBe(2);
  });
});

describe('formatTimestamp', () => {
  it('formats minutes and seconds', () => {
    expect(formatTimestamp(0)).toBe('0:00');
    expect(formatTimestamp(999)).toBe('0:00');
    expect(formatTimestamp(61_000)).toBe('1:01');
    expect(formatTimestamp(-500)).toBe('0:00');
  });

  it('adds hours past 60 minutes', () => {
    expect(formatTimestamp(3_661_000)).toBe('1:01:01');
  });
});

describe('formatDuration', () => {
  it('formats seconds, minutes and hours', () => {
    expect(formatDuration(12_000)).toBe('12s');
    expect(formatDuration(125_000)).toBe('2m 05s');
    expect(formatDuration(3_725_000)).toBe('1h 02m');
    expect(formatDuration(-1)).toBe('0s');
  });
});
