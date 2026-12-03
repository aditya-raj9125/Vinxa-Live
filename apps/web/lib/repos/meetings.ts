import 'server-only';
import {
  type MeetingRow,
  type Result,
  err,
  ok,
  toAppError,
} from '@vinxa/shared';
import { createClient } from '@/lib/supabase/server';

const MAX_LIST = 50;

/** Recent meetings for the signed-in user (RLS-scoped). */
export async function getMeeting(id: string): Promise<Result<MeetingRow | null>> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('meetings')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) return err(toAppError(error, 'DB_ERROR'));
    return ok(data);
  } catch (error) {
    return err(toAppError(error, 'DB_ERROR'));
  }
}

/** Recent meetings for the signed-in user (RLS-scoped). */
export async function listMeetings(limit = 20): Promise<Result<MeetingRow[]>> {
  try {
    const supabase = await createClient();
    const safeLimit = Math.min(Math.max(limit, 1), MAX_LIST);

    const { data, error } = await supabase
      .from('meetings')
      .select('*')
      .order('started_at', { ascending: false })
      .limit(safeLimit);

    if (error) return err(toAppError(error, 'DB_ERROR'));
    return ok(data);
  } catch (error) {
    return err(toAppError(error, 'DB_ERROR'));
  }
}

/** Rename a meeting. Sets title_source = 'user' so auto-titling skips it later. */
export async function renameMeeting(id: string, title: string): Promise<Result<MeetingRow>> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('meetings')
      .update({ title, title_source: 'user' })
      .eq('id', id)
      .select('*')
      .single();

    if (error) return err(toAppError(error, 'DB_ERROR'));
    return ok(data);
  } catch (error) {
    return err(toAppError(error, 'DB_ERROR'));
  }
}

/**
 * Phase 1 stub: deletes the meeting row (children cascade).
 * Phase 4 replaces this with the storage-aware permanent deletion route + receipt.
 */
export async function deleteMeetingRow(id: string): Promise<Result<null>> {
  try {
    const supabase = await createClient();
    const { error } = await supabase.from('meetings').delete().eq('id', id);

    if (error) return err(toAppError(error, 'DB_ERROR'));
    return ok(null);
  } catch (error) {
    return err(toAppError(error, 'DB_ERROR'));
  }
}
