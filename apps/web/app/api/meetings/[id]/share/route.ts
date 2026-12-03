import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { AppError, toAppError } from '@vinxa/shared';
import { withApi } from '@/lib/api/withApi';

export const runtime = 'nodejs';

const ShareBodySchema = z.object({
  enabled: z.boolean(),
});

export function generateShareToken(): string {
  return randomBytes(16).toString('base64url');
}

export const POST = withApi({ auth: 'required', body: ShareBodySchema }, async (_req, context) => {
  const meetingId = context.params.id;
  if (!meetingId) throw new AppError('VALIDATION', 'Missing meeting id');

  if (!context.body.enabled) {
    const { error } = await context.supabase
      .from('meetings')
      .update({ share_enabled: false, share_token: null })
      .eq('id', meetingId);
    if (error !== null) throw toAppError(error, 'DB_ERROR');
    return NextResponse.json({ url: null });
  }

  const existing = await context.supabase
    .from('meetings')
    .select('share_token')
    .eq('id', meetingId)
    .maybeSingle();
  if (existing.error !== null) throw toAppError(existing.error, 'DB_ERROR');
  if (!existing.data) throw new AppError('NOT_FOUND', 'Meeting not found');

  const token = existing.data.share_token ?? generateShareToken();
  const { error } = await context.supabase
    .from('meetings')
    .update({ share_enabled: true, share_token: token })
    .eq('id', meetingId);
  if (error !== null) throw toAppError(error, 'DB_ERROR');

  return NextResponse.json({ url: `/s/${token}` });
});
