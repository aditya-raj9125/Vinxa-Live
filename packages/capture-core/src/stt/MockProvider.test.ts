import { afterEach, describe, expect, it, vi } from 'vitest';
import { MockProvider } from './MockProvider';

const lines = [
  { text: 'hello there', startMs: 0, endMs: 1000, speaker: 0 },
  { text: 'second line', startMs: 1200, endMs: 2000, speaker: 1 },
];

describe('MockProvider', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('emits a partial then a final per scripted line', async () => {
    vi.useFakeTimers();
    const provider = new MockProvider(lines);
    const partials: string[] = [];
    const finals: string[] = [];

    provider.on('partial', (payload) => partials.push(payload.text));
    provider.on('final', (payload) => finals.push(payload.text));

    await provider.start();
    await vi.advanceTimersByTimeAsync(1000);
    expect(partials).toEqual(['hello there']);

    await vi.advanceTimersByTimeAsync(150);
    expect(finals).toEqual(['hello there']);

    await vi.advanceTimersByTimeAsync(2000);
    expect(finals).toEqual(['hello there', 'second line']);
    await provider.stop();
  });

  it('respects speed and pause', async () => {
    vi.useFakeTimers();
    const provider = new MockProvider(lines, 2);
    const finals: string[] = [];
    provider.on('final', (payload) => finals.push(payload.text));

    await provider.start();
    provider.pause();
    await vi.advanceTimersByTimeAsync(500);
    expect(finals).toHaveLength(0);

    provider.resume();
    await vi.advanceTimersByTimeAsync(1000);
    // The first line finished while paused, so only the later line is emitted.
    expect(finals).toEqual(['second line']);
    await provider.stop();
  });

  it('stops emitting after stop', async () => {
    vi.useFakeTimers();
    const provider = new MockProvider(lines);
    const finals: string[] = [];
    provider.on('final', (payload) => finals.push(payload.text));

    await provider.start();
    await provider.stop();
    await vi.advanceTimersByTimeAsync(5000);
    expect(finals).toHaveLength(0);
  });
});
