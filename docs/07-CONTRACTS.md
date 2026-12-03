# 07 · Contracts (API, schemas, extension protocol, manifest)

Change a contract here FIRST, then in code. All schemas live in `packages/shared/src/schemas/*` and are imported by web, extension and capture-core.

## 1. Error model (packages/shared/src/errors.ts)
```ts
export type ErrorCode =
  | 'UNAUTHENTICATED' | 'FORBIDDEN' | 'NOT_FOUND' | 'CONFLICT' | 'VALIDATION' | 'RATE_LIMITED'
  | 'NO_TAB_AUDIO' | 'MIC_DENIED' | 'MIC_UNAVAILABLE' | 'CAPTURE_FAILED' | 'STT_TOKEN_FAILED' | 'STT_CONNECTION' | 'STT_QUOTA'
  | 'DB_ERROR' | 'STORAGE_ERROR' | 'DELETE_STORAGE_FAILED' | 'LLM_FAILED' | 'LLM_INVALID_OUTPUT' | 'EXTENSION_UNAVAILABLE' | 'INTERNAL';
export class AppError extends Error {
  constructor(public readonly code: ErrorCode, message: string, public readonly opts: {
    userMessage?: string; retryable?: boolean; status?: number; cause?: unknown; meta?: Record<string, string | number | boolean> } = {}) {
    super(message, { cause: opts.cause }); this.name = 'AppError';
  }
  get status() { return this.opts.status ?? defaultStatus(this.code); }
}
export const toAppError = (e: unknown, fallback: ErrorCode = 'INTERNAL'): AppError => /* AppError → itself; DOMException/Error/PostgrestError mapped; else INTERNAL */;
export interface SerializedError { code: ErrorCode; message: string; retryable: boolean; requestId?: string }   // crosses process boundaries (runtime messages, JSON)
```
API error JSON: `{ "error": { "code": "VALIDATION", "message": "…user-safe…", "retryable": false, "requestId": "…" } }`. `meta` never contains PII.

## 2. Web API routes (Next.js Route Handlers, `runtime='nodejs'`, wrapped by `withApi`)
| Route | Auth | Body → Response | Notes |
|---|---|---|---|
| `GET /api/health` | none | `{ok:true,db:true}` | does `select 1`; used by keep-alive |
| `POST /api/stt/token` | user JWT (cookie **or** `Authorization: Bearer`) | `{ttlSeconds?:number}` → `{token,expiresAt}` | calls Deepgram `/v1/auth/grant`; per-user rate limit 20/min (in-memory map + DB-free); CORS allow extension origin(s) |
| `POST /api/meetings/:id/jobs/refine` | user | `{}` → `{status, segmentCount}` | docs/04 §8; idempotent via `jobs` row |
| `POST /api/meetings/:id/jobs/summarize` | user | `{}` → `{status}` | docs/05; `maxDuration = 60` |
| `POST /api/meetings/:id/jobs/title` | user | `{}` → `{title}` | skips when user-titled |
| `GET /api/meetings/:id/export?format=md\|pdf` | user | file stream | sets `Content-Disposition`; filename slug of title |
| `DELETE /api/meetings/:id` | user | → `{receipt}` | docs/03 §4 |
| `POST /api/meetings/:id/share` | user | `{enabled}` → `{url?}` | generates 22-char base64url token (crypto.randomBytes) |
| `POST /api/meetings/:id/ask` | user | `{question}` → `{answer,citations[]}` | stretch |
| `POST /api/meetings/:id/webhook` | user | `{}` → `{delivered:boolean,status:number}` | stretch |
| `POST /api/client-errors` | user | `{area,code?,message,meta?}` → 204 | sampled, size-capped, rate limited |
Direct-to-Supabase (RLS): meetings CRUD (rename = `update title,title_source='user'`), speakers rename, segments upsert, action items, notes_docs, bookmarks, recordings rows, storage uploads.
RPCs: `create_meeting`, `ensure_speaker`, `apply_refinement`, `search_notes`, `delete_meeting_rows`, `get_shared_meeting`.
CORS for `/api/stt/token`: `Access-Control-Allow-Origin` = the exact `chrome-extension://<id>` values from env `ALLOWED_EXTENSION_IDS`; handle `OPTIONS`; `Vary: Origin`. Extension sends the bearer JWT; web uses cookies.

## 3. Core zod schemas (packages/shared/src/schemas)
```ts
export const SourceSchema = z.enum(['mic','tab']);
export const CaptureSurfaceSchema = z.enum(['extension','web_mic','web_tab']);
export const PlatformSchema = z.enum(['google_meet','zoom','teams','other']);
export const LanguageSchema = z.enum(['en-IN','en-US','en-GB','multi']);

export const WordSchema = z.object({ w: z.string(), s: z.number().int().nonnegative(), e: z.number().int().nonnegative(), c: z.number().min(0).max(1).optional() });
export const SegmentInputSchema = z.object({
  meeting_id: z.string().uuid(), speaker_id: z.string().uuid().nullable(), source: SourceSchema, pass: z.literal('live'),
  seq: z.number().int().nonnegative(), start_ms: z.number().int().nonnegative(), end_ms: z.number().int().nonnegative(),
  text: z.string().min(1).max(5000), confidence: z.number().min(0).max(1).nullable(), words: z.array(WordSchema).max(1000),
}).refine(v => v.end_ms >= v.start_ms, { message: 'end before start' });

export const SessionConfigSchema = z.object({
  meetingId: z.string().uuid(), language: LanguageSchema, roomMode: z.boolean(), sources: z.array(SourceSchema).min(1),
  keyterms: z.array(z.string().min(1).max(60)).max(50), deviceId: z.string().optional(), selfSpeakerId: z.string().uuid(),
  apiBase: z.string().url(), supabaseUrl: z.string().url(), supabaseAnonKey: z.string().min(20),
});
export const SttTokenResponseSchema = z.object({ token: z.string().min(10), expiresAt: z.number().int() });
export const ConsentMethodSchema = z.enum(['modal','hotkey_countdown']);
export const CONSENT_VERSION = '2026-12-v1';
```

## 4. Extension runtime message protocol (packages/shared/src/schemas/ext-messages.ts — discriminated unions with zod)
```ts
// popup/content → background
type UiToBg =
 | { t:'GET_STATE' } | { t:'START', mode:'tab_mic'|'mic', roomMode:boolean, consent:{ method:'modal'|'hotkey_countdown', announceCopied:boolean } }
 | { t:'STOP' } | { t:'PAUSE' } | { t:'RESUME' } | { t:'MARK', note?:string } | { t:'SIGN_OUT' } | { t:'OPEN_LIVE_VIEW' };
// background → offscreen (always include target:'offscreen')
type BgToOff = { target:'offscreen'; t:'START'; config: SessionConfig; streamId?: string } | { target:'offscreen'; t:'STOP'|'PAUSE'|'RESUME'|'PING' }
 | { target:'offscreen'; t:'TOKEN'; reqId:string; token:string|null };
// offscreen → background (broadcast to popup/content too)
type OffToBg = { t:'STATE'; state: RecorderState } | { t:'LEVELS'; mic:number; tab:number } | { t:'PREVIEW'; lines: { speaker:string; text:string; partial:boolean }[] }
 | { t:'NEED_TOKEN'; reqId:string } | { t:'ERROR'; error: SerializedError } | { t:'STOPPED'; meetingId:string; unsynced:number };
interface RecorderState { phase:'idle'|'starting'|'recording'|'paused'|'stopping'|'stopped'|'error'; meetingId?:string; elapsedMs:number;
  stt:Record<'mic'|'tab', SttStatus>; unsynced:number; startedAtWall?:number }
// web page → background (externally_connectable)
type WebToExt = { t:'PING' } | { t:'VINXA_AUTH', session:{ access_token:string; refresh_token:string; expires_at:number; user:{id:string;email?:string} } } | { t:'OPEN_POPUP_HINT' } | { t:'STOP' } | { t:'PAUSE' } | { t:'RESUME' };
```
Rules: every handler validates with zod, returns `{ok:true,...}|{ok:false,error:SerializedError}`; unknown messages are ignored + logged; `onMessageExternal` checks `sender.origin ∈ ALLOWED_WEB_ORIGINS`.
Background persists the last `RecorderState` in `chrome.storage.session` and re-syncs from the offscreen doc on wake (`PING`).

## 5. Manifest (apps/extension/public/manifest.json template; build script substitutes `__WEB_ORIGIN__` and `key`)
```json
{
  "manifest_version": 3, "name": "Vinxa Live", "version": "0.1.0", "minimum_chrome_version": "116",
  "description": "Bot-free meeting notes: live transcript, speakers, decisions and action items.",
  "key": "__EXTENSION_PUBLIC_KEY__",
  "icons": { "16":"icons/16.png","32":"icons/32.png","48":"icons/48.png","128":"icons/128.png" },
  "action": { "default_title": "Vinxa Live", "default_popup": "popup.html" },
  "background": { "service_worker": "background.js", "type": "module" },
  "permissions": ["tabCapture","offscreen","activeTab","scripting","storage","notifications"],
  "host_permissions": ["https://meet.google.com/*","https://teams.microsoft.com/*","https://teams.live.com/*","https://*.zoom.us/*"],
  "commands": {
    "toggle-recording": { "suggested_key": { "default": "Alt+Shift+R", "mac": "Alt+Shift+R" }, "description": "Start / stop recording" },
    "toggle-pause":     { "suggested_key": { "default": "Alt+Shift+P", "mac": "Alt+Shift+P" }, "description": "Pause / resume" },
    "mark-moment":      { "suggested_key": { "default": "Alt+Shift+M", "mac": "Alt+Shift+M" }, "description": "Mark a moment" }
  },
  "externally_connectable": { "matches": ["__WEB_ORIGIN__/*", "http://localhost:3000/*"] }
}
```
Notes: `externally_connectable` cannot use a public-suffix wildcard like `*.vercel.app` — use the exact deployment origin. The same package loads in Chrome and Edge (both Chromium MV3).
Global hotkeys: `commands` work when the browser has focus. Chrome lets the user set a command's scope to "Global" at `chrome://extensions/shortcuts` (OS-wide while Chrome is running);
Edge's shortcuts page may not offer global scope — document this honestly in Settings; do not promise OS-wide hotkeys on Edge.
`chrome.commands.onCommand` grants `activeTab` for the focused tab, which `tabCapture.getMediaStreamId` needs.

## 6. Environment variables (see docs/09 for how to obtain)
Web (`apps/web/.env.local`): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_EXTENSION_IDS` (comma list),
`NEXT_PUBLIC_ENABLE_SIMULATOR` (0/1), `SUPABASE_SERVICE_ROLE_KEY` (server only), `DEEPGRAM_API_KEY` (server), `GEMINI_API_KEY`, `GEMINI_MODEL`, `GROQ_API_KEY` (optional), `GROQ_MODEL`,
`ALLOWED_EXTENSION_IDS` (comma list), `LOG_LEVEL`. Extension build (`apps/extension/.env`): `VINXA_WEB_ORIGIN`, `VINXA_API_BASE`, `VINXA_SUPABASE_URL`, `VINXA_SUPABASE_ANON_KEY`, `VINXA_EXTENSION_KEY` (public key).
Validate with zod at startup (`env.ts`), fail fast with a readable message.
