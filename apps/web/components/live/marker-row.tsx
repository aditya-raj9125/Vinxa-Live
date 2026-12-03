import type { TranscriptMarker } from '@vinxa/capture-core';

export function MarkerRow({ marker }: { marker: TranscriptMarker }) {
  if (marker.type === 'pause') {
    return (
      <div className="flex items-center gap-2 px-2 py-1 text-xs text-muted">
        <span className="h-px flex-1 bg-line" aria-hidden="true" />
        <span>— paused {Math.max(1, Math.round(marker.durationMs / 1000))}s —</span>
        <span className="h-px flex-1 bg-line" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 px-2 py-1 text-xs text-warn">
      <span className="h-px flex-1 bg-line" aria-hidden="true" />
      <span>↔ overlapping speech ({Math.round(marker.overlapMs)} ms)</span>
      <span className="h-px flex-1 bg-line" aria-hidden="true" />
    </div>
  );
}
