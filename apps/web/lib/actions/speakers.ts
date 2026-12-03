'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { renameSpeaker } from '@/lib/repos/speakers';
import type { ActionResult } from './types';

const RequestSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(80),
});

export async function renameSpeakerAction(input: {
  id: string;
  name: string;
  meetingId: string;
}): Promise<ActionResult> {
  const parsed = RequestSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: 'Enter a name between 1 and 80 characters.', retryable: false };
  }

  const result = await renameSpeaker(parsed.data.id, parsed.data.name);
  if (!result.ok) {
    return { ok: false, message: result.error.userMessage, retryable: result.error.retryable };
  }

  revalidatePath(`/app/meetings/${input.meetingId}`);
  revalidatePath(`/app/meetings/${input.meetingId}/live`);
  return { ok: true };
}
