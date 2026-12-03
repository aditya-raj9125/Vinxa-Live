import { NextResponse } from 'next/server';
import { z } from 'zod';
import { AppError, toAppError } from '@vinxa/shared';
import { withApi } from '@/lib/api/withApi';
import {
  formatMeetingMarkdown,
  renderMeetingPdf,
  slugifyTitle,
  type ExportMeetingModel,
} from '@/lib/export/format-meeting';

export const runtime = 'nodejs';

const ExportQuerySchema = z.object({
  format: z.enum(['md', 'pdf']).default('md'),
});

export const GET = withApi({ auth: 'required', query: ExportQuerySchema }, async (_req, context) => {
  const meetingId = context.params.id;
  if (!meetingId) throw new AppError('VALIDATION', 'Missing meeting id');

  const supabase = context.supabase;
  const [meetingRes, summaryRes, decisionsRes, actionsRes, speakersRes, refinedRes, liveRes] =
    await Promise.all([
      supabase.from('meetings').select('*').eq('id', meetingId).maybeSingle(),
      supabase.from('summaries').select('*').eq('meeting_id', meetingId).maybeSingle(),
      supabase
        .from('decisions')
        .select('*')
        .eq('meeting_id', meetingId)
        .order('created_at', { ascending: true }),
      supabase
        .from('action_items')
        .select('*')
        .eq('meeting_id', meetingId)
        .order('created_at', { ascending: true }),
      supabase.from('speakers').select('id, display_name').eq('meeting_id', meetingId),
      supabase
        .from('transcript_segments')
        .select('*')
        .eq('meeting_id', meetingId)
        .eq('pass', 'refined')
        .order('start_ms', { ascending: true }),
      supabase
        .from('transcript_segments')
        .select('*')
        .eq('meeting_id', meetingId)
        .eq('pass', 'live')
        .order('start_ms', { ascending: true }),
    ]);

  if (meetingRes.error !== null) throw toAppError(meetingRes.error, 'DB_ERROR');
  if (!meetingRes.data) throw new AppError('NOT_FOUND', 'Meeting not found');

  const speakerNames = new Map((speakersRes.data ?? []).map((s) => [s.id, s.display_name]));
  const segments =
    (refinedRes.data?.length ?? 0) > 0 ? (refinedRes.data ?? []) : (liveRes.data ?? []);

  const keyPointsRaw = Array.isArray(summaryRes.data?.key_points)
    ? (summaryRes.data.key_points as Array<{ text?: string }>)
    : [];

  const model: ExportMeetingModel = {
    title: meetingRes.data.title,
    startedAt: meetingRes.data.started_at,
    overview: summaryRes.data?.overview ?? '',
    keyPoints: keyPointsRaw.map((k) => k.text ?? '').filter(Boolean),
    decisions: (decisionsRes.data ?? []).map((d) => ({ text: d.text, rationale: d.rationale })),
    actionItems: (actionsRes.data ?? []).map((a) => ({
      task: a.task,
      ownerName: a.owner_name,
      dueText: a.due_text,
      done: a.status === 'done',
    })),
    transcript: segments.map((s) => ({
      startMs: s.start_ms,
      speaker: (s.speaker_id ? speakerNames.get(s.speaker_id) : undefined) ?? 'Speaker',
      text: s.text,
    })),
  };

  const slug = slugifyTitle(model.title);

  if (context.query.format === 'pdf') {
    const pdf = await renderMeetingPdf(model);
    return new NextResponse(new Uint8Array(pdf), {
      status: 200,
      headers: {
        'content-type': 'application/pdf',
        'content-disposition': `attachment; filename="${slug}.pdf"`,
      },
    });
  }

  const md = formatMeetingMarkdown(model);
  return new NextResponse(md, {
    status: 200,
    headers: {
      'content-type': 'text/markdown; charset=utf-8',
      'content-disposition': `attachment; filename="${slug}.md"`,
    },
  });
});
