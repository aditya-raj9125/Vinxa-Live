# 03 · Database design (Supabase Postgres)

Source of truth: `supabase/migrations/0001_init.sql`. This file explains it. Judges review the DB design — be able to explain every table.

## 1. ER overview
```mermaid
erDiagram
  auth_users ||--o| profiles : has
  auth_users ||--o| user_settings : has
  auth_users ||--o{ meetings : owns
  meetings ||--o{ speakers : has
  meetings ||--o{ transcript_segments : has
  speakers ||--o{ transcript_segments : spoke
  meetings ||--o{ meeting_events : logs
  meetings ||--o{ bookmarks : has
  meetings ||--o| summaries : has
  meetings ||--o{ decisions : has
  meetings ||--o{ action_items : has
  meetings ||--o| notes_docs : has
  meetings ||--o{ recordings : has
  meetings ||--o{ consent_records : proves
  meetings ||--o{ jobs : tracks
```
`deletion_receipts` and `client_errors` are deliberately **not** FK-linked (receipts must survive deletion; errors must never block a delete).

## 2. Design principles
1. **Ownership via RLS, not app code.** `meetings.owner_id = auth.uid()`; every child policy checks the parent's owner. The client can write
   directly to Supabase safely — this is why we need no write API.
2. **Idempotent ingestion.** `unique(meeting_id, source, pass, seq)`; clients upsert with `ignoreDuplicates` → retries/outbox replays never duplicate.
3. **Two passes, one table.** `pass = 'live' | 'refined'`. `apply_refinement` swaps atomically in one transaction; failure keeps live.
4. **Times are integers in ms** on the recording timeline (sample-counter based). Display formatting is the UI's job.
5. **text + CHECK, not enums:** adding a state later is a one-line migration with no `ALTER TYPE` pain.
6. **Grounding:** `decisions.segment_ids`, `action_items.segment_ids`, `summaries.key_points[].segment_ids` reference transcript rows.
   Because refinement replaces segment rows, **run summarisation after refinement** and (if refinement runs later) remap by time (docs/05 §6).
7. **Privacy by design:** only `source_host` is stored, never full meeting URLs; consent record per meeting; deletion receipt.
8. **Search:** generated `tsvector` + GIN on segments and summaries, `pg_trgm` on titles; `search_notes` RPC returns `ts_headline` snippets.
9. **Free-tier budget:** ~1 h meeting ≈ 400–700 segments ≈ <1 MB of rows. 500 MB DB is ample. Audio is in Storage (Opus, ≈ 15 MB/h per source).

## 3. Tables (purpose → key columns)
| Table | Purpose | Notes |
|---|---|---|
| profiles / user_settings | identity + preferences (language, keyterms, quick_start, theme, webhook) | auto-created by trigger on signup |
| meetings | one recording session | `status` lifecycle: recording → (paused) → processing → ready / failed; `deleting` during erasure |
| speakers | per-meeting speaker identities | `(source, diar_index)` unique; "You" = (mic,0); rename = update `display_name` |
| transcript_segments | the transcript | `words` jsonb keeps word-level timings for click-to-seek and pause analysis |
| meeting_events | start/pause/resume/stop/reconnect/errors | feeds pause markers, quality report, debugging |
| bookmarks | "mark moment" | hotkey Alt+Shift+M |
| summaries / decisions / action_items | AI outputs | `created_by` distinguishes AI vs user edits |
| notes_docs | Notion-style doc JSON (Tiptap) | seeded from AI outputs, user-editable |
| recordings | audio parts in Storage | `start_ms` offset per part; path prefix = owner id (Storage RLS) |
| consent_records | proof of consent | version + method + whether announce text was copied |
| jobs | refine/summarize/title status | unique per (meeting, kind) → idempotent retries |

## 4. Permanent deletion algorithm (F-DELETE) — implement exactly
`DELETE /api/meetings/:id` (server route, user JWT client + service-role client):
1. Verify ownership via user-JWT client (`select id from meetings where id=$1` returns a row, else 404).
2. `update meetings set status='deleting'` (UI hides it immediately; any live recorder gets a stop signal via Realtime).
3. List storage objects under `{owner_id}/{meeting_id}/` with the **service-role** client; `remove([...paths])`; verify the remove result count equals the list count.
   If any fails → return 502 with `code='DELETE_STORAGE_FAILED'`, leave status `deleting` so retry is possible. (Never claim success.)
4. Call `rpc delete_meeting_rows(meeting_id, objectsDeleted)` with the **user** client → cascades every child row + writes receipt.
5. Re-check: `select count(*)` from meetings/segments returns 0 and `storage.list` is empty. Return the receipt JSON to the UI ("Deleted: 412 segments, 6 audio files").
Never log transcript content during deletion.

## 5. Typed access
Generate types: `pnpm dlx supabase gen types typescript --project-id <ref> > packages/shared/src/db.types.ts` (or write the types by hand from the SQL if the
CLI is unavailable). Wrap Supabase calls in repository functions in `packages/shared`/`apps/web/lib/repos/*` that map `PostgrestError` → `AppError`:
`23505`→CONFLICT, `42501`→FORBIDDEN, `PGRST116`→NOT_FOUND, `P0002`→NOT_FOUND, `28000`→UNAUTHENTICATED, otherwise DB_ERROR.

## 6. Keep-alive (free tier pauses after 7 idle days)
Add `.github/workflows/keepalive.yml`: cron every 3 days, `curl` the web app `/api/health` which runs a trivial `select 1` through Supabase REST.
