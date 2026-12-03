import 'server-only';
import {
  type Result,
  type SegmentRow,
  err,
  ok,
  toAppError,
} from '@vinxa/shared';
import { createClient } from '@/lib/supabase/server';

/** Segments for one meeting, ordered by recording time. */
export async function listSegments(meetingId: string): Promise<Result<SegmentRow[]>> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('transcript_segments')
      .select('*')
      .eq('meeting_id', meetingId)
      .order('start_ms', { ascending: true })
      .limit(5000);

    if (error !== null) return err(toAppError(error, 'DB_ERROR'));
    return ok(data);
  } catch (error) {
    return err(toAppError(error, 'DB_ERROR'));
  }
}
