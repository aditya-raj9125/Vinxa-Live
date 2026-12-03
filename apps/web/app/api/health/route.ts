import { createLogger, toAppError } from '@vinxa/shared';
import { createAdminClient } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const log = createLogger('health');

/**
 * Keep-alive + deployment smoke test. Does a trivial select through Supabase.
 * The response stays generic; the reason is logged server-side (never secrets).
 */
export async function GET(): Promise<Response> {
  try {
    const supabase = createAdminClient();
    const { error } = await supabase
      .from('meetings')
      .select('id', { head: true, count: 'exact' })
      .limit(1);

    if (error) {
      log.warn('database check failed', { code: error.code, message: error.message });
      return Response.json({ ok: false, db: false }, { status: 503 });
    }

    return Response.json({ ok: true, db: true });
  } catch (error) {
    const appError = toAppError(error);
    log.error('health check failed', { code: appError.code, message: appError.message });
    return Response.json({ ok: false, db: false }, { status: 503 });
  }
}
