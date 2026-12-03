# RLS verification (two users)

The database relies on row-level security (docs/03, docs/08 §5). Verify it manually after
applying `supabase/migrations/0001_init.sql`.

## Setup

1. Supabase dashboard → Authentication → Users → **Add user** twice:
   - `rls-a@example.com` / a password you keep locally
   - `rls-b@example.com` / a different password
   Confirm both emails (or disable email confirmation for the test project).
2. In `apps/web/.env.local` set:
   ```
   TEST_USER_A_EMAIL=rls-a@example.com
   TEST_USER_A_PASSWORD=...
   TEST_USER_B_EMAIL=rls-b@example.com
   TEST_USER_B_PASSWORD=...
   ```
3. Run:
   ```
   pnpm --filter @vinxa/web exec tsx scripts/check-db.ts
   ```
   Expected output:
   ```
   PASS: user A reads own meeting
   PASS: user B cannot read user A meeting
   PASS: user B cannot update user A meeting
   RLS CHECK PASSED
   ```

## Manual alternative (SQL editor)

1. As user A (SQL editor → “Run as” with A's JWT, or via the app), create a meeting:
   ```sql
   select public.create_meeting('RLS demo','web_mic','other','en-IN',false,null,
     '2026-12-v1','modal',true,null);
   ```
2. Copy the meeting id.
3. Sign in as user B and run:
   ```sql
   select * from public.meetings where id = '<meeting-id>';
   ```
   Expected: **0 rows**.
4. Try updating it as B:
   ```sql
   update public.meetings set title = 'hijacked' where id = '<meeting-id>';
   ```
   Expected: **0 rows updated**.
5. Also verify Storage: user B must not be able to list objects under A's `{user_id}/` prefix.

If any step returns A's data for B, stop and fix the policies before building further.
