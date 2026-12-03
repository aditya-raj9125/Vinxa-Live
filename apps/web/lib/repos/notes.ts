import {
  toAppError,
  type ActionItemRow,
  type BookmarkRow,
  type DecisionRow,
  type JobRow,
  type NotesDocRow,
  type Result,
  type SummaryRow,
} from '@vinxa/shared';
import { createClient } from '@/lib/supabase/server';

export interface MeetingNotesBundle {
  summary: SummaryRow | null;
  decisions: DecisionRow[];
  actionItems: ActionItemRow[];
  notesDoc: NotesDocRow | null;
  jobs: JobRow[];
  bookmarks: BookmarkRow[];
}

export async function getMeetingNotesBundle(
  meetingId: string,
): Promise<Result<MeetingNotesBundle>> {
  try {
    const supabase = await createClient();
    const [summaryRes, decisionsRes, actionsRes, docRes, jobsRes, bookmarksRes] = await Promise.all([
      supabase.from('summaries').select('*').eq('meeting_id', meetingId).maybeSingle(),
      supabase
        .from('decisions')
        .select('*')
        .eq('meeting_id', meetingId)
        .order('created_at', { ascending: true }),
      supabase
        .from('action_items')
        .select('*')
        .eq('meeting_id', meetingId)
        .order('created_at', { ascending: true }),
      supabase.from('notes_docs').select('*').eq('meeting_id', meetingId).maybeSingle(),
      supabase
        .from('jobs')
        .select('*')
        .eq('meeting_id', meetingId)
        .order('created_at', { ascending: true }),
      supabase
        .from('bookmarks')
        .select('*')
        .eq('meeting_id', meetingId)
        .order('at_ms', { ascending: true }),
    ]);

    if (summaryRes.error) return { ok: false, error: toAppError(summaryRes.error, 'DB_ERROR') };
    if (decisionsRes.error) return { ok: false, error: toAppError(decisionsRes.error, 'DB_ERROR') };
    if (actionsRes.error) return { ok: false, error: toAppError(actionsRes.error, 'DB_ERROR') };
    if (docRes.error) return { ok: false, error: toAppError(docRes.error, 'DB_ERROR') };
    if (jobsRes.error) return { ok: false, error: toAppError(jobsRes.error, 'DB_ERROR') };
    if (bookmarksRes.error) return { ok: false, error: toAppError(bookmarksRes.error, 'DB_ERROR') };

    return {
      ok: true,
      value: {
        summary: summaryRes.data,
        decisions: decisionsRes.data ?? [],
        actionItems: actionsRes.data ?? [],
        notesDoc: docRes.data,
        jobs: jobsRes.data ?? [],
        bookmarks: bookmarksRes.data ?? [],
      },
    };
  } catch (err) {
    return { ok: false, error: toAppError(err, 'DB_ERROR') };
  }
}
