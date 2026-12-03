import 'server-only';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@vinxa/shared';
import { getSupabaseEnv } from '@/lib/env.public';
import { getServerEnv } from '@/lib/env.server';

/**
 * Service-role client. Bypasses RLS — use only in server routes that already
 * verified ownership (e.g. permanent deletion in Phase 4).
 */
export function createAdminClient(): ReturnType<typeof createSupabaseClient<Database>> {
  const env = getSupabaseEnv();
  const serverEnv = getServerEnv();

  return createSupabaseClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    serverEnv.SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    },
  );
}
