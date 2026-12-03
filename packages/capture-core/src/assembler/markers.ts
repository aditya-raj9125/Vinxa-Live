export interface OrderedSegment {
  startMs: number;
  endMs: number;
  speakerId: string | null;
}

export type TranscriptMarker =
  | {
      type: 'pause';
      atMs: number;
      durationMs: number;
      afterSegmentIndex: number;
    }
  | {
      type: 'overlap';
      atMs: number;
      overlapMs: number;
      speakerA: string;
      speakerB: string;
      afterSegmentIndex: number;
    };

export interface MarkerOptions {
  pauseMs?: number;
  overlapMs?: number;
}

const DEFAULT_PAUSE_MS = 2000;
const DEFAULT_OVERLAP_MS = 300;

/** Derive pause and overlap markers from an unordered list of segments. */
export function deriveMarkers(
  segments: readonly OrderedSegment[],
  options: MarkerOptions = {},
): TranscriptMarker[] {
  const pauseMs = options.pauseMs ?? DEFAULT_PAUSE_MS;
  const overlapMs = options.overlapMs ?? DEFAULT_OVERLAP_MS;
  const ordered = [...segments].sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs);
  const markers: TranscriptMarker[] = [];

  for (let index = 1; index < ordered.length; index += 1) {
    const previous = ordered[index - 1];
    const current = ordered[index];
    if (previous === undefined || current === undefined) continue;

    const gap = current.startMs - previous.endMs;
    if (gap >= pauseMs) {
      markers.push({
        type: 'pause',
        atMs: current.startMs,
        durationMs: gap,
        afterSegmentIndex: index - 1,
      });
    }
  }

  for (let index = 0; index < ordered.length; index += 1) {
    const current = ordered[index];
    if (current === undefined) continue;

    for (let previousIndex = 0; previousIndex < index; previousIndex += 1) {
      const previous = ordered[previousIndex];
      if (previous === undefined) continue;

      const overlap = Math.min(current.endMs, previous.endMs) - current.startMs;
      const differentSpeakers =
        current.speakerId !== null &&
        previous.speakerId !== null &&
        current.speakerId !== previous.speakerId;

      if (differentSpeakers && overlap > overlapMs) {
        markers.push({
          type: 'overlap',
          atMs: current.startMs,
          overlapMs: overlap,
          speakerA: previous.speakerId ?? 'unknown',
          speakerB: current.speakerId ?? 'unknown',
          afterSegmentIndex: index - 1,
        });
      }
    }
  }

  return markers;
}
