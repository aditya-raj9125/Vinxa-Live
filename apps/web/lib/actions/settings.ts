'use server';

import { revalidatePath } from 'next/cache';
import { SettingsPatchSchema, type SettingsUpdate } from '@vinxa/shared';
import { updateSettings } from '@/lib/repos/settings';
import type { ActionResult } from './types';

export async function updateSettingsAction(input: unknown): Promise<ActionResult> {
  const parsed = SettingsPatchSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: 'Some settings are not valid.', retryable: false };
  }

  const patch: SettingsUpdate = {};
  if (parsed.data.language !== undefined) patch.language = parsed.data.language;
  if (parsed.data.keyterms !== undefined) patch.keyterms = parsed.data.keyterms;
  if (parsed.data.quick_start !== undefined) patch.quick_start = parsed.data.quick_start;
  if (parsed.data.theme !== undefined) patch.theme = parsed.data.theme;

  const result = await updateSettings(patch);
  if (!result.ok) {
    return { ok: false, message: result.error.userMessage, retryable: result.error.retryable };
  }

  revalidatePath('/app/settings');
  return { ok: true };
}
