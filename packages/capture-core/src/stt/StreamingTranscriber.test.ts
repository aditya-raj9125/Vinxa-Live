import { describe, expect, it, vi } from 'vitest';
import type { AppError } from '@vinxa/shared';
import { LatencyTracker } from './latency';
import { MockProvider } from './MockProvider';
import { SegmentAssembler, type AssembledSegment } from '../assembler/SegmentAssembler';
import { StreamingTranscriber } from './StreamingTranscriber';

describe('StreamingTranscriber (mock integration)', () => {
  it('drives the assembler from partials/finals and finalizes on stop', async () => {
    vi.useFakeTimers();

    const provider = new MockProvider(
      [
        { text: 'hello there', startMs: 0, endMs: 1000, speaker: 0 },
        { text: 'a second line', startMs: 1200, endMs: 2000, speaker: 0 },
      ],
      1,
    );
    const segments: AssembledSegment[] = [];
    const assembler = new SegmentAssembler({
      source: 'mic',
      roomMode: false,
      ensureSpeaker: (source, diarIndex) =>
        Promise.resolve({ id: `${source}-${diarIndex}`, source, diarIndex }),
      onSegment: (segment) => {
        segments.push(segment);
      },
    });
    const latency = new LatencyTracker();

    const transcriber = new StreamingTranscriber({ provider, assembler, latency });
    await transcriber.start();

    await vi.advanceTimersByTimeAsync(2500);
    expect(segments.map((segment) => segment.text)).toEqual(['hello there', 'a second line']);

    await transcriber.stop();
    expect(segments.map((segment) => segment.seq)).toEqual([0, 1]);

    vi.useRealTimers();
  });

  it('surfaces assembler errors through onError', async () => {
    vi.useFakeTimers();

    const provider = new MockProvider([{ text: 'boom', startMs: 0, endMs: 500 }], 1);
    const errors: AppError[] = [];
    const assembler = new SegmentAssembler({
      source: 'mic',
      roomMode: false,
      ensureSpeaker: () => Promise.reject(new Error('speaker lookup failed')),
      onSegment: () => undefined,
    });
    const transcriber = new StreamingTranscriber({
      provider,
      assembler,
      latency: new LatencyTracker(),
      onError: (error) => errors.push(error),
    });

    await transcriber.start();
    await vi.advanceTimersByTimeAsync(800);
    await Promise.resolve();

    expect(errors[0]?.code).toBe('INTERNAL');

    vi.useRealTimers();
  });
});
