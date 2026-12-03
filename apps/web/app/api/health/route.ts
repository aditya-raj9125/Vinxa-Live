import { createAdminClient } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Keep-alive + deployment smoke test. Does a trivial select through Supabase. */
export async function GET(): Promise<Response> {
  try {
    const supabase = createAdminClient();
    const { error } = await supabase
      .from('meetings')
      .select('id', { head: true, count: 'exact' })
      .limit(1);

    if (error) {
      return Response.json({ ok: false, db: false }, { status: 503 });
    }

    return Response.json({ ok: true, db: true });
  } catch {
    // Missing/invalid server config must surface as unhealthy, not a crash.
    return Response.json({ ok: false, db: false }, { status: 503 });
  }
}
