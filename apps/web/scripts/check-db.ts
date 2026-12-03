/**
 * RLS verification script (docs/03 §5, docs/08 §5).
 *
 * Run after applying 0001_init.sql:
 *   cd apps/web
 *   node --import tsx scripts/check-db.ts              # verify only
 *   node --import tsx scripts/check-db.ts --create-users  # create/confirm the 2 test users first
 *
 * Requires apps/web/.env.local:
 *   NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
 *   TEST_USER_A_EMAIL/PASSWORD, TEST_USER_B_EMAIL/PASSWORD,
 *   SUPABASE_SERVICE_ROLE_KEY (only for --create-users)
 */
import { config } from 'dotenv';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@vinxa/shared';

config({ path: '.env.local' });

const CREATE_USERS = process.argv.includes('--create-users');

function requireEnv(name: string): string {
  const value = process.env[name];
  if (value === undefined || value.length === 0) {
    throw new Error(`Missing ${name} in apps/web/.env.local`);
  }
  return value;
}

type TypedClient = SupabaseClient<Database>;

/** Create or repair a confirmed email+password user using the service role. Test accounts only. */
async function ensureUser(
  url: string,
  serviceKey: string,
  email: string,
  password: string,
  label: string,
): Promise<void> {
  const admin = createClient<Database>(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
  if (error !== null) throw new Error(`Could not list users: ${error.message}`);

  const existing = data.users.find((user) => user.email?.toLowerCase() === email.toLowerCase());

  if (existing !== undefined) {
    const { error: updateError } = await admin.auth.admin.updateUserById(existing.id, {
      password,
      email_confirm: true,
    });
    if (updateError !== null) {
      throw new Error(`${label} update failed: ${updateError.message}`);
    }
    console.info(`${label}: existing test user password reset + confirmed`);
    return;
  }

  const { error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (createError !== null) {
    throw new Error(`${label} create failed: ${createError.message}`);
  }
  console.info(`${label}: test user created + confirmed`);
}

async function signIn(
  client: TypedClient,
  email: string,
  password: string,
  label: string,
  url: string,
): Promise<void> {
  const first = await client.auth.signInWithPassword({ email, password });
  if (first.error === null) return;

  if (!CREATE_USERS) {
    throw new Error(
      [
        `${label} sign-in failed: ${first.error.message}`,
        'Create TWO confirmed users (email + password) in Supabase → Authentication → Users,',
        'or re-run with --create-users (uses SUPABASE_SERVICE_ROLE_KEY) to create them automatically.',
        'OTP-only accounts have no password and cannot be used by this script.',
      ].join('\n'),
    );
  }

  const serviceKey = requireEnv('SUPABASE_SERVICE_ROLE_KEY');
  await ensureUser(url, serviceKey, email, password, label);

  const second = await client.auth.signInWithPassword({ email, password });
  if (second.error !== null) {
    throw new Error(`${label} sign-in still failed after creating: ${second.error.message}`);
  }
}

async function main(): Promise<void> {
  const url = requireEnv('NEXT_PUBLIC_SUPABASE_URL');
  const anonKey = requireEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY');

  const userAEmail = process.env.TEST_USER_A_EMAIL;
  const userAPassword = process.env.TEST_USER_A_PASSWORD;
  const userBEmail = process.env.TEST_USER_B_EMAIL;
  const userBPassword = process.env.TEST_USER_B_PASSWORD;

  if (!userAEmail || !userAPassword || !userBEmail || !userBPassword) {
    console.error(
      [
        'NOT VERIFIED: test user credentials are missing.',
        'Add to apps/web/.env.local:',
        '  TEST_USER_A_EMAIL, TEST_USER_A_PASSWORD, TEST_USER_B_EMAIL, TEST_USER_B_PASSWORD',
      ].join('\n'),
    );
    process.exitCode = 2;
    return;
  }

  const clientA = createClient<Database>(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const clientB = createClient<Database>(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  await signIn(clientA, userAEmail, userAPassword, 'User A', url);
  await signIn(clientB, userBEmail, userBPassword, 'User B', url);

  const created = await clientA.rpc('create_meeting', {
    p_title: `RLS check ${new Date().toISOString()}`,
    p_surface: 'web_mic',
    p_platform: 'other',
    p_language: 'en-IN',
    p_room_mode: false,
    p_source_host: null,
    p_consent_version: '2026-12-v1',
    p_consent_method: 'modal',
    p_announce_copied: true,
    p_user_agent: 'check-db-script',
  });

  if (created.error !== null || !created.data) {
    throw new Error(`create_meeting failed: ${created.error?.message ?? 'no row returned'}`);
  }

  const meetingId = created.data.id;
  let failures = 0;

  const ownedByA = await clientA.from('meetings').select('id').eq('id', meetingId);
  if (ownedByA.error !== null || ownedByA.data.length !== 1) {
    console.error('FAIL: user A cannot read their own meeting');
    failures += 1;
  } else {
    console.info('PASS: user A reads own meeting');
  }

  const seenByB = await clientB.from('meetings').select('id').eq('id', meetingId);
  if (seenByB.error !== null || seenByB.data.length !== 0) {
    console.error('FAIL: user B can read user A meeting (RLS broken)');
    failures += 1;
  } else {
    console.info('PASS: user B cannot read user A meeting');
  }

  const updateByB = await clientB
    .from('meetings')
    .update({ title: 'hijacked' })
    .eq('id', meetingId)
    .select('id');
  if (updateByB.error === null && updateByB.data.length !== 0) {
    console.error('FAIL: user B can update user A meeting (RLS broken)');
    failures += 1;
  } else {
    console.info('PASS: user B cannot update user A meeting');
  }

  const cleanup = await clientA.from('meetings').delete().eq('id', meetingId);
  if (cleanup.error !== null) {
    console.error(`WARN: cleanup failed: ${cleanup.error.message}`);
  }

  if (failures > 0) {
    console.error(`RLS CHECK FAILED (${failures} assertion(s))`);
    process.exitCode = 1;
    return;
  }

  console.info('RLS CHECK PASSED');
}

main().catch((error: unknown) => {
  if (error instanceof Error) {
    console.error(error.message);
  } else {
    console.error('Unexpected failure:', String(error));
  }
  process.exitCode = 1;
});
