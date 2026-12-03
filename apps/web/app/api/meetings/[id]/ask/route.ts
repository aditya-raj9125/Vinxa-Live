import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  ASK_JSON_SCHEMA,
  AppError,
  AskOutputSchema,
  formatTranscriptForLlm,
  toAppError,
} from '@vinxa/shared';
import { withApi } from '@/lib/api/withApi';
import { checkRateLimit } from '@/lib/api/rateLimit';
import { createConfiguredLlm } from '@/lib/notes/summarize-meeting';

export const runtime = 'nodejs';
export const maxDuration = 60;

const AskBodySchema = z.object({
  question: z.string().trim().min(2).max(500),
});

export const POST = withApi({ auth: 'required', body: AskBodySchema }, async (_req, context) => {
  const meetingId = context.params.id;
  if (!meetingId) throw new AppError('VALIDATION', 'Missing meeting id');
  if (!context.user) throw new AppError('UNAUTHENTICATED', 'Sign in first');

  const rl = checkRateLimit(`ask:${context.user.id}`, 10, 60_000);
  if (!rl.ok) throw new AppError('RATE_LIMITED', 'Too many Ask requests', { status: 429 });

  const [segRes, speakersRes] = await Promise.all([
    context.supabase
      .from('transcript_segments')
      .select('id, speaker_id, start_ms, end_ms, text')
      .eq('meeting_id', meetingId)
      .order('start_ms', { ascending: true })
      .limit(60),
    context.supabase
      .from('speakers')
      .select('id, display_name')
      .eq('meeting_id', meetingId),
  ]);

  if (segRes.error !== null) throw toAppError(segRes.error, 'DB_ERROR');
  const segments = segRes.data ?? [];
  if (segments.length === 0) {
    return NextResponse.json({ answer: 'Not discussed in this meeting.', citations: [] });
  }

  const speakerNames = new Map((speakersRes.data ?? []).map((s) => [s.id, s.display_name]));
  const formatted = formatTranscriptForLlm(segments, speakerNames);

  const llm = createConfiguredLlm();
  const out = await llm.generateJson({
    system:
      'Answer the question using ONLY the transcript below. Cite segment refs (e.g. "S4"). If the transcript does not contain the answer, respond with exact text: "Not discussed in this meeting." Return JSON only.',
    user: `<TRANSCRIPT>\n${formatted.text}\n</TRANSCRIPT>\n<QUESTION>${context.body.question}</QUESTION>`,
    schema: AskOutputSchema,
    jsonSchema: ASK_JSON_SCHEMA,
    maxOutputTokens: 600,
  });

  return NextResponse.json(out);
});
