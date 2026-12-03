import { describe, expect, it } from 'vitest';
import { deriveMarkers } from './markers';

describe('deriveMarkers', () => {
  it('creates a pause marker at 2000 ms or more', () => {
    const markers = deriveMarkers([
      { startMs: 0, endMs: 1000, speakerId: 'a' },
      { startMs: 3000, endMs: 4000, speakerId: 'a' },
    ]);
    expect(markers).toContainEqual({
      type: 'pause',
      atMs: 3000,
      durationMs: 2000,
      afterSegmentIndex: 0,
    });
  });

  it('does not create a pause below 2000 ms', () => {
    const markers = deriveMarkers([
      { startMs: 0, endMs: 1000, speakerId: 'a' },
      { startMs: 2999, endMs: 4000, speakerId: 'a' },
    ]);
    expect(markers).toHaveLength(0);
  });

  it('creates an overlap marker above 300 ms for different speakers', () => {
    const markers = deriveMarkers([
      { startMs: 0, endMs: 2000, speakerId: 'a' },
      { startMs: 1600, endMs: 3000, speakerId: 'b' },
    ]);
    expect(markers).toContainEqual(
      expect.objectContaining({ type: 'overlap', overlapMs: 400, speakerA: 'a', speakerB: 'b' }),
    );
  });

  it('ignores overlaps from the same speaker', () => {
    const markers = deriveMarkers([
      { startMs: 0, endMs: 2000, speakerId: 'a' },
      { startMs: 1600, endMs: 3000, speakerId: 'a' },
    ]);
    expect(markers.filter((marker) => marker.type === 'overlap')).toHaveLength(0);
  });

  it('ignores overlaps at or below 300 ms', () => {
    const markers = deriveMarkers([
      { startMs: 0, endMs: 2000, speakerId: 'a' },
      { startMs: 1700, endMs: 3000, speakerId: 'b' },
    ]);
    expect(markers.filter((marker) => marker.type === 'overlap')).toHaveLength(0);
  });
});
