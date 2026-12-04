'use client';

import {
  AudioGraph,
  DEFAULT_LISTEN_CONFIG,
  DeepgramProvider,
  IndexedDbOutboxStorage,
  LatencyTracker,
  Outbox,
  RecorderSession,
  SegmentAssembler,
  StreamingTranscriber,
  getMicStream,
  getTabStream,
  uploadAudioPart,
  type AssembledSegment,
  type SttStatus as ProviderSttStatus,
} from '@vinxa/capture-core';
import {
  AppError,
  CONSENT_VERSION,
  type Language,
  type RecorderState,
  type SegmentInput,
  type Source,
  toAppError,
} from '@vinxa/shared';
import { createClient } from '@/lib/supabase/browser';
import { fetchSttToken } from '@/lib/stt/clientToken';
import { useRecorderStore } from '@/lib/stores/useRecorderStore';

export const WORKLET_URL = '/worklets/pcm16-framer.js';

export interface StartRecordingOptions {
  mode: 'mic' | 'tab_mic';
  roomMode: boolean;
  language: Language;
  keyterms: string[];
  deviceId?: string;
  announceCopied: boolean;
}

export interface StartRecordingResult {
  ok: boolean;
  meetingId?: string;
  message?: string;
}

interface ActiveRecording {
  meetingId: string;
  session: RecorderSession;
  graph: AudioGraph;
  transcribers: Partial<Record<Source, StreamingTranscriber>>;
  outbox: Outbox;
  flushTimer: ReturnType<typeof setInterval>;
}

let activeRecording: ActiveRecording | null = null;

export function getActiveMeetingId(): string | null {
  return activeRecording?.meetingId ?? null;
}

export function isRecordingActive(meetingId: string): boolean {
  return activeRecording?.meetingId === meetingId;
}

function toRecorderStt(status: ProviderSttStatus): RecorderState['stt']['mic'] {
  switch (status) {
    case 'live':
      return { state: 'open', retries: 0 };
    case 'connecting':
      return { state: 'connecting', retries: 0 };
    case 'reconnecting':
      return { state: 'reconnecting', retries: 0 };
    case 'closed':
      return { state: 'closed', retries: 0 };
    case 'failed':
      return { state: 'error', retries: 0 };
    default:
      return { state: 'idle', retries: 0 };
  }
}

function toSegmentInput(meetingId: string, segment: AssembledSegment): SegmentInput {
  const startMs = Math.max(0, Math.round(segment.startMs));
  const endMs = Math.max(startMs, Math.round(segment.endMs));
  return {
    meeting_id: meetingId,
    speaker_id: segment.speakerId,
    source: segment.source,
    pass: 'live',
    seq: Math.max(0, Math.round(segment.seq)),
    start_ms: startMs,
    end_ms: endMs,
    text: segment.text,
    confidence: segment.confidence,
    words: segment.words.map((word) => {
      const s = Math.max(0, Math.round(word.startMs));
      const e = Math.max(s, Math.round(word.endMs));
      return {
        w: word.word,
        s,
        e,
        c: word.confidence,
      };
    }),
  };
}

export async function startRecording(
  options: StartRecordingOptions,
): Promise<StartRecordingResult> {
  if (activeRecording !== null) {
    return { ok: false, message: 'A recording is already active in this tab.' };
  }

  const store = useRecorderStore.getState();
  const supabase = createClient();
  let graph: AudioGraph | null = null;
  const streams: Partial<Record<Source, MediaStream>> = {};
  const transcribers: Partial<Record<Source, StreamingTranscriber>> = {};

  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { ok: false, message: 'Sign in before recording.' };

    const meetingResult = await supabase.rpc('create_meeting', {
      p_title: '',
      p_surface: options.mode === 'mic' ? 'web_mic' : 'web_tab',
      p_platform: 'other',
      p_language: options.language,
      p_room_mode: options.roomMode,
      p_source_host: null,
      p_consent_version: CONSENT_VERSION,
      p_consent_method: 'modal',
      p_announce_copied: options.announceCopied,
      p_user_agent: navigator.userAgent.slice(0, 300),
    });
    if (meetingResult.error !== null || !meetingResult.data) {
      return {
        ok: false,
        message: 'Could not create the meeting. Check your connection and try again.',
      };
    }
    const meetingId = meetingResult.data.id;

    const outbox = new Outbox(
      new IndexedDbOutboxStorage(),
      {
        persist: async (segments) => {
          const { error } = await supabase
            .from('transcript_segments')
            .upsert(segments, {
              onConflict: 'meeting_id,source,pass,seq',
              ignoreDuplicates: true,
            });
          if (error !== null) throw toAppError(error, 'DB_ERROR');
        },
      },
      {},
    );

    let session: RecorderSession | null = null;

    const sources: Source[] = options.mode === 'mic' ? ['mic'] : ['mic', 'tab'];
    if (sources.includes('mic')) streams.mic = await getMicStream(
      options.deviceId === undefined ? {} : { deviceId: options.deviceId },
    );
    if (sources.includes('tab')) streams.tab = (await getTabStream()).stream;

    graph = new AudioGraph({
      workletUrl: WORKLET_URL,
      onFrame: (source, pcm, sampleIndex) => {
        transcribers[source]?.sendFrame(pcm, sampleIndex);
      },
      onLevel: (source, level) => store.setLevel(source, level),
      onPart: (source, part, blob, startMs, durationMs) => {
        void uploadAudioPart({
          client: supabase,
          ownerId: user.id,
          meetingId,
          source,
          part,
          startMs,
          durationMs,
          blob,
        }).then((result) => {
          if (!result.ok) store.setError(result.error.userMessage);
        });
      },
      onSilence: (source, silent) => {
        store.setError(
          silent
            ? `No audio detected from ${source === 'tab' ? 'the shared tab' : 'the microphone'}. Is it muted?`
            : null,
        );
      },
      onError: (error) => store.setError(error.userMessage),
    });

    for (const source of sources) {
      const assembler = new SegmentAssembler({
        source,
        roomMode: options.roomMode,
        ensureSpeaker: async (speakerSource, diarIndex) => {
          const { data, error } = await supabase.rpc('ensure_speaker', {
            p_meeting_id: meetingId,
            p_source: speakerSource,
            p_diar_index: diarIndex,
          });
          if (error !== null || !data) {
            throw new AppError('DB_ERROR', 'Could not resolve a speaker');
          }
          return { id: data.id, source: speakerSource, diarIndex };
        },
        onSegment: (segment) => {
          void outbox
            .enqueue(toSegmentInput(meetingId, segment))
            .then(() => session?.refreshUnsynced())
            .catch((error: unknown) => store.setError(toAppError(error).userMessage));
        },
        onPartial: (line) => store.setPartial(source, line?.text ?? ''),
      });

      const provider = new DeepgramProvider({
        getToken: async () => (await fetchSttToken()).token,
        config: {
          ...DEFAULT_LISTEN_CONFIG,
          language: options.language,
          diarize: source === 'tab' || options.roomMode,
          keyterms: options.keyterms,
        },
      });

      const transcriber = new StreamingTranscriber({
        provider,
        assembler,
        latency: new LatencyTracker(),
        onStatus: (status) => store.setStt(source, toRecorderStt(status)),
        onMetric: (metrics) => store.setMetrics(metrics),
        onError: (error) => store.setError(error.userMessage),
      });
      transcribers[source] = transcriber;
    }

    const createdSession = new RecorderSession({
      meetingId,
      startBackend: async () => {
        for (const transcriber of Object.values(transcribers)) {
          if (transcriber) await transcriber.start();
        }
        for (const source of sources) {
          const stream = streams[source];
          if (stream && graph) await graph.attach(source, stream);
        }
        return {
          pause: () => {
            graph?.pause();
            for (const transcriber of Object.values(transcribers)) transcriber?.pause();
          },
          resume: () => {
            graph?.resume();
            for (const transcriber of Object.values(transcribers)) transcriber?.resume();
          },
          stop: async () => {
            for (const transcriber of Object.values(transcribers)) {
              if (transcriber) await transcriber.stop();
            }
            if (graph) await graph.stop();
          },
        };
      },
      outbox,
      finalizeMeeting: async (durationMs) => {
        const endedAt = new Date().toISOString();
        const { error } = await supabase
          .from('meetings')
          .update({ status: 'processing', duration_ms: durationMs, ended_at: endedAt })
          .eq('id', meetingId);
        if (error !== null) throw toAppError(error, 'DB_ERROR');
        await supabase.from('meeting_events').insert({
          meeting_id: meetingId,
          type: 'stopped',
          at_ms: durationMs,
        });
      },
      onState: (state) => {
        store.setPhase(state.phase);
        store.setElapsedMs(state.elapsedMs);
        store.setUnsynced(state.unsynced);
        store.setMeetingId(state.meetingId ?? null);
      },
    });

    session = createdSession;
    await createdSession.start();
    store.setMeetingId(meetingId);
    store.setPhase('recording');

    const flushTimer = setInterval(() => {
      void outbox
        .flush()
        .then(async () => {
          await createdSession.refreshUnsynced();
        })
        .catch((error: unknown) => store.setError(toAppError(error).userMessage));
    }, 5000);

    activeRecording = {
      meetingId,
      session: createdSession,
      graph,
      transcribers,
      outbox,
      flushTimer,
    };
    return { ok: true, meetingId };
  } catch (error) {
    const appError = toAppError(error, 'CAPTURE_FAILED');
    store.setError(appError.userMessage);
    if (graph !== null) await graph.stop().catch(() => undefined);
    for (const track of Object.values(streams)) {
      for (const streamTrack of track?.getTracks() ?? []) streamTrack.stop();
    }
    return { ok: false, message: appError.userMessage };
  }
}

export function pauseRecording(): void {
  activeRecording?.session.pause();
}

export function resumeRecording(): void {
  activeRecording?.session.resume();
}

export async function stopRecording(): Promise<void> {
  const current = activeRecording;
  if (current === null) return;
  activeRecording = null;
  clearInterval(current.flushTimer);
  await current.session.stop();
  useRecorderStore.getState().setPhase('stopped');
}
