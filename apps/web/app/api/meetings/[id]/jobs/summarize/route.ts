import { NextResponse } from 'next/server';
import { AppError } from '@vinxa/shared';
import { withApi } from '@/lib/api/withApi';
import { createConfiguredLlm, runSummarizeJob } from '@/lib/notes/summarize-meeting';

export const runtime = 'nodejs';
export const maxDuration = 60;

export const POST = withApi({ auth: 'required' }, async (_request, context) => {
  const meetingId = context.params.id;
  if (!meetingId) throw new AppError('VALIDATION', 'Missing meeting id');

  const llm = createConfiguredLlm();
  const result = await runSummarizeJob({
    meetingId,
    supabase: context.supabase,
    llm,
  });
  return NextResponse.json(result);
});
