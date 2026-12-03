import type { SupabaseClient } from '@supabase/supabase-js';
import { AppError, toAppError, type Database, type Json } from '@vinxa/shared';

export async function permanentlyDeleteMeeting(opts: {
  meetingId: string;
  userClient: SupabaseClient<Database>;
  serviceClient: SupabaseClient<Database>;
}): Promise<{ receipt: Json }> {
  const { meetingId, userClient, serviceClient } = opts;

  const meetingRes = await userClient
    .from('meetings')
    .select('id, owner_id')
    .eq('id', meetingId)
    .maybeSingle();
  if (meetingRes.error !== null) throw toAppError(meetingRes.error, 'DB_ERROR');
  if (!meetingRes.data) throw new AppError('NOT_FOUND', 'Meeting not found');

  const ownerId = meetingRes.data.owner_id;
  const prefix = `${ownerId}/${meetingId}`;

  const statusRes = await userClient
    .from('meetings')
    .update({ status: 'deleting' })
    .eq('id', meetingId);
  if (statusRes.error !== null) throw toAppError(statusRes.error, 'DB_ERROR');

  const listRes = await serviceClient.storage.from('recordings').list(prefix, { limit: 1000 });
  if (listRes.error !== null) {
    throw new AppError('DELETE_STORAGE_FAILED', 'Could not list meeting audio files', {
      status: 502,
      cause: listRes.error,
    });
  }

  const objects = (listRes.data ?? []).filter((item) => item.name.length > 0);
  let removedCount = 0;

  if (objects.length > 0) {
    const paths = objects.map((obj) => `${prefix}/${obj.name}`);
    const removeRes = await serviceClient.storage.from('recordings').remove(paths);
    if (removeRes.error !== null) {
      throw new AppError('DELETE_STORAGE_FAILED', 'Failed to remove meeting audio files', {
        status: 502,
        cause: removeRes.error,
      });
    }
    removedCount = removeRes.data?.length ?? 0;
    if (removedCount !== paths.length) {
      throw new AppError(
        'DELETE_STORAGE_FAILED',
        `Expected to delete ${paths.length} audio files, removed ${removedCount}`,
        { status: 502 },
      );
    }
  }

  const rpcRes = await userClient.rpc('delete_meeting_rows', {
    p_meeting_id: meetingId,
    p_storage_objects_deleted: removedCount,
  });
  if (rpcRes.error !== null) throw toAppError(rpcRes.error, 'DB_ERROR');

  const [verifyRow, verifyStorage] = await Promise.all([
    userClient.from('meetings').select('id', { count: 'exact', head: true }).eq('id', meetingId),
    serviceClient.storage.from('recordings').list(prefix, { limit: 10 }),
  ]);

  if ((verifyRow.count ?? 0) > 0 || (verifyStorage.data?.length ?? 0) > 0) {
    throw new AppError('DELETE_STORAGE_FAILED', 'Verification after delete found leftover data', {
      status: 502,
    });
  }

  return { receipt: rpcRes.data };
}
