import 'server-only';
import {
  type Result,
  type SpeakerRow,
  err,
  ok,
  toAppError,
} from '@vinxa/shared';
import { createClient } from '@/lib/supabase/server';

export async function listSpeakers(meetingId: string): Promise<Result<SpeakerRow[]>> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('speakers')
      .select('*')
      .eq('meeting_id', meetingId)
      .order('source', { ascending: true })
      .order('diar_index', { ascending: true });

    if (error !== null) return err(toAppError(error, 'DB_ERROR'));
    return ok(data);
  } catch (error) {
    return err(toAppError(error, 'DB_ERROR'));
  }
}

export async function renameSpeaker(id: string, displayName: string): Promise<Result<SpeakerRow>> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('speakers')
      .update({ display_name: displayName })
      .eq('id', id)
      .select('*')
      .single();

    if (error !== null) return err(toAppError(error, 'DB_ERROR'));
    return ok(data);
  } catch (error) {
    return err(toAppError(error, 'DB_ERROR'));
  }
}
