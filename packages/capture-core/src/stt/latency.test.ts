import { describe, expect, it } from 'vitest';
import { LatencyTracker } from './latency';

describe('LatencyTracker', () => {
  it('maps sample indices to capture wall time', () => {
    const tracker = new LatencyTracker();
    tracker.recordCapture(0, 1000);
    tracker.recordCapture(160, 2000);
    expect(tracker.captureTime(160)).toBe(2000);
    expect(tracker.captureTime(80)).toBe(1000);
    expect(tracker.captureTime(-1)).toBeNull();
  });

  it('records final latencies using the nearest earlier capture', () => {
    const tracker = new LatencyTracker();
    tracker.recordCapture(160, 2000);
    expect(tracker.recordFinal(160, 2300)).toBe(300);
    expect(tracker.recordFinal(320, 5000)).toBe(3000);
    expect(tracker.recordFinal(-1, 5000)).toBeNull();
    expect(tracker.sampleCount()).toBe(2);
  });

  it('computes p50 and p95 with nearest rank', () => {
    const tracker = new LatencyTracker();
    const values = [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000];
    values.forEach((value, index) => {
      tracker.recordCapture(index * 160, 10_000 + index);
      tracker.recordFinal((index + 1) * 160, 10_000 + index + value);
    });
    expect(tracker.p50()).toBe(500);
    expect(tracker.p95()).toBe(1000);
  });

  it('returns null percentiles with no samples', () => {
    const tracker = new LatencyTracker();
    expect(tracker.p50()).toBeNull();
    expect(tracker.p95()).toBeNull();
  });

  it('prunes samples older than the window', () => {
    const tracker = new LatencyTracker(1000);
    tracker.recordCapture(0, 1000);
    tracker.recordCapture(160, 3000);
    expect(tracker.captureTime(0)).toBeNull();
  });
});
