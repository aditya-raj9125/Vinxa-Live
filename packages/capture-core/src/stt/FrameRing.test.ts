import { describe, expect, it } from 'vitest';
import { FrameRing, type SttFrame } from './FrameRing';

function frame(index: number): SttFrame {
  return { sampleIndex: index * 1600, endMs: (index + 1) * 100, pcm: new Int16Array(1600) };
}

describe('FrameRing', () => {
  it('evicts the oldest frames at capacity', () => {
    const ring = new FrameRing(3);
    ring.push(frame(0));
    ring.push(frame(1));
    ring.push(frame(2));
    ring.push(frame(3));
    expect(ring.size()).toBe(3);
    expect(ring.unacked().map((entry) => entry.endMs)).toEqual([200, 300, 400]);
  });

  it('acks frames up to the acknowledged end time', () => {
    const ring = new FrameRing(5);
    ring.push(frame(0));
    ring.push(frame(1));
    ring.push(frame(2));
    ring.ack(200);
    expect(ring.unacked().map((entry) => entry.endMs)).toEqual([300]);
  });

  it('keeps everything when acking before the first frame', () => {
    const ring = new FrameRing(5);
    ring.push(frame(0));
    ring.ack(0);
    expect(ring.size()).toBe(1);
  });

  it('clears', () => {
    const ring = new FrameRing(2);
    ring.push(frame(0));
    ring.clear();
    expect(ring.size()).toBe(0);
  });
});
