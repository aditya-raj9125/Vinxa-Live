import 'server-only';
import {
  AppError,
  type Result,
  type SettingsRow,
  type SettingsUpdate,
  err,
  ok,
  toAppError,
} from '@vinxa/shared';
import { createClient } from '@/lib/supabase/server';

/** Settings for the signed-in user, or null when the signup trigger has not seeded them yet. */
export async function getSettings(): Promise<Result<SettingsRow | null>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return err(new AppError('UNAUTHENTICATED', 'No session'));

    const { data, error } = await supabase
      .from('user_settings')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle();

    if (error) return err(toAppError(error, 'DB_ERROR'));
    return ok(data);
  } catch (error) {
    return err(toAppError(error, 'DB_ERROR'));
  }
}

export async function updateSettings(patch: SettingsUpdate): Promise<Result<SettingsRow>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return err(new AppError('UNAUTHENTICATED', 'No session'));

    const { data, error } = await supabase
      .from('user_settings')
      .update(patch)
      .eq('user_id', user.id)
      .select('*')
      .single();

    if (error) return err(toAppError(error, 'DB_ERROR'));
    return ok(data);
  } catch (error) {
    return err(toAppError(error, 'DB_ERROR'));
  }
}
