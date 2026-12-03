import 'server-only';
import {
  AppError,
  type ProfileRow,
  type Result,
  err,
  ok,
  toAppError,
} from '@vinxa/shared';
import { createClient } from '@/lib/supabase/server';

export async function getProfile(): Promise<Result<ProfileRow | null>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return err(new AppError('UNAUTHENTICATED', 'No session'));

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (error) return err(toAppError(error, 'DB_ERROR'));
    return ok(data);
  } catch (error) {
    return err(toAppError(error, 'DB_ERROR'));
  }
}
