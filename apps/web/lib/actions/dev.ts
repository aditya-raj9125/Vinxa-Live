'use server';

import { revalidatePath } from 'next/cache';
import {
  CONSENT_VERSION,
  type Platform,
  type SegmentInsert,
  type Source,
  toAppError,
} from '@vinxa/shared';
import { createClient } from '@/lib/supabase/server';
import type { ActionResult } from './types';

interface SeedLine {
  source: Source;
  text: string;
  start: number;
  end: number;
}

interface SeedMeeting {
  title: string;
  platform: Platform;
  lines: SeedLine[];
}

const SEED_MEETINGS: SeedMeeting[] = [
  {
    title: 'Beta launch sync',
    platform: 'google_meet',
    lines: [
      { source: 'tab', text: 'The landing page is about eighty percent done.', start: 0, end: 3_400 },
      { source: 'mic', text: 'Let us decide the launch date: the fifteenth of January.', start: 4_000, end: 7_800 },
      { source: 'tab', text: 'Fifteenth works as long as security review wraps by the tenth.', start: 8_200, end: 12_100 },
      { source: 'mic', text: 'Agreed. Arjun, please finalise the landing page by Friday.', start: 12_800, end: 16_400 },
    ],
  },
  {
    title: 'Design review — transcript surface',
    platform: 'teams',
    lines: [
      { source: 'tab', text: 'The transcript column should stay at Notion width.', start: 0, end: 3_100 },
      { source: 'mic', text: 'Speaker chips use one of twelve muted colours.', start: 3_600, end: 6_900 },
      { source: 'tab', text: 'Pause markers need to feel calm, not alarming.', start: 7_400, end: 10_800 },
    ],
  },
  {
    title: 'Weekly standup',
    platform: 'other',
    lines: [
      { source: 'mic', text: 'Search and export are landing in the last build step.', start: 0, end: 3_000 },
      { source: 'tab', text: 'I will test the deletion receipt before the demo.', start: 3_500, end: 7_000 },
    ],
  },
];

/**
 * Dev-only seed: creates sample meetings through the real RPC + RLS path so
 * the dashboard can be exercised without recording. Guarded by
 * NEXT_PUBLIC_ENABLE_SIMULATOR.
 */
export async function seedDemoMeetingsAction(): Promise<ActionResult> {
  if (process.env.NEXT_PUBLIC_ENABLE_SIMULATOR !== '1') {
    return { ok: false, message: 'Simulator mode is disabled.', retryable: false };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { ok: false, message: 'Sign in before seeding sample data.', retryable: false };
    }

    for (const seed of SEED_MEETINGS) {
      const { data: meeting, error: meetingError } = await supabase.rpc('create_meeting', {
        p_title: seed.title,
        p_surface: 'web_mic',
        p_platform: seed.platform,
        p_language: 'en-IN',
        p_room_mode: false,
        p_source_host: null,
        p_consent_version: CONSENT_VERSION,
        p_consent_method: 'modal',
        p_announce_copied: true,
        p_user_agent: null,
      });

      if (meetingError !== null || !meeting) {
        return { ok: false, message: 'Could not create a sample meeting.', retryable: true };
      }

      const { data: selfSpeaker, error: selfError } = await supabase
        .from('speakers')
        .select('*')
        .eq('meeting_id', meeting.id)
        .eq('is_self', true)
        .single();

      if (selfError !== null || !selfSpeaker) {
        return { ok: false, message: 'Could not find the self speaker.', retryable: true };
      }

      const { data: tabSpeaker, error: tabError } = await supabase.rpc('ensure_speaker', {
        p_meeting_id: meeting.id,
        p_source: 'tab',
        p_diar_index: 0,
      });

      if (tabError !== null || !tabSpeaker) {
        return { ok: false, message: 'Could not create the remote speaker.', retryable: true };
      }

      const segments: SegmentInsert[] = seed.lines.map((line, index) => ({
        meeting_id: meeting.id,
        speaker_id: line.source === 'mic' ? selfSpeaker.id : tabSpeaker.id,
        source: line.source,
        pass: 'live',
        seq: index,
        start_ms: line.start,
        end_ms: line.end,
        text: line.text,
        confidence: 0.95,
        words: [],
      }));

      const { error: segmentError } = await supabase.from('transcript_segments').insert(segments);
      if (segmentError !== null) {
        return { ok: false, message: 'Could not insert sample transcript.', retryable: true };
      }

      const duration = seed.lines.at(-1)?.end ?? 0;
      const { error: updateError } = await supabase
        .from('meetings')
        .update({ status: 'ready', duration_ms: duration })
        .eq('id', meeting.id);

      if (updateError !== null) {
        return { ok: false, message: 'Could not finalise the sample meeting.', retryable: true };
      }
    }

    revalidatePath('/app');
    return { ok: true };
  } catch (error) {
    const appError = toAppError(error, 'DB_ERROR');
    return { ok: false, message: appError.userMessage, retryable: appError.retryable };
  }
}
