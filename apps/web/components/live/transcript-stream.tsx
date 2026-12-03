'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { deriveMarkers, type TranscriptMarker } from '@vinxa/capture-core';
import type { SegmentRow, Source, SpeakerRow } from '@vinxa/shared';
import { Button } from '@vinxa/ui';
import { TranscriptRow } from './transcript-row';
import { MarkerRow } from './marker-row';

type Row =
  | { kind: 'segment'; segment: SegmentRow }
  | { kind: 'marker'; marker: TranscriptMarker; key: string }
  | { kind: 'partial'; source: Source; text: string };

export interface TranscriptStreamProps {
  segments: SegmentRow[];
  speakers: SpeakerRow[];
  partials: Record<Source, string>;
  onRenameSpeaker: (speakerId: string, name: string) => void;
}

export function TranscriptStream({
  segments,
  speakers,
  partials,
  onRenameSpeaker,
}: TranscriptStreamProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [atBottom, setAtBottom] = useState(true);
  const [announcements, setAnnouncements] = useState(true);

  const speakerById = useMemo(() => new Map(speakers.map((speaker) => [speaker.id, speaker])), [
    speakers,
  ]);

  const rows = useMemo<Row[]>(() => {
    const markers = deriveMarkers(
      segments.map((segment) => ({
        startMs: segment.start_ms,
        endMs: segment.end_ms,
        speakerId: segment.speaker_id,
      })),
    );

    const byAfter = new Map<number, TranscriptMarker[]>();
    for (const marker of markers) {
      const list = byAfter.get(marker.afterSegmentIndex) ?? [];
      list.push(marker);
      byAfter.set(marker.afterSegmentIndex, list);
    }

    const built: Row[] = [];
    segments.forEach((segment, index) => {
      built.push({ kind: 'segment', segment });
      for (const [markerIndex, marker] of (byAfter.get(index) ?? []).entries()) {
        built.push({ kind: 'marker', marker, key: `${index}-${markerIndex}` });
      }
    });

    for (const source of ['mic', 'tab'] as const) {
      const text = partials[source].trim();
      if (text.length > 0) built.push({ kind: 'partial', source, text });
    }

    return built;
  }, [segments, partials]);

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 64,
    overscan: 8,
  });
  const useVirtual = rows.length > 300;

  useEffect(() => {
    if (!atBottom) return;
    const element = scrollRef.current;
    if (element !== null) element.scrollTop = element.scrollHeight;
  }, [rows.length, atBottom]);

  function handleScroll(): void {
    const element = scrollRef.current;
    if (element === null) return;
    setAtBottom(element.scrollHeight - element.scrollTop - element.clientHeight < 48);
  }

  function jumpToLive(): void {
    const element = scrollRef.current;
    if (element !== null) element.scrollTop = element.scrollHeight;
    setAtBottom(true);
  }

  function renderRow(row: Row): ReactNode {
    if (row.kind === 'marker') return <MarkerRow marker={row.marker} />;
    if (row.kind === 'partial') {
      return (
        <p className="px-2 py-2 text-sm italic text-muted">
          {row.text}
          <span className="animate-pulse">▍</span>
        </p>
      );
    }
    return (
      <TranscriptRow
        segment={row.segment}
        speaker={row.segment.speaker_id === null ? undefined : speakerById.get(row.segment.speaker_id)}
        onRenameSpeaker={onRenameSpeaker}
      />
    );
  }

  return (
    <div className="relative rounded-lg border border-line bg-surface">
      <div className="flex items-center justify-between border-b border-line px-3 py-2">
        <span className="text-xs text-muted">
          Speaker labels are refined when the meeting ends.
        </span>
        <Button size="sm" variant="ghost" onClick={() => setAnnouncements((value) => !value)}>
          {announcements ? 'Pause announcements' : 'Resume announcements'}
        </Button>
      </div>

      <div
        ref={scrollRef}
        onScroll={handleScroll}
        aria-live={announcements ? 'polite' : 'off'}
        aria-label="Live transcript"
        className="max-h-[62vh] overflow-y-auto p-2"
      >
        {rows.length === 0 ? (
          <p className="px-3 py-10 text-center text-sm text-muted">
            Listening… words will appear here.
          </p>
        ) : useVirtual ? (
          <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
            {virtualizer.getVirtualItems().map((item) => {
              const row = rows[item.index];
              if (row === undefined) return null;
              return (
                <div
                  key={item.key}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    transform: `translateY(${item.start}px)`,
                  }}
                >
                  {renderRow(row)}
                </div>
              );
            })}
          </div>
        ) : (
          <div>
            {rows.map((row, index) => (
              <div key={row.kind === 'marker' ? row.key : `${row.kind}-${index}`}>
                {renderRow(row)}
              </div>
            ))}
          </div>
        )}
      </div>

      {!atBottom ? (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2">
          <Button size="sm" onClick={jumpToLive}>
            Jump to live
          </Button>
        </div>
      ) : null}
    </div>
  );
}
