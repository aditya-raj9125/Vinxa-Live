import { NextResponse } from 'next/server';
import { AppError } from '@vinxa/shared';
import { withApi } from '@/lib/api/withApi';
import { getServerEnv } from '@/lib/env.server';
import { createAdminClient } from '@/lib/supabase/admin';
import { transcribeSignedUrl } from '@/lib/refine/deepgram-prerecorded';
import { runRefinementJob } from '@/lib/refine/refine-meeting';

export const runtime = 'nodejs';
export const maxDuration = 60;

export const POST = withApi({ auth: 'required' }, async (_request, context) => {
  const meetingId = context.params.id;
  if (!meetingId) throw new AppError('VALIDATION', 'Missing meeting id');

  const env = getServerEnv();
  const apiKey = env.DEEPGRAM_API_KEY;
  if (!apiKey) {
    throw new AppError('STT_TOKEN_FAILED', 'DEEPGRAM_API_KEY is not configured');
  }

  const serviceClient = createAdminClient();
  const result = await runRefinementJob({
    meetingId,
    userClient: context.supabase,
    serviceClient,
    transcribePart: (args) =>
      transcribeSignedUrl({
        ...args,
        apiKey,
      }),
  });

  return NextResponse.json(result);
});
