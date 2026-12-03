import { NextResponse } from 'next/server';
import { AppError } from '@vinxa/shared';
import { withApi } from '@/lib/api/withApi';
import { createAdminClient } from '@/lib/supabase/admin';
import { permanentlyDeleteMeeting } from '@/lib/meetings/delete-meeting';

export const runtime = 'nodejs';

export const DELETE = withApi({ auth: 'required' }, async (_req, context) => {
  const meetingId = context.params.id;
  if (!meetingId) throw new AppError('VALIDATION', 'Missing meeting id');

  const serviceClient = createAdminClient();
  const result = await permanentlyDeleteMeeting({
    meetingId,
    userClient: context.supabase,
    serviceClient,
  });

  return NextResponse.json(result);
});
