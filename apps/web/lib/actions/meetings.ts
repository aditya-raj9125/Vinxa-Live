'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { deleteMeetingRow, renameMeeting } from '@/lib/repos/meetings';
import type { ActionResult } from './types';

const RenameInputSchema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(1).max(200),
});

const DeleteInputSchema = z.object({ id: z.string().uuid() });

export async function renameMeetingAction(input: {
  id: string;
  title: string;
}): Promise<ActionResult> {
  const parsed = RenameInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: 'Enter a title between 1 and 200 characters.', retryable: false };
  }

  const result = await renameMeeting(parsed.data.id, parsed.data.title);
  if (!result.ok) {
    return { ok: false, message: result.error.userMessage, retryable: result.error.retryable };
  }

  revalidatePath('/app');
  return { ok: true };
}

/** Phase 1 stub — see deleteMeetingRow. Phase 4 swaps in the receipt-backed route. */
export async function deleteMeetingAction(input: { id: string }): Promise<ActionResult> {
  const parsed = DeleteInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: 'That meeting could not be identified.', retryable: false };
  }

  const result = await deleteMeetingRow(parsed.data.id);
  if (!result.ok) {
    return { ok: false, message: result.error.userMessage, retryable: result.error.retryable };
  }

  revalidatePath('/app');
  return { ok: true };
}
