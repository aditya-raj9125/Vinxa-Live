# 07 · Contracts (API Routes, Zod Schemas, Extension Protocol & Manifest)

All shared schemas live in `packages/shared/src/schemas/*` and are imported across `apps/web`, `apps/extension`, and `packages/capture-core`.

## 1. Error Model (`packages/shared/src/errors.ts`)

```ts
export type ErrorCode =
  | 'UNAUTHENTICATED' | 'FORBIDDEN' | 'NOT_FOUND' | 'CONFLICT' | 'VALIDATION' | 'RATE_LIMITED'
  | 'NO_TAB_AUDIO' | 'MIC_DENIED' | 'MIC_UNAVAILABLE' | 'CAPTURE_FAILED'
  | 'STT_TOKEN_FAILED' | 'STT_CONNECTION' | 'STT_QUOTA'
  | 'DB_ERROR' | 'STORAGE_ERROR' | 'DELETE_STORAGE_FAILED'
  | 'LLM_FAILED' | 'LLM_INVALID_OUTPUT' | 'EXTENSION_UNAVAILABLE' | 'INTERNAL';
```

All API errors return `{ "error": { "code": "...", "message": "...", "retryable": boolean, "requestId": "..." } }` without leaking stack traces or PII.

---

## 2. Web API Route Handlers (`apps/web/app/api/**`)

All handlers run on `runtime = 'nodejs'` and are wrapped with `withApi({ auth, query?, schema? })`:

| Route | Auth | Contract | Notes |
|---|---|---|---|
| `GET /api/health` | Public | `→ { ok: true, db: true }` | Runs `select 1` against Postgres; used by keep-alive workflow |
| `POST /api/stt/token` | User (cookie or `Bearer`) | `{ ttlSeconds? } → { token, expiresAt }` | Mints ephemeral Deepgram token (`20 req/min/user`, CORS for extension IDs) |
| `POST /api/meetings/:id/jobs/refine` | User | `{} → { status, segmentCount }` | Pre-recorded Deepgram refinement + `apply_refinement` |
| `POST /api/meetings/:id/jobs/summarize` | User | `{} → { status }` | Cloudflare Workers AI notes extraction (`maxDuration = 60`) |
| `POST /api/meetings/:id/jobs/title` | User | `{} → { title }` | Generates title when `title_source === 'auto'` |
| `GET /api/meetings/:id/export?format=md\|pdf` | User | File download stream | Markdown or `pdf-lib` PDF with title-slug filename |
| `POST /api/meetings/:id/share` | User | `{ enabled } → { url? }` | Toggles 22-char `share_token` for `/s/[token]` |
| `DELETE /api/meetings/:id` | User | `→ { receipt }` | Deletes Storage files first, then cascades Postgres rows |
| `POST /api/meetings/:id/ask` | User | `{ question } → { answer, citations[] }` | Transcript Q&A (`10 req/min/user`) |
| `POST /api/meetings/:id/webhook` | User | `{} → { delivered, status }` | Signed HTTPS webhook with SSRF DNS check |
| `POST /api/client-errors` | User | `{ area, code?, message, meta? } → 204` | Client error telemetry intake |

---

## 3. Core Zod Schemas (`packages/shared/src/schemas`)

- `SourceSchema`: `'mic' | 'tab'`
- `CaptureSurfaceSchema`: `'extension' | 'web_mic' | 'web_tab'`
- `PlatformSchema`: `'google_meet' | 'zoom' | 'teams' | 'other'`
- `LanguageSchema`: `'en-IN' | 'en-US' | 'en-GB' | 'multi'`
- `SegmentInputSchema`: Validated transcript row (`end_ms >= start_ms`, max `5000` chars, max `1000` word entries)
- `SessionConfigSchema`: Meeting ID, language, `roomMode`, `sources`, up to `50` keyterms, `selfSpeakerId`, API/Supabase endpoints
- `NotesSchema` / `ChunkAnalysisSchema` / `TitleOutputSchema` / `AskOutputSchema`: Structured LLM validation schemas

---

## 4. Extension Runtime Message Protocol (`packages/shared/src/schemas/ext-messages.ts`)

```ts
// Popup / content script → background service worker
type UiToBg =
  | { t: 'GET_STATE' }
  | { t: 'START'; mode: 'tab_mic' | 'mic'; roomMode: boolean; consent: { method: 'modal' | 'hotkey_countdown'; announceCopied: boolean } }
  | { t: 'STOP' }
  | { t: 'PAUSE' }
  | { t: 'RESUME' }
  | { t: 'MARK'; note?: string }
  | { t: 'SIGN_OUT' }
  | { t: 'OPEN_LIVE_VIEW' }
  | { t: 'RESET_IDLE' };

// Background → offscreen document
type BgToOff =
  | { target: 'offscreen'; t: 'START'; config: SessionConfig; streamId?: string }
  | { target: 'offscreen'; t: 'STOP' | 'PAUSE' | 'RESUME' | 'PING' }
  | { target: 'offscreen'; t: 'TOKEN'; reqId: string; token: string | null };

// Offscreen → background (re-broadcast to popup & floating pill)
type OffToBg =
  | { t: 'STATE'; state: RecorderState }
  | { t: 'LEVELS'; mic: number; tab: number }
  | { t: 'PREVIEW'; lines: { speaker: string; text: string; partial: boolean }[] }
  | { t: 'NEED_TOKEN'; reqId: string }
  | { t: 'ERROR'; error: SerializedError }
  | { t: 'STOPPED'; meetingId: string; unsynced: number };

// Web dashboard → background (externally_connectable)
type WebToExt =
  | { t: 'PING' } // responds { ok: true, version, connected: true, phase?, meetingId? }
  | { t: 'VINXA_AUTH'; session: { access_token: string; refresh_token: string; expires_at: number; user: { id: string; email?: string } } }
  | { t: 'OPEN_POPUP_HINT' }
  | { t: 'STOP' }
  | { t: 'PAUSE' }
  | { t: 'RESUME' };
```

---

## 5. Extension Manifest (`apps/extension/public/manifest.template.json`)

- **Minimum Chrome version**: `116` (MV3 `offscreen` + `tabCapture.getMediaStreamId`)
- **Permissions**: `tabCapture`, `offscreen`, `activeTab`, `scripting`, `storage`, `notifications`
- **Host permissions**: `https://meet.google.com/*`, `https://teams.microsoft.com/*`, `https://teams.live.com/*`, `https://*.zoom.us/*`
- **Commands**:
  - `toggle-recording`: `Alt+Shift+V` (Start / stop recording)
  - `toggle-pause`: `Alt+Shift+P` (Pause / resume)
  - `mark-moment`: `Alt+Shift+M` (Mark a moment)
- **`externally_connectable.matches`**: Exact configured web origin + `http://localhost:3000/*`.

---

## 6. Environment Variables

**Web (`apps/web/.env.local` & Vercel)**:
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_EXTENSION_IDS`, `NEXT_PUBLIC_ENABLE_SIMULATOR`, `NEXT_PUBLIC_ENABLE_GOOGLE`, `SUPABASE_SERVICE_ROLE_KEY`, `DEEPGRAM_API_KEY`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_MODEL`, `ALLOWED_EXTENSION_IDS`, `LOG_LEVEL`.

**Extension build (`apps/extension/.env`)**:
`VINXA_WEB_ORIGIN`, `VINXA_API_BASE`, `VINXA_SUPABASE_URL`, `VINXA_SUPABASE_ANON_KEY`, `VINXA_EXTENSION_KEY`.
