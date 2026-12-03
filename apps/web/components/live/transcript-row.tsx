'use client';

import { useState } from 'react';
import { formatTimestamp, type SegmentRow, type SpeakerRow } from '@vinxa/shared';
import { Input, SpeakerChip } from '@vinxa/ui';

export interface TranscriptRowProps {
  segment: SegmentRow;
  speaker: SpeakerRow | undefined;
  onRenameSpeaker: (speakerId: string, name: string) => void;
}

export function TranscriptRow({ segment, speaker, onRenameSpeaker }: TranscriptRowProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(speaker?.display_name ?? '');
  const lowConfidence = (segment.confidence ?? 1) < 0.5;

  function beginRename(): void {
    if (!speaker) return;
    setDraft(speaker.display_name);
    setEditing(true);
  }

  function commit(): void {
    const name = draft.trim();
    setEditing(false);
    if (!speaker || name.length === 0 || name === speaker.display_name) return;
    onRenameSpeaker(speaker.id, name);
  }

  return (
    <div className="flex gap-3 px-2 py-2">
      <span className="w-14 shrink-0 pt-1 font-mono text-xs text-muted">
        {formatTimestamp(segment.start_ms)}
      </span>
      <div className="min-w-0">
        {editing ? (
          <Input
            autoFocus
            value={draft}
            maxLength={80}
            aria-label="Speaker name"
            className="h-7 w-44"
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur();
              if (event.key === 'Escape') setEditing(false);
            }}
          />
        ) : (
          <button
            type="button"
            onClick={beginRename}
            disabled={!speaker}
            title="Rename speaker"
            className="rounded-pill focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-default"
          >
            <SpeakerChip
              name={speaker?.display_name ?? 'Unknown speaker'}
              colorIndex={speaker?.color_index ?? 0}
            />
          </button>
        )}
        <p
          className={`mt-1 text-sm leading-6 text-fg ${
            lowConfidence
              ? 'underline decoration-warn decoration-dotted underline-offset-4'
              : ''
          }`}
          title={
            lowConfidence
              ? `Low confidence (${Math.round((segment.confidence ?? 0) * 100)}%)`
              : undefined
          }
        >
          {segment.text}
        </p>
      </div>
    </div>
  );
}
