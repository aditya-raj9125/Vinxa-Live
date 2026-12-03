import { describe, expect, it } from 'vitest';
import { backoffDelayMs } from './backoff';

describe('backoffDelayMs', () => {
  it('follows 250 * 2^n with zero jitter', () => {
    expect(backoffDelayMs(0, () => 0)).toBe(250);
    expect(backoffDelayMs(1, () => 0)).toBe(500);
    expect(backoffDelayMs(2, () => 0)).toBe(1000);
    expect(backoffDelayMs(3, () => 0)).toBe(2000);
  });

  it('caps the base at 8000 ms', () => {
    expect(backoffDelayMs(10, () => 0)).toBe(8000);
  });

  it('adds jitter in [0, 250]', () => {
    expect(backoffDelayMs(0, () => 1)).toBe(500);
    expect(backoffDelayMs(0, () => 0.5)).toBe(375);
  });

  it('treats negative attempts as zero', () => {
    expect(backoffDelayMs(-3, () => 0)).toBe(250);
  });
});
