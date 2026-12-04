import type { SupabaseClient } from '@supabase/supabase-js';
import {
  AppError,
  CHUNK_ANALYSIS_JSON_SCHEMA,
  ChunkAnalysisSchema,
  CloudflareProvider,
  FallbackLlmProvider,
  GeminiProvider,
  GroqProvider,
  NOTES_JSON_SCHEMA,
  NOTES_SYSTEM_PROMPT,
  NotesSchema,
  TITLE_JSON_SCHEMA,
  TitleOutputSchema,
  buildNotesUserPrompt,
  chunkTranscriptLines,
  formatTranscriptForLlm,
  resolveAndFilterRefs,
  toAppError,
  type ChunkAnalysisOutput,
  type Database,
  type GroundedNotes,
  type Json,
  type LlmProvider,
  type NotesOutput,
} from '@vinxa/shared';
import { getServerEnv } from '@/lib/env.server';
import { runWithConcurrency } from '@/lib/refine/refine-meeting';

export function createConfiguredLlm(): LlmProvider {
  const env = getServerEnv();
  const providers: LlmProvider[] = [];

  if (env.GEMINI_API_KEY) {
    const primaryModel = env.GEMINI_MODEL ?? 'gemini-2.5-flash';
    providers.push(new GeminiProvider(env.GEMINI_API_KEY, primaryModel));
    if (primaryModel !== 'gemini-flash-latest') {
      providers.push(new GeminiProvider(env.GEMINI_API_KEY, 'gemini-flash-latest'));
    }
  }
  if (env.CLOUDFLARE_ACCOUNT_ID && env.CLOUDFLARE_API_TOKEN) {
    providers.push(
      new CloudflareProvider(
        env.CLOUDFLARE_ACCOUNT_ID,
        env.CLOUDFLARE_API_TOKEN,
        env.CLOUDFLARE_MODEL ?? '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
      ),
    );
  }
  if (env.GROQ_API_KEY) {
    providers.push(new GroqProvider(env.GROQ_API_KEY, env.GROQ_MODEL ?? 'openai/gpt-oss-120b'));
  }

  const first = providers[0];
  if (!first) {
    throw new AppError('LLM_FAILED', 'No LLM provider API key configured');
  }

  return providers.slice(1).reduce<LlmProvider>(
    (acc, next) => new FallbackLlmProvider(acc, next),
    first,
  );
}

export function buildInitialTiptapDoc(notes: GroundedNotes): Json {
  return {
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: notes.title }] },
      {
        type: 'blockquote',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: notes.overview }] }],
      },
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Key points' }] },
      {
        type: 'bulletList',
        content: (notes.keyPoints.length > 0
          ? notes.keyPoints
          : [{ text: 'No key points recorded.', segmentIds: [] }]
        ).map((kp) => ({
          type: 'listItem',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: kp.text }] }],
        })),
      },
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Decisions' }] },
      {
        type: 'bulletList',
        content: (notes.decisions.length > 0
          ? notes.decisions
          : [{ text: 'No explicit decisions recorded.', rationale: null, segmentIds: [], confidence: 1 }]
        ).map((d) => ({
          type: 'listItem',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: d.text }] }],
        })),
      },
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Action items' }] },
      {
        type: 'taskList',
        content: (notes.actionItems.length > 0
          ? notes.actionItems
          : [{ task: 'No action items recorded.', ownerName: null, dueText: null, dueDate: null, priority: null, segmentIds: [] }]
        ).map((a) => ({
          type: 'taskItem',
          attrs: { checked: false },
          content: [
            {
              type: 'paragraph',
              content: [
                {
                  type: 'text',
                  text: [a.task, a.ownerName ? `(${a.ownerName})` : '', a.dueText ?? '']
                    .filter(Boolean)
                    .join(' '),
                },
              ],
            },
          ],
        })),
      },
    ],
  };
}

export async function runSummarizeJob(opts: {
  meetingId: string;
  supabase: SupabaseClient<Database>;
  llm: LlmProvider;
}): Promise<{ status: 'done'; title: string }> {
  const { meetingId, supabase, llm } = opts;

  const meetingRes = await supabase
    .from('meetings')
    .select('id, owner_id, started_at, title_source')
    .eq('id', meetingId)
    .maybeSingle();
  if (meetingRes.error !== null) throw toAppError(meetingRes.error, 'DB_ERROR');
  if (!meetingRes.data) throw new AppError('NOT_FOUND', 'Meeting not found');
  const meeting = meetingRes.data;

  const existingJob = await supabase
    .from('jobs')
    .select('id, attempts')
    .eq('meeting_id', meetingId)
    .eq('kind', 'summarize')
    .maybeSingle();

  const attempts = (existingJob.data?.attempts ?? 0) + 1;
  const nowIso = new Date().toISOString();
  if (existingJob.data) {
    await supabase
      .from('jobs')
      .update({ status: 'running', attempts, started_at: nowIso, last_error: null })
      .eq('id', existingJob.data.id);
  } else {
    await supabase.from('jobs').insert({
      meeting_id: meetingId,
      kind: 'summarize',
      status: 'running',
      attempts,
      started_at: nowIso,
    });
  }

  try {
    const [refinedRes, liveRes, speakersRes, settingsRes] = await Promise.all([
      supabase
        .from('transcript_segments')
        .select('id, speaker_id, start_ms, end_ms, text')
        .eq('meeting_id', meetingId)
        .eq('pass', 'refined')
        .order('start_ms', { ascending: true }),
      supabase
        .from('transcript_segments')
        .select('id, speaker_id, start_ms, end_ms, text')
        .eq('meeting_id', meetingId)
        .eq('pass', 'live')
        .order('start_ms', { ascending: true }),
      supabase
        .from('speakers')
        .select('id, display_name')
        .eq('meeting_id', meetingId),
      supabase
        .from('user_settings')
        .select('keyterms')
        .eq('user_id', meeting.owner_id)
        .maybeSingle(),
    ]);

    const segments =
      (refinedRes.data?.length ?? 0) > 0 ? (refinedRes.data ?? []) : (liveRes.data ?? []);
    if (segments.length === 0) {
      await supabase
        .from('jobs')
        .update({ status: 'skipped', finished_at: new Date().toISOString(), last_error: null })
        .eq('meeting_id', meetingId)
        .eq('kind', 'summarize');
      await supabase.from('meetings').update({ status: 'ready' }).eq('id', meetingId);
      return { status: 'done', title: 'Untitled meeting' };
    }

    const speakerNames = new Map((speakersRes.data ?? []).map((s) => [s.id, s.display_name]));
    const formatted = formatTranscriptForLlm(segments, speakerNames);
    const glossary = settingsRes.data?.keyterms ?? [];
    const meetingDate = meeting.started_at.slice(0, 10);
    const speakersList = Array.from(new Set(speakerNames.values()));

    let rawNotes: NotesOutput;
    const chunks = chunkTranscriptLines(formatted.lines, 24_000, 4);

    if (chunks.length <= 1) {
      rawNotes = await llm.generateJson({
        system: NOTES_SYSTEM_PROMPT,
        user: buildNotesUserPrompt({
          meetingDate,
          glossary,
          speakers: speakersList,
          transcript: formatted.text,
        }),
        schema: NotesSchema,
        jsonSchema: NOTES_JSON_SCHEMA,
        maxOutputTokens: 2048,
      });
    } else {
      const chunkResults: ChunkAnalysisOutput[] = await runWithConcurrency(chunks, 3, (chunk) =>
        llm.generateJson({
          system: NOTES_SYSTEM_PROMPT,
          user: buildNotesUserPrompt({
            meetingDate,
            glossary,
            speakers: speakersList,
            transcript: chunk,
          }),
          schema: ChunkAnalysisSchema,
          jsonSchema: CHUNK_ANALYSIS_JSON_SCHEMA,
          maxOutputTokens: 1500,
        }),
      );

      await supabase.from('summaries').upsert(
        {
          meeting_id: meetingId,
          model: llm.modelId,
          chunk_summaries: chunkResults as unknown as Json,
          status: 'running',
        },
        { onConflict: 'meeting_id' },
      );

      rawNotes = await llm.generateJson({
        system: NOTES_SYSTEM_PROMPT,
        user: [
          `<MEETING_DATE>${meetingDate}</MEETING_DATE>`,
          `<GLOSSARY>${glossary.join(', ')}</GLOSSARY>`,
          `<SPEAKERS>${speakersList.join(', ')}</SPEAKERS>`,
          `<CHUNK_ANALYSES>\n${JSON.stringify(chunkResults)}\n</CHUNK_ANALYSES>`,
          'Merge the chunk analyses into final deduplicated MeetingNotes.',
        ].join('\n'),
        schema: NotesSchema,
        jsonSchema: NOTES_JSON_SCHEMA,
        maxOutputTokens: 2048,
      });
    }

    const grounded = resolveAndFilterRefs(rawNotes, formatted.refToIds, formatted.refToTime);

    await supabase.from('summaries').upsert(
      {
        meeting_id: meetingId,
        model: llm.modelId,
        overview: grounded.overview,
        key_points: grounded.keyPoints.map((k) => ({
          text: k.text,
          segment_ids: k.segmentIds,
        })) as unknown as Json,
        topics: grounded.topics.map((t) => ({
          title: t.title,
          start_ms: t.startMs,
          end_ms: t.endMs,
        })) as unknown as Json,
        status: 'done',
        error: null,
        generated_at: new Date().toISOString(),
      },
      { onConflict: 'meeting_id' },
    );

    await supabase.from('decisions').delete().eq('meeting_id', meetingId).eq('created_by', 'ai');
    if (grounded.decisions.length > 0) {
      await supabase.from('decisions').insert(
        grounded.decisions.map((d) => ({
          meeting_id: meetingId,
          text: d.text,
          rationale: d.rationale,
          segment_ids: d.segmentIds,
          confidence: d.confidence,
          created_by: 'ai' as const,
        })),
      );
    }

    await supabase.from('action_items').delete().eq('meeting_id', meetingId).eq('created_by', 'ai');
    if (grounded.actionItems.length > 0) {
      const speakerIdByName = new Map(
        (speakersRes.data ?? []).map((s) => [s.display_name.toLowerCase(), s.id]),
      );
      await supabase.from('action_items').insert(
        grounded.actionItems.map((a) => ({
          meeting_id: meetingId,
          task: a.task,
          owner_name: a.ownerName,
          owner_speaker_id: a.ownerName
            ? (speakerIdByName.get(a.ownerName.toLowerCase()) ?? null)
            : null,
          due_text: a.dueText,
          due_date: a.dueDate,
          priority: a.priority,
          status: 'open' as const,
          segment_ids: a.segmentIds,
          created_by: 'ai' as const,
        })),
      );
    }

    const existingDoc = await supabase
      .from('notes_docs')
      .select('meeting_id')
      .eq('meeting_id', meetingId)
      .maybeSingle();
    if (!existingDoc.data) {
      await supabase.from('notes_docs').insert({
        meeting_id: meetingId,
        content: buildInitialTiptapDoc(grounded),
      });
    }

    await supabase
      .from('meetings')
      .update({
        status: 'ready',
        ...(meeting.title_source === 'auto' ? { title: grounded.title, title_source: 'ai' } : {}),
      })
      .eq('id', meetingId);

    await supabase
      .from('jobs')
      .update({ status: 'done', finished_at: new Date().toISOString(), last_error: null })
      .eq('meeting_id', meetingId)
      .eq('kind', 'summarize');

    return { status: 'done', title: grounded.title };
  } catch (err) {
    const appErr = toAppError(err, 'LLM_FAILED');
    await supabase
      .from('jobs')
      .update({ status: 'failed', finished_at: new Date().toISOString(), last_error: appErr.userMessage })
      .eq('meeting_id', meetingId)
      .eq('kind', 'summarize');
    await supabase
      .from('summaries')
      .upsert({ meeting_id: meetingId, status: 'failed', error: appErr.userMessage }, { onConflict: 'meeting_id' });
    throw appErr;
  }
}

export async function runTitleJob(opts: {
  meetingId: string;
  supabase: SupabaseClient<Database>;
  llm: LlmProvider;
}): Promise<{ title: string }> {
  const { meetingId, supabase, llm } = opts;
  const meetingRes = await supabase
    .from('meetings')
    .select('id, title, title_source')
    .eq('id', meetingId)
    .maybeSingle();
  if (!meetingRes.data) throw new AppError('NOT_FOUND', 'Meeting not found');

  if (meetingRes.data.title_source !== 'auto') {
    await supabase
      .from('jobs')
      .upsert(
        { meeting_id: meetingId, kind: 'title', status: 'skipped', finished_at: new Date().toISOString() },
        { onConflict: 'meeting_id,kind' },
      );
    return { title: meetingRes.data.title };
  }

  const summaryRes = await supabase
    .from('summaries')
    .select('overview')
    .eq('meeting_id', meetingId)
    .maybeSingle();
  const overview = summaryRes.data?.overview ?? '';
  if (!overview) return { title: meetingRes.data.title };

  const res = await llm.generateJson({
    system: 'Generate a concise 3-7 word meeting title from the overview. Return JSON only.',
    user: overview,
    schema: TitleOutputSchema,
    jsonSchema: TITLE_JSON_SCHEMA,
    maxOutputTokens: 120,
  });

  await supabase
    .from('meetings')
    .update({ title: res.title, title_source: 'ai' })
    .eq('id', meetingId)
    .eq('title_source', 'auto');

  await supabase
    .from('jobs')
    .upsert(
      { meeting_id: meetingId, kind: 'title', status: 'done', finished_at: new Date().toISOString() },
      { onConflict: 'meeting_id,kind' },
    );

  return { title: res.title };
}
