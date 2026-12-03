import 'server-only';
import {
  type BookmarkRow,
  type Result,
  err,
  ok,
  toAppError,
} from '@vinxa/shared';
import { createClient } from '@/lib/supabase/server';

export async function addBookmark(
  meetingId: string,
  atMs: number,
  note = '',
): Promise<Result<BookmarkRow>> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('bookmarks')
      .insert({ meeting_id: meetingId, at_ms: Math.max(0, Math.trunc(atMs)), note })
      .select('*')
      .single();

    if (error !== null) return err(toAppError(error, 'DB_ERROR'));
    return ok(data);
  } catch (error) {
    return err(toAppError(error, 'DB_ERROR'));
  }
}

export async function listBookmarks(meetingId: string): Promise<Result<BookmarkRow[]>> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('bookmarks')
      .select('*')
      .eq('meeting_id', meetingId)
      .order('at_ms', { ascending: true });

    if (error !== null) return err(toAppError(error, 'DB_ERROR'));
    return ok(data);
  } catch (error) {
    return err(toAppError(error, 'DB_ERROR'));
  }
}
