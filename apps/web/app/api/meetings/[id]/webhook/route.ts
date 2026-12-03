import { NextResponse } from 'next/server';
import { AppError, toAppError } from '@vinxa/shared';
import { withApi } from '@/lib/api/withApi';
import { deliverSignedWebhook } from '@/lib/webhook/send-webhook';

export const runtime = 'nodejs';

export const POST = withApi({ auth: 'required' }, async (_req, context) => {
  const meetingId = context.params.id;
  if (!meetingId) throw new AppError('VALIDATION', 'Missing meeting id');
  if (!context.user) throw new AppError('UNAUTHENTICATED', 'Sign in first');

  const [meetingRes, settingsRes, summaryRes, decisionsRes, actionsRes] = await Promise.all([
    context.supabase.from('meetings').select('*').eq('id', meetingId).maybeSingle(),
    context.supabase
      .from('user_settings')
      .select('webhook_url, webhook_secret')
      .eq('user_id', context.user.id)
      .maybeSingle(),
    context.supabase.from('summaries').select('overview').eq('meeting_id', meetingId).maybeSingle(),
    context.supabase.from('decisions').select('text').eq('meeting_id', meetingId),
    context.supabase
      .from('action_items')
      .select('task, owner_name, due_text, due_date')
      .eq('meeting_id', meetingId),
  ]);

  if (meetingRes.error !== null) throw toAppError(meetingRes.error, 'DB_ERROR');
  if (!meetingRes.data) throw new AppError('NOT_FOUND', 'Meeting not found');

  const webhookUrl = settingsRes.data?.webhook_url;
  const webhookSecret = settingsRes.data?.webhook_secret ?? '';
  if (!webhookUrl) {
    throw new AppError('VALIDATION', 'No webhook_url configured in settings');
  }

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
  const payload = {
    type: 'vinxa.meeting.completed',
    version: 1,
    meeting: {
      id: meetingRes.data.id,
      title: meetingRes.data.title,
      startedAt: meetingRes.data.started_at,
      durationMs: meetingRes.data.duration_ms ?? 0,
      url: `${appUrl}/app/meetings/${meetingRes.data.id}`,
    },
    summary: summaryRes.data?.overview ?? '',
    decisions: (decisionsRes.data ?? []).map((d) => ({ text: d.text })),
    actionItems: (actionsRes.data ?? []).map((a) => ({
      task: a.task,
      owner: a.owner_name,
      dueText: a.due_text,
      dueDate: a.due_date,
    })),
  };

  const result = await deliverSignedWebhook({
    url: webhookUrl,
    secret: webhookSecret,
    payload,
  });

  return NextResponse.json(result);
});
