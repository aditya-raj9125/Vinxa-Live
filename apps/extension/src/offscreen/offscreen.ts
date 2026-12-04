import { createClient, type SupabaseClient } from '@supabase/supabase-js';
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
  uploadAudioPart,
  type AssembledSegment,
  type SttStatus as ProviderSttStatus,
} from '@vinxa/capture-core';
import {
  AppError,
  createLogger,
  serializeError,
  toAppError,
  type Database,
  type RecorderState,
  type SegmentInput,
  type SessionConfig,
  type Source,
} from '@vinxa/shared';
import { BgToOffSchema, type OffToBg } from '../shared/messages';

const log = createLogger('ext:offscreen');

interface PendingToken {
  resolve: (token: string | null) => void;
  timer: ReturnType<typeof setTimeout>;
}

const pendingTokens = new Map<string, PendingToken>();
let currentToken: string | null = null;
let lastState: RecorderState = {
  phase: 'idle',
  elapsedMs: 0,
  stt: { mic: { state: 'idle', retries: 0 }, tab: { state: 'idle', retries: 0 } },
  unsynced: 0,
};

interface ActiveOffscreenSession {
  meetingId: string;
  session: RecorderSession;
  graph: AudioGraph;
  transcribers: Partial<Record<Source, StreamingTranscriber>>;
  outbox: Outbox;
  flushTimer: ReturnType<typeof setInterval>;
}

let active: ActiveOffscreenSession | null = null;
const previewLines: Array<{ speaker: string; text: string; partial: boolean }> = [];

function emitToBg(msg: OffToBg): void {
  chrome.runtime.sendMessage(msg).catch(() => {
    // background may be asleep; ignore
  });
}

function pushPreview(speaker: string, text: string, partial: boolean): void {
  const cleaned = text.trim();
  if (!cleaned) return;
  if (partial) {
    const idx = previewLines.findIndex((l) => l.partial && l.speaker === speaker);
    if (idx >= 0) {
      previewLines[idx] = { speaker, text: cleaned, partial: true };
    } else {
      previewLines.push({ speaker, text: cleaned, partial: true });
    }
  } else {
    const partialIdx = previewLines.findIndex((l) => l.partial && l.speaker === speaker);
    if (partialIdx >= 0) previewLines.splice(partialIdx, 1);
    previewLines.push({ speaker, text: cleaned, partial: false });
  }
  while (previewLines.length > 4) previewLines.shift();
  emitToBg({ t: 'PREVIEW', lines: [...previewLines] });
}

function requestAccessToken(timeoutMs = 10_000): Promise<string | null> {
  const reqId = crypto.randomUUID();
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pendingTokens.delete(reqId);
      resolve(null);
    }, timeoutMs);
    pendingTokens.set(reqId, { resolve, timer });
    emitToBg({ t: 'NEED_TOKEN', reqId });
  });
}

function createAuthedSupabase(config: SessionConfig, accessToken: string): SupabaseClient<Database> {
  return createClient<Database>(config.supabaseUrl, config.supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
}

async function fetchSttToken(config: SessionConfig): Promise<{ token: string; expiresAt: number }> {
  const accessToken = (await requestAccessToken()) ?? currentToken;
  if (!accessToken) {
    throw new AppError('UNAUTHENTICATED', 'No extension session token');
  }
  currentToken = accessToken;

  const res = await fetch(`${config.apiBase}/api/stt/token`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ ttlSeconds: 120 }),
  });

  if (!res.ok) {
    throw new AppError(
      res.status === 402 || res.status === 429 ? 'STT_QUOTA' : 'STT_TOKEN_FAILED',
      `STT token request failed (${res.status})`,
    );
  }
  return (await res.json()) as { token: string; expiresAt: number };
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

function toSegmentInput(meetingId: string, seg: AssembledSegment): SegmentInput {
  const startMs = Math.max(0, Math.round(seg.startMs));
  const endMs = Math.max(startMs, Math.round(seg.endMs));
  return {
    meeting_id: meetingId,
    speaker_id: seg.speakerId,
    source: seg.source,
    pass: 'live',
    seq: Math.max(0, Math.round(seg.seq)),
    start_ms: startMs,
    end_ms: endMs,
    text: seg.text,
    confidence: seg.confidence,
    words: seg.words.map((w) => {
      const s = Math.max(0, Math.round(w.startMs));
      const e = Math.max(s, Math.round(w.endMs));
      return { w: w.word, s, e, c: w.confidence };
    }),
  };
}

async function getTabStreamFromId(streamId: string): Promise<MediaStream> {
  const constraints = {
    audio: {
      mandatory: {
        chromeMediaSource: 'tab',
        chromeMediaSourceId: streamId,
      },
    },
    video: false,
  } as unknown as MediaStreamConstraints;
  return navigator.mediaDevices.getUserMedia(constraints);
}

async function startCapture(config: SessionConfig, streamId?: string): Promise<void> {
  if (active !== null) {
    throw new AppError('CONFLICT', 'Offscreen capture already active');
  }

  const accessToken = await requestAccessToken();
  if (!accessToken) {
    throw new AppError('UNAUTHENTICATED', 'Sign in before recording');
  }
  currentToken = accessToken;

  let supabase = createAuthedSupabase(config, accessToken);
  const { data: userRes } = await supabase.auth.getUser(accessToken);
  const userId = userRes.user?.id;
  if (!userId) {
    throw new AppError('UNAUTHENTICATED', 'Invalid session');
  }

  const streams: Partial<Record<Source, MediaStream>> = {};
  if (config.sources.includes('mic')) {
    streams.mic = await getMicStream(config.deviceId ? { deviceId: config.deviceId } : {});
  }
  if (config.sources.includes('tab')) {
    if (!streamId) {
      throw new AppError('NO_TAB_AUDIO', 'Missing tab capture streamId');
    }
    streams.tab = await getTabStreamFromId(streamId);
  }

  const outbox = new Outbox(
    new IndexedDbOutboxStorage(),
    {
      persist: async (segments) => {
        const fresh = await requestAccessToken();
        if (fresh) {
          currentToken = fresh;
          supabase = createAuthedSupabase(config, fresh);
        }
        const { error } = await supabase.from('transcript_segments').upsert(segments, {
          onConflict: 'meeting_id,source,pass,seq',
          ignoreDuplicates: true,
        });
        if (error !== null) throw toAppError(error, 'DB_ERROR');
      },
    },
    {},
  );

  const transcribers: Partial<Record<Source, StreamingTranscriber>> = {};
  let micLevel = 0;
  let tabLevel = 0;
  let lastLevelEmit = 0;

  const graph = new AudioGraph({
    workletUrl: chrome.runtime.getURL('worklets/pcm16-framer.js'),
    onFrame: (source, pcm, sampleIndex) => {
      transcribers[source]?.sendFrame(pcm, sampleIndex);
    },
    onLevel: (source, level) => {
      if (source === 'mic') micLevel = level;
      else tabLevel = level;
      const now = Date.now();
      if (now - lastLevelEmit >= 100) {
        lastLevelEmit = now;
        emitToBg({ t: 'LEVELS', mic: micLevel, tab: tabLevel });
      }
    },
    onPart: (source, part, blob, startMs, durationMs) => {
      void uploadAudioPart({
        client: supabase,
        ownerId: userId,
        meetingId: config.meetingId,
        source,
        part,
        startMs,
        durationMs,
        blob,
      }).then((res) => {
        if (!res.ok) emitToBg({ t: 'ERROR', error: serializeError(res.error) });
      });
    },
    onSilence: () => {
      // handled in UI if needed
    },
    onError: (err) => {
      emitToBg({ t: 'ERROR', error: serializeError(err) });
    },
  });

  const speakerCache = new Map<string, string>();
  const ensureRemoteSpeaker = async (
    speakerSource: Source,
    diarIndex: number,
  ): Promise<{ id: string; source: Source; diarIndex: number }> => {
    const cacheKey = `${speakerSource}:${diarIndex}`;
    const cached = speakerCache.get(cacheKey);
    if (cached) return { id: cached, source: speakerSource, diarIndex };
    const { data, error } = await supabase.rpc('ensure_speaker', {
      p_meeting_id: config.meetingId,
      p_source: speakerSource,
      p_diar_index: diarIndex,
    });
    if (error !== null || !data) throw toAppError(error, 'DB_ERROR');
    speakerCache.set(cacheKey, data.id);
    return { id: data.id, source: speakerSource, diarIndex };
  };

  let sessionRef: RecorderSession | null = null;

  for (const source of config.sources) {
    const assembler = new SegmentAssembler({
      source,
      roomMode: config.roomMode,
      ensureSpeaker: ensureRemoteSpeaker,
      onSegment: (seg) => {
        pushPreview(source === 'mic' ? 'You' : 'Speaker', seg.text, false);
        void outbox.enqueue(toSegmentInput(config.meetingId, seg)).then(() => {
          void sessionRef?.refreshUnsynced();
        });
      },
      onPartial: (line) => {
        if (line) pushPreview(source === 'mic' ? 'You' : 'Speaker', line.text, true);
      },
    });
    const provider = new DeepgramProvider({
      config: {
        ...DEFAULT_LISTEN_CONFIG,
        language: config.language,
        diarize: source === 'tab' || config.roomMode,
        keyterms: config.keyterms,
      },
      getToken: async () => (await fetchSttToken(config)).token,
    });

    transcribers[source] = new StreamingTranscriber({
      provider,
      assembler,
      latency: new LatencyTracker(),
      onStatus: (status) => {
        sessionRef?.setStt(source, toRecorderStt(status));
      },
      onError: (err) => {
        emitToBg({ t: 'ERROR', error: serializeError(err) });
      },
    });
  }

  const session = new RecorderSession({
    meetingId: config.meetingId,
    outbox,
    onState: (state) => {
      lastState = state;
      emitToBg({ t: 'STATE', state });
    },
    startBackend: async () => {
      await Promise.all(Object.values(transcribers).map((t) => t?.start()));
      for (const source of config.sources) {
        const stream = streams[source];
        if (stream) await graph.attach(source, stream);
      }
      return {
        pause: () => {
          graph.pause();
          for (const t of Object.values(transcribers)) t?.pause();
        },
        resume: () => {
          graph.resume();
          for (const t of Object.values(transcribers)) t?.resume();
        },
        stop: async () => {
          await Promise.all(Object.values(transcribers).map((t) => t?.stop()));
          await graph.stop();
        },
      };
    },
    finalizeMeeting: async (durationMs) => {
      const fresh = await requestAccessToken();
      if (fresh) {
        currentToken = fresh;
        supabase = createAuthedSupabase(config, fresh);
      }
      await supabase
        .from('meetings')
        .update({
          status: 'processing',
          ended_at: new Date().toISOString(),
          duration_ms: durationMs,
        })
        .eq('id', config.meetingId);
      await supabase.from('meeting_events').insert({
        meeting_id: config.meetingId,
        type: 'stopped',
        at_ms: durationMs,
      });
    },
  });
  sessionRef = session;

  const flushTimer = setInterval(() => {
    void outbox.flush().then(() => session.refreshUnsynced());
  }, 1500);

  active = { meetingId: config.meetingId, session, graph, transcribers, outbox, flushTimer };
  await session.start();
}

async function stopCapture(): Promise<void> {
  if (!active) return;
  const current = active;
  clearInterval(current.flushTimer);
  try {
    await current.session.stop();
  } finally {
    const unsynced = await current.outbox.size();
    emitToBg({ t: 'STOPPED', meetingId: current.meetingId, unsynced });
    active = null;
    previewLines.length = 0;
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const parsed = BgToOffSchema.safeParse(message);
  if (!parsed.success) return false;
  const msg = parsed.data;

  if (msg.t === 'TOKEN') {
    const pending = pendingTokens.get(msg.reqId);
    if (pending) {
      clearTimeout(pending.timer);
      pendingTokens.delete(msg.reqId);
      pending.resolve(msg.token);
    }
    sendResponse({ ok: true });
    return false;
  }

  if (msg.t === 'PING') {
    emitToBg({ t: 'STATE', state: lastState });
    sendResponse({ ok: true, state: lastState });
    return false;
  }

  if (msg.t === 'PAUSE') {
    active?.session.pause();
    sendResponse({ ok: true });
    return false;
  }

  if (msg.t === 'RESUME') {
    active?.session.resume();
    sendResponse({ ok: true });
    return false;
  }

  if (msg.t === 'STOP') {
    stopCapture()
      .then(() => sendResponse({ ok: true }))
      .catch((err: unknown) => {
        const appErr = toAppError(err, 'CAPTURE_FAILED');
        log.error('offscreen stop failed', { code: appErr.code });
        sendResponse({ ok: false, error: serializeError(appErr) });
      });
    return true;
  }

  if (msg.t === 'START') {
    startCapture(msg.config, msg.streamId)
      .then(() => sendResponse({ ok: true }))
      .catch((err: unknown) => {
        const appErr = toAppError(err, 'CAPTURE_FAILED');
        log.error('offscreen start failed', { code: appErr.code });
        emitToBg({ t: 'ERROR', error: serializeError(appErr) });
        sendResponse({ ok: false, error: serializeError(appErr) });
      });
    return true;
  }

  return false;
});
