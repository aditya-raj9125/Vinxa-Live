# 03 · Database Design (Supabase Postgres)

Source of truth: [`supabase/migrations/0001_init.sql`](../supabase/migrations/0001_init.sql).

## 1. Entity-Relationship Diagram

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

`deletion_receipts` and `client_errors` are intentionally not foreign-keyed to `meetings` so receipts persist after deletion and error logging never blocks erasure.

---

## 2. Design Principles

1. **Ownership via RLS, not application-only checks.** `meetings.owner_id = auth.uid()`; every child table policy joins to `meetings` to verify ownership, allowing safe direct reads/writes from web and extension clients.
2. **Idempotent segment ingestion.** `unique(meeting_id, source, pass, seq)` lets clients batch-upsert safely through network retries and offline outbox drains.
3. **Two passes in one table.** `transcript_segments.pass` distinguishes `'live'` and `'refined'`. `rpc apply_refinement` swaps them in a single transaction; failures preserve the `'live'` pass.
4. **Integer millisecond timeline.** All segment and bookmark times are stored as non-negative integer milliseconds relative to capture start (`sampleIndex / 16`).
5. **`text + CHECK` constraints.** Status and enum-like columns use `text` with `CHECK` constraints for straightforward migrations without `ALTER TYPE` locks.
6. **Citation grounding.** `decisions.segment_ids`, `action_items.segment_ids`, and `summaries.key_points[].segment_ids` link AI extractions back to real `transcript_segments` rows. If refinement finishes after summarization, segment IDs are remapped by maximum time overlap.
7. **Privacy-first storage.** Only `source_host` is stored (never full meeting URLs or query strings); every session stores a `consent_records` row; deletion produces a durable `deletion_receipts` record.
8. **Built-in Full-Text & Trigram Search.** Generated `tsvector` + GIN indexes on `transcript_segments` and `summaries` alongside `pg_trgm` on `meetings.title` power `rpc search_notes`.

---

## 3. Core Tables

| Table | Purpose | Key Notes |
|---|---|---|
| `profiles` & `user_settings` | User identity & preferences | Auto-created by trigger on signup (`language`, `keyterms`, `theme`, `quick_start`, `webhook_url`). |
| `meetings` | Recording session metadata | Lifecycle: `recording` → `paused` → `processing` → `ready` / `failed` (`deleting` during erasure). |
| `speakers` | Per-meeting speaker labels | Unique `(meeting_id, source, diar_index)`; local mic defaults to `You` (`mic`, `0`). |
| `transcript_segments` | Finalized utterances | Includes `words` JSONB with word-level timings and confidence. |
| `meeting_events` | Telemetry & markers | Records start/pause/resume/stop/reconnect/echo-drop events. |
| `bookmarks` | User-marked moments | Created via `Alt+Shift+M` or the **Mark** button. |
| `summaries` / `decisions` / `action_items` | AI-extracted structured notes | `created_by` distinguishes `'ai'` vs `'user'`; `chunk_summaries` stores intermediate map results. |
| `notes_docs` | Editable Tiptap document | Seeded from AI notes and autosaved on user edits. |
| `recordings` | Audio part references | Tracks `part_index`, `source`, `start_ms`, and Storage path `{owner_id}/{meeting_id}/...`. |
| `consent_records` | Proof of user consent | Stores `consent_version`, `method`, and `announce_copied`. |
| `jobs` | Pipeline job state | Unique per `(meeting_id, kind)` (`refine`, `summarize`, `title`) for idempotent retries. |

---

## 4. Permanent Deletion Flow (`DELETE /api/meetings/:id`)

1. Verify meeting ownership using the authenticated user Supabase client (`404` if not found).
2. Set `meetings.status = 'deleting'` so the UI hides the meeting and any active session stops.
3. List all objects under `{owner_id}/{meeting_id}/` in the private `recordings` Storage bucket via the service-role client and delete them; abort with `502 DELETE_STORAGE_FAILED` if Storage removal count does not match.
4. Execute `rpc delete_meeting_rows(meeting_id, objectsDeleted)` using the user client to cascade-delete all child rows and record an audit row in `deletion_receipts`.
5. Confirm `0` remaining rows and `0` Storage objects, then return the receipt to the client.

---

## 5. Realtime Publication & Keep-Alive

- **Realtime**: `supabase_realtime` publishes `transcript_segments`, `meetings`, and `meeting_events`; web components also listen to `summaries`, `decisions`, and `action_items` updates paired with pipeline completion refreshes.
- **Health / Keep-Alive**: `.github/workflows/keepalive.yml` pings `GET /api/health` (`select 1`) on a schedule to keep free-tier projects active.
