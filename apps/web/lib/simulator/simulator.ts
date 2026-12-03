'use client';

import {
  IndexedDbOutboxStorage,
  LatencyTracker,
  MockProvider,
  Outbox,
  SegmentAssembler,
  StreamingTranscriber,
  type AssembledSegment,
} from '@vinxa/capture-core';
import {
  CONSENT_VERSION,
  type SegmentInput,
  type Source,
  toAppError,
} from '@vinxa/shared';
import { createClient } from '@/lib/supabase/browser';
import { useRecorderStore } from '@/lib/stores/useRecorderStore';
import { DEMO_DURATION_MS, DEMO_LINES } from './demoScript';

interface RunningSimulator {
  stop: () => Promise<void>;
}

let running: RunningSimulator | null = null;

function toSegmentInput(meetingId: string, segment: AssembledSegment): SegmentInput {
  return {
    meeting_id: meetingId,
    speaker_id: segment.speakerId,
    source: segment.source,
    pass: 'live',
    seq: segment.seq,
    start_ms: segment.startMs,
    end_ms: segment.endMs,
    text: segment.text,
    confidence: segment.confidence,
    words: segment.words.map((word) => ({
      w: word.word,
      s: word.startMs,
      e: word.endMs,
      c: word.confidence,
    })),
  };
}

/**
 * Play the demo conversation through the REAL assembler/outbox/DB path using
 * MockProvider. No audio devices or Deepgram key required.
 */
export async function startSimulator(speed = 2): Promise<{ ok: boolean; message: string }> {
  if (running !== null) return { ok: false, message: 'The simulator is already running.' };

  const store = useRecorderStore.getState();
  const supabase = createClient();

  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { ok: false, message: 'Sign in before running the simulator.' };

    const meetingResult = await supabase.rpc('create_meeting', {
      p_title: 'Demo meeting (simulator)',
      p_surface: 'web_mic',
      p_platform: 'other',
      p_language: 'en-IN',
      p_room_mode: false,
      p_source_host: null,
      p_consent_version: CONSENT_VERSION,
      p_consent_method: 'modal',
      p_announce_copied: true,
      p_user_agent: 'simulator',
    });
    if (meetingResult.error !== null || !meetingResult.data) {
      return { ok: false, message: 'Could not create the simulator meeting.' };
    }
    const meetingId = meetingResult.data.id;

    const outbox = new Outbox(new IndexedDbOutboxStorage(), {
      persist: async (segments) => {
        const { error } = await supabase.from('transcript_segments').upsert(segments, {
          onConflict: 'meeting_id,source,pass,seq',
          ignoreDuplicates: true,
        });
        if (error !== null) throw toAppError(error, 'DB_ERROR');
      },
    });

    const sources: Source[] = ['mic', 'tab'];
    const transcribers: StreamingTranscriber[] = [];
    let stopped = false;

    for (const source of sources) {
      const assembler = new SegmentAssembler({
        source,
        roomMode: false,
        ensureSpeaker: async (speakerSource, diarIndex) => {
          const { data, error } = await supabase.rpc('ensure_speaker', {
            p_meeting_id: meetingId,
            p_source: speakerSource,
            p_diar_index: diarIndex,
          });
          if (error !== null || !data) throw new Error('speaker lookup failed');
          return { id: data.id, source: speakerSource, diarIndex };
        },
        onSegment: (segment) => {
          void outbox.enqueue(toSegmentInput(meetingId, segment));
        },
        onPartial: (line) => store.setPartial(source, line?.text ?? ''),
      });

      const provider = new MockProvider(
        DEMO_LINES.filter((line) => line.source === source).map((line) => ({
          text: line.text,
          startMs: line.startMs,
          endMs: line.endMs,
          speaker: line.speaker,
        })),
        speed,
      );

      const transcriber = new StreamingTranscriber({
        provider,
        assembler,
        latency: new LatencyTracker(),
        onStatus: () => undefined,
        onError: (error) => store.setError(error.userMessage),
      });
      transcribers.push(transcriber);
      await transcriber.start();
    }

    store.setMeetingId(meetingId);
    store.setPhase('recording');

    const flushTimer = setInterval(() => {
      void outbox.flush();
    }, 1500);

    const stop = async (): Promise<void> => {
      if (stopped) return;
      stopped = true;
      clearInterval(flushTimer);
      for (const transcriber of transcribers) await transcriber.stop();
      await outbox.drain();
      await supabase
        .from('meetings')
        .update({ status: 'ready', duration_ms: DEMO_DURATION_MS })
        .eq('id', meetingId);
      await supabase.from('meeting_events').insert({
        meeting_id: meetingId,
        type: 'stopped',
        at_ms: DEMO_DURATION_MS,
      });
      store.setPhase('stopped');
      running = null;
    };

    const timer = setTimeout(() => {
      void stop();
    }, Math.round(DEMO_DURATION_MS / speed) + 1500);

    running = {
      stop: async () => {
        clearTimeout(timer);
        await stop();
      },
    };

    return { ok: true, message: 'Simulator started — open /app to watch it live.' };
  } catch (error) {
    return { ok: false, message: toAppError(error).userMessage };
  }
}

export async function stopSimulator(): Promise<void> {
  await running?.stop();
  running = null;
}
