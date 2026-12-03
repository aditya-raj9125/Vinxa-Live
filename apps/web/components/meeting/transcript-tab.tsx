'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { formatTimestamp, type SegmentRow, type SpeakerRow } from '@vinxa/shared';
import { Badge, Button, Input, SpeakerChip } from '@vinxa/ui';
import { renameSpeakerAction } from '@/lib/actions/speakers';
import { createClient } from '@/lib/supabase/browser';

interface TranscriptTabProps {
  meetingId: string;
  initialSegments: SegmentRow[];
  initialSpeakers: SpeakerRow[];
  highlightMs: number | null;
  onJumpToMs: (ms: number) => void;
}

export function TranscriptTab({
  meetingId,
  initialSegments,
  initialSpeakers,
  highlightMs,
  onJumpToMs,
}: TranscriptTabProps) {
  const [segments, setSegments] = useState<SegmentRow[]>(initialSegments);
  const [speakers, setSpeakers] = useState<SpeakerRow[]>(initialSpeakers);
  const [query, setQuery] = useState('');
  const [speakerFilter, setSpeakerFilter] = useState<string>('all');
  const [comparePasses, setComparePasses] = useState(false);
  const [editingSegId, setEditingSegId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [mergeSource, setMergeSource] = useState<string>('');
  const [mergeTarget, setMergeTarget] = useState<string>('');
  const rowRefs = useRef<Map<string, HTMLLIElement>>(new Map());

  const speakerById = useMemo(
    () => new Map(speakers.map((s) => [s.id, s])),
    [speakers],
  );

  const hasBothPasses = useMemo(() => {
    const passes = new Set(segments.map((s) => s.pass));
    return passes.has('live') && passes.has('refined');
  }, [segments]);

  const activeSegments = useMemo(() => {
    const preferred = segments.some((s) => s.pass === 'refined')
      ? segments.filter((s) => s.pass === 'refined')
      : segments;
    return preferred
      .filter((s) => (speakerFilter === 'all' ? true : s.speaker_id === speakerFilter))
      .filter((s) =>
        query.trim().length === 0
          ? true
          : s.text.toLowerCase().includes(query.trim().toLowerCase()),
      );
  }, [query, segments, speakerFilter]);

  useEffect(() => {
    if (highlightMs === null) return;
    const match = activeSegments.find(
      (s) => highlightMs >= s.start_ms && highlightMs <= s.end_ms + 2000,
    ) ?? activeSegments.find((s) => s.start_ms >= highlightMs);
    if (match) {
      rowRefs.current.get(match.id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeSegments, highlightMs]);

  async function saveSegmentEdit(seg: SegmentRow) {
    const trimmed = editingText.trim();
    if (!trimmed || trimmed === seg.text) {
      setEditingSegId(null);
      return;
    }
    const prev = segments;
    setSegments((cur) =>
      cur.map((item) => (item.id === seg.id ? { ...item, text: trimmed, edited: true } : item)),
    );
    setEditingSegId(null);
    const supabase = createClient();
    const { error } = await supabase
      .from('transcript_segments')
      .update({ text: trimmed, edited: true })
      .eq('id', seg.id);
    if (error) {
      setSegments(prev);
      toast.error('Could not save segment edit.');
    } else {
      toast.success('Segment updated');
    }
  }

  async function handleMergeSpeakers() {
    if (!mergeSource || !mergeTarget || mergeSource === mergeTarget) return;
    const supabase = createClient();
    const { error } = await supabase
      .from('transcript_segments')
      .update({ speaker_id: mergeTarget })
      .eq('meeting_id', meetingId)
      .eq('speaker_id', mergeSource);
    if (error) {
      toast.error('Could not merge speakers.');
      return;
    }
    setSegments((cur) =>
      cur.map((s) => (s.speaker_id === mergeSource ? { ...s, speaker_id: mergeTarget } : s)),
    );
    setMergeSource('');
    setMergeTarget('');
    toast.success('Speakers merged');
  }

  if (segments.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-line bg-surface px-4 py-10 text-center text-sm text-muted">
        No transcript segments yet.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search transcript…"
          aria-label="Search transcript"
          className="max-w-xs"
        />
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={speakerFilter}
            onChange={(e) => setSpeakerFilter(e.target.value)}
            aria-label="Filter by speaker"
            className="h-9 rounded border border-line bg-surface px-2.5 text-xs text-fg"
          >
            <option value="all">All speakers</option>
            {speakers.map((sp) => (
              <option key={sp.id} value={sp.id}>
                {sp.display_name}
              </option>
            ))}
          </select>
          {hasBothPasses ? (
            <Button
              size="sm"
              variant={comparePasses ? 'primary' : 'secondary'}
              onClick={() => setComparePasses((v) => !v)}
            >
              Compare passes
            </Button>
          ) : null}
        </div>
      </div>

      {speakers.length > 1 ? (
        <div className="flex flex-wrap items-center gap-2 rounded border border-line bg-surface2 px-3 py-2 text-xs">
          <span className="text-muted">Merge speaker:</span>
          <select
            value={mergeSource}
            onChange={(e) => setMergeSource(e.target.value)}
            aria-label="Source speaker to merge"
            className="h-7 rounded border border-line bg-surface px-2 text-fg"
          >
            <option value="">From…</option>
            {speakers.map((sp) => (
              <option key={sp.id} value={sp.id}>
                {sp.display_name}
              </option>
            ))}
          </select>
          <span className="text-muted">into</span>
          <select
            value={mergeTarget}
            onChange={(e) => setMergeTarget(e.target.value)}
            aria-label="Target speaker"
            className="h-7 rounded border border-line bg-surface px-2 text-fg"
          >
            <option value="">Into…</option>
            {speakers.map((sp) => (
              <option key={sp.id} value={sp.id}>
                {sp.display_name}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            variant="secondary"
            disabled={!mergeSource || !mergeTarget || mergeSource === mergeTarget}
            onClick={() => void handleMergeSpeakers()}
          >
            Merge
          </Button>
        </div>
      ) : null}

      {comparePasses ? (
        <div className="grid gap-4 md:grid-cols-2">
          {(['live', 'refined'] as const).map((passName) => (
            <div key={passName} className="rounded-lg border border-line bg-surface p-3">
              <h3 className="mb-2 font-mono text-xs uppercase text-muted">{passName} pass</h3>
              <ol className="space-y-2 text-xs">
                {segments
                  .filter((s) => s.pass === passName)
                  .map((s) => (
                    <li key={s.id} className="border-b border-line pb-2 last:border-b-0">
                      <span className="font-mono text-muted">{formatTimestamp(s.start_ms)} </span>
                      <span>{s.text}</span>
                    </li>
                  ))}
              </ol>
            </div>
          ))}
        </div>
      ) : (
        <ol className="divide-y divide-line rounded-lg border border-line bg-surface px-4">
          {activeSegments.map((seg) => {
            const speaker = seg.speaker_id ? speakerById.get(seg.speaker_id) : undefined;
            const isHighlighted =
              highlightMs !== null && highlightMs >= seg.start_ms && highlightMs <= seg.end_ms + 2000;
            return (
              <li
                key={seg.id}
                ref={(el) => {
                  if (el) rowRefs.current.set(seg.id, el);
                  else rowRefs.current.delete(seg.id);
                }}
                className={`flex gap-3 py-3 transition-colors ${
                  isHighlighted ? 'rounded bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] px-2' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => onJumpToMs(seg.start_ms)}
                  className="w-14 shrink-0 pt-1 text-left font-mono text-xs text-muted hover:text-accent"
                >
                  {formatTimestamp(seg.start_ms)}
                </button>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (!speaker) return;
                        const next = window.prompt('Rename speaker', speaker.display_name);
                        if (!next || next.trim() === speaker.display_name) return;
                        void renameSpeakerAction({
                          id: speaker.id,
                          name: next.trim(),
                          meetingId,
                        }).then((r) => {
                          if (r.ok) {
                            setSpeakers((cur) =>
                              cur.map((sp) =>
                                sp.id === speaker.id ? { ...sp, display_name: next.trim() } : sp,
                              ),
                            );
                            toast.success('Speaker renamed');
                          } else {
                            toast.error(r.message);
                          }
                        });
                      }}
                      title="Click to rename speaker"
                    >
                      <SpeakerChip
                        name={speaker?.display_name ?? 'Speaker'}
                        colorIndex={speaker?.color_index ?? 0}
                      />
                    </button>
                    {seg.edited ? <Badge>edited</Badge> : null}
                  </div>
                  {editingSegId === seg.id ? (
                    <div className="flex gap-2 pt-1">
                      <Input
                        value={editingText}
                        onChange={(e) => setEditingText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void saveSegmentEdit(seg);
                          if (e.key === 'Escape') setEditingSegId(null);
                        }}
                      />
                      <Button size="sm" onClick={() => void saveSegmentEdit(seg)}>
                        Save
                      </Button>
                    </div>
                  ) : (
                    <p
                      onDoubleClick={() => {
                        setEditingSegId(seg.id);
                        setEditingText(seg.text);
                      }}
                      title="Double-click to edit text"
                      className="cursor-text text-sm leading-6 text-fg"
                    >
                      {seg.text}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
