import type { Database, Result, Source } from '@vinxa/shared';
import { err, ok, toAppError } from '@vinxa/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import { audioPartName, audioPartPath } from './partRotation';

export interface UploadAudioPartInput {
  client: SupabaseClient<Database>;
  ownerId: string;
  meetingId: string;
  source: Source;
  part: number;
  startMs: number;
  durationMs: number;
  blob: Blob;
}

export interface UploadedPart {
  path: string;
  bytes: number;
}

/**
 * Upload one opus part to the private `recordings` bucket and insert its
 * `recordings` row. If the row insert fails, the uploaded object is removed
 * so storage and DB do not drift.
 */
export async function uploadAudioPart(
  input: UploadAudioPartInput,
): Promise<Result<UploadedPart>> {
  const path = audioPartPath(input.ownerId, input.meetingId, input.source, input.part);
  const mimeType = input.blob.type.length > 0 ? input.blob.type : 'audio/webm;codecs=opus';

  try {
    const { error: uploadError } = await input.client.storage
      .from('recordings')
      .upload(path, input.blob, { contentType: mimeType, upsert: true });

    if (uploadError !== null) {
      return err(toAppError(uploadError, 'STORAGE_ERROR'));
    }

    const { error: rowError } = await input.client.from('recordings').insert({
      meeting_id: input.meetingId,
      source: input.source,
      part: input.part,
      start_ms: input.startMs,
      duration_ms: input.durationMs,
      storage_path: path,
      bytes: input.blob.size,
      mime_type: mimeType,
    });

    if (rowError !== null) {
      await input.client.storage.from('recordings').remove([path]);
      return err(toAppError(rowError, 'DB_ERROR'));
    }

    return ok({ path, bytes: input.blob.size });
  } catch (error) {
    return err(toAppError(error, 'STORAGE_ERROR'));
  }
}

/** Convenience for UI labels; never used for access control. */
export function partLabel(source: Source, part: number): string {
  return audioPartName(source, part);
}
