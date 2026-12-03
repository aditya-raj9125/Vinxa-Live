import { formatTimestamp, type SegmentRow, type SpeakerRow } from '@vinxa/shared';
import { SpeakerChip } from '@vinxa/ui';

export function TranscriptView({
  segments,
  speakers,
}: {
  segments: SegmentRow[];
  speakers: SpeakerRow[];
}) {
  const speakerById = new Map(speakers.map((speaker) => [speaker.id, speaker]));

  if (segments.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-line bg-surface px-4 py-10 text-center text-sm text-muted">
        No transcript segments yet.
      </p>
    );
  }

  return (
    <ol className="divide-y divide-line">
      {segments.map((segment) => {
        const speaker =
          segment.speaker_id === null ? undefined : speakerById.get(segment.speaker_id);
        return (
          <li key={segment.id} className="flex gap-3 py-3">
            <span className="w-14 shrink-0 pt-1 font-mono text-xs text-muted">
              {formatTimestamp(segment.start_ms)}
            </span>
            <div className="min-w-0">
              <SpeakerChip
                name={speaker?.display_name ?? 'Unknown speaker'}
                colorIndex={speaker?.color_index ?? 0}
              />
              <p
                className={`mt-1 text-sm leading-6 text-fg ${
                  (segment.confidence ?? 1) < 0.5
                    ? 'underline decoration-warn decoration-dotted underline-offset-4'
                    : ''
                }`}
              >
                {segment.text}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
