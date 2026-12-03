import type { SupabaseClient } from '@supabase/supabase-js';
import { shouldDropMicSegment } from '@vinxa/capture-core';
import {
  AppError,
  buildSegments,
  toAppError,
  type BuiltSegment,
  type Database,
  type Source,
  type WordInput,
} from '@vinxa/shared';
import type { PrerecordedWord } from './deepgram-prerecorded';

export interface RefinedSegmentPayload {
  speaker_id: string | null;
  source: Source;
  seq: number;
  start_ms: number;
  end_ms: number;
  text: string;
  confidence: number | null;
  words: Array<{ w: string; s: number; e: number; c?: number }>;
}

function toWordInputs(words: PrerecordedWord[]): WordInput[] {
  return words.map((w) => ({
    word: w.w,
    startMs: w.s,
    endMs: w.e,
    confidence: w.c ?? 1,
    speaker: w.diarIndex,
  }));
}

function countWords(texts: string[]): number {
  let count = 0;
  for (const t of texts) {
    const trimmed = t.trim();
    if (trimmed.length > 0) count += trimmed.split(/\s+/).length;
  }
  return count;
}

export function buildRefinedSegments(opts: {
  micWords: PrerecordedWord[];
  tabWords: PrerecordedWord[];
  liveWordCount: number;
  roomMode: boolean;
}): {
  ok: true;
  mic: BuiltSegment[];
  tab: BuiltSegment[];
} | {
  ok: false;
  reason: 'INSUFFICIENT_WORDS';
  refinedWordCount: number;
} {
  const micSegments = buildSegments(toWordInputs(opts.micWords), {
    breakOnSpeakerChange: opts.roomMode,
  });
  const tabSegments = buildSegments(toWordInputs(opts.tabWords), {
    breakOnSpeakerChange: true,
  });

  const filteredMic = micSegments.filter(
    (seg) =>
      !shouldDropMicSegment(
        { startMs: seg.startMs, endMs: seg.endMs, text: seg.text },
        tabSegments.map((t) => ({ startMs: t.startMs, endMs: t.endMs, text: t.text })),
      ),
  );

  const refinedWordCount = countWords([
    ...filteredMic.map((s) => s.text),
    ...tabSegments.map((s) => s.text),
  ]);

  if (opts.liveWordCount > 0 && refinedWordCount < opts.liveWordCount * 0.3) {
    return { ok: false, reason: 'INSUFFICIENT_WORDS', refinedWordCount };
  }

  return { ok: true, mic: filteredMic, tab: tabSegments };
}

export async function runWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = [];
  let index = 0;
  async function next(): Promise<void> {
    while (index < items.length) {
      const current = items[index];
      index += 1;
      if (current !== undefined) {
        results.push(await worker(current));
      }
    }
  }
  const runners = Array.from({ length: Math.min(limit, items.length) }, () => next());
  await Promise.all(runners);
  return results;
}

export async function runRefinementJob(opts: {
  meetingId: string;
  userClient: SupabaseClient<Database>;
  serviceClient: SupabaseClient<Database>;
  transcribePart: (args: {
    url: string;
    language: string;
    diarize: boolean;
    keyterms: string[];
    partStartMs: number;
  }) => Promise<PrerecordedWord[]>;
}): Promise<{ status: 'succeeded' | 'skipped'; segmentCount: number }> {
  const { meetingId, userClient, serviceClient, transcribePart } = opts;

  const meetingRes = await userClient
    .from('meetings')
    .select('id, owner_id, language, room_mode')
    .eq('id', meetingId)
    .maybeSingle();
  if (meetingRes.error !== null) throw toAppError(meetingRes.error, 'DB_ERROR');
  if (!meetingRes.data) throw new AppError('NOT_FOUND', 'Meeting not found');

  const meeting = meetingRes.data;

  const existingJob = await userClient
    .from('jobs')
    .select('id, status, attempts')
    .eq('meeting_id', meetingId)
    .eq('kind', 'refine')
    .maybeSingle();

  if (existingJob.data?.status === 'done') {
    const { count } = await userClient
      .from('transcript_segments')
      .select('id', { count: 'exact', head: true })
      .eq('meeting_id', meetingId)
      .eq('pass', 'refined');
    return { status: 'succeeded', segmentCount: count ?? 0 };
  }

  const attempts = (existingJob.data?.attempts ?? 0) + 1;
  const nowIso = new Date().toISOString();
  if (existingJob.data) {
    await userClient
      .from('jobs')
      .update({ status: 'running', attempts, started_at: nowIso, last_error: null })
      .eq('id', existingJob.data.id);
  } else {
    await userClient.from('jobs').insert({
      meeting_id: meetingId,
      kind: 'refine',
      status: 'running',
      attempts,
      started_at: nowIso,
    });
  }

  try {
    const [recordingsRes, liveSegmentsRes, settingsRes] = await Promise.all([
      userClient
        .from('recordings')
        .select('id, source, part, storage_path, start_ms')
        .eq('meeting_id', meetingId)
        .order('part', { ascending: true }),
      userClient
        .from('transcript_segments')
        .select('text')
        .eq('meeting_id', meetingId)
        .eq('pass', 'live'),
      userClient
        .from('user_settings')
        .select('keyterms')
        .eq('user_id', meeting.owner_id)
        .maybeSingle(),
    ]);

    if (recordingsRes.error !== null) throw toAppError(recordingsRes.error, 'DB_ERROR');
    const parts = recordingsRes.data ?? [];

    if (parts.length === 0) {
      await userClient
        .from('jobs')
        .update({ status: 'skipped', finished_at: new Date().toISOString() })
        .eq('meeting_id', meetingId)
        .eq('kind', 'refine');
      return { status: 'skipped', segmentCount: 0 };
    }

    const keyterms = settingsRes.data?.keyterms ?? [];
    const liveWordCount = countWords((liveSegmentsRes.data ?? []).map((s) => s.text));

    const partOutputs = await runWithConcurrency(parts, 3, async (part) => {
      const signed = await serviceClient.storage
        .from('recordings')
        .createSignedUrl(part.storage_path, 60);
      if (signed.error !== null || !signed.data?.signedUrl) {
        throw new AppError('STORAGE_ERROR', 'Could not create signed URL for recording part');
      }
      const words = await transcribePart({
        url: signed.data.signedUrl,
        language: meeting.language,
        diarize: part.source === 'tab' || meeting.room_mode,
        keyterms,
        partStartMs: part.start_ms,
      });
      return { source: part.source, words };
    });

    const micWords = partOutputs.filter((p) => p.source === 'mic').flatMap((p) => p.words);
    const tabWords = partOutputs.filter((p) => p.source === 'tab').flatMap((p) => p.words);

    const built = buildRefinedSegments({
      micWords,
      tabWords,
      liveWordCount,
      roomMode: meeting.room_mode,
    });

    if (!built.ok) {
      throw new AppError(
        'STT_CONNECTION',
        `Refined pass produced too few words (${built.refinedWordCount} vs ${liveWordCount} live); keeping live transcript.`,
      );
    }

    const speakerCache = new Map<string, string>();
    const resolveSpeaker = async (source: Source, diarIndex: number): Promise<string> => {
      const key = `${source}:${diarIndex}`;
      const cached = speakerCache.get(key);
      if (cached) return cached;
      const res = await userClient.rpc('ensure_speaker', {
        p_meeting_id: meetingId,
        p_source: source,
        p_diar_index: diarIndex,
      });
      if (res.error !== null || !res.data) throw toAppError(res.error, 'DB_ERROR');
      speakerCache.set(key, res.data.id);
      return res.data.id;
    };

    const payload: RefinedSegmentPayload[] = [];
    for (const [source, list] of [
      ['mic', built.mic] as const,
      ['tab', built.tab] as const,
    ]) {
      let seq = 0;
      for (const seg of list) {
        const speakerId = await resolveSpeaker(source, seg.speaker ?? 0);
        payload.push({
          speaker_id: speakerId,
          source,
          seq,
          start_ms: seg.startMs,
          end_ms: seg.endMs,
          text: seg.text,
          confidence: seg.confidence,
          words: seg.words.map((w) => ({
            w: w.word,
            s: w.startMs,
            e: w.endMs,
            ...(Number.isFinite(w.confidence) ? { c: w.confidence } : {}),
          })),
        });
        seq += 1;
      }
    }

    if (payload.length === 0) {
      throw new AppError('STT_CONNECTION', 'Refinement produced 0 segments; keeping live transcript.');
    }

    const applyRes = await userClient.rpc('apply_refinement', {
      p_meeting_id: meetingId,
      p_segments: payload as unknown as Database['public']['Functions']['apply_refinement']['Args']['p_segments'],
    });
    if (applyRes.error !== null) throw toAppError(applyRes.error, 'DB_ERROR');

    await userClient
      .from('jobs')
      .update({ status: 'done', finished_at: new Date().toISOString(), last_error: null })
      .eq('meeting_id', meetingId)
      .eq('kind', 'refine');

    return { status: 'succeeded', segmentCount: applyRes.data ?? payload.length };
  } catch (err) {
    const appErr = toAppError(err, 'INTERNAL');
    await userClient
      .from('jobs')
      .update({
        status: 'failed',
        finished_at: new Date().toISOString(),
        last_error: appErr.userMessage,
      })
      .eq('meeting_id', meetingId)
      .eq('kind', 'refine');
    throw appErr;
  }
}
