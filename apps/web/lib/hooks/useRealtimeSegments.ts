'use client';

import { useEffect, useState } from 'react';
import { z } from 'zod';
import type { SegmentRow } from '@vinxa/shared';
import { createClient } from '@/lib/supabase/browser';

const RealtimeSegmentSchema = z.object({
  id: z.string(),
  meeting_id: z.string(),
  speaker_id: z.string().nullable(),
  source: z.enum(['mic', 'tab']),
  pass: z.enum(['live', 'refined']),
  seq: z.number(),
  start_ms: z.number(),
  end_ms: z.number(),
  text: z.string(),
  confidence: z.number().nullable(),
  words: z.unknown(),
  edited: z.boolean(),
  created_at: z.string(),
});

function toSegmentRow(value: z.infer<typeof RealtimeSegmentSchema>): SegmentRow {
  return {
    id: value.id,
    meeting_id: value.meeting_id,
    speaker_id: value.speaker_id,
    source: value.source,
    pass: value.pass,
    seq: value.seq,
    start_ms: value.start_ms,
    end_ms: value.end_ms,
    text: value.text,
    confidence: value.confidence,
    words: value.words as SegmentRow['words'],
    edited: value.edited,
    created_at: value.created_at,
    tsv: null,
  };
}

/**
 * Segments for a meeting, seeded from the server and appended from Realtime
 * INSERT events. Only finalized segments are broadcast (ADR-7).
 */
export function useRealtimeSegments(
  meetingId: string,
  initial: SegmentRow[],
): SegmentRow[] {
  const [segments, setSegments] = useState<SegmentRow[]>(initial);

  useEffect(() => {
    setSegments(initial);
  }, [initial]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`segments:${meetingId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'transcript_segments',
          filter: `meeting_id=eq.${meetingId}`,
        },
        (payload) => {
          const parsed = RealtimeSegmentSchema.safeParse(payload.new);
          if (!parsed.success) return;
          const row = toSegmentRow(parsed.data);
          setSegments((current) => {
            if (current.some((segment) => segment.id === row.id)) return current;
            return [...current, row].sort((a, b) => a.start_ms - b.start_ms);
          });
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [meetingId]);

  return segments;
}
