# Vinxa Live

**Extension-first, bot-free AI meeting notetaker.** A Chrome/Edge MV3 extension paired with a real-time Next.js dashboard that captures meeting tab + microphone audio cleanly inside your browser, streams dual-source transcripts via Deepgram Nova-3, and generates grounded decisions, action items, and editable notes — without a bot joining the call.

---

## Why Extension-First Capture Instead of a Standalone Web Dashboard?

While Vinxa Live also includes a browser recorder fallback (`/app/record`), capturing directly through the **MV3 Extension** is far more reliable for everyday calls:

| Reliability Factor | Traditional Web-Only Recorder | Vinxa Live MV3 Extension |
|---|---|---|
| **Audio source selection** | Must use `getDisplayMedia()` every meeting and manually remember to tick **"Share tab audio"**. | Uses `chrome.tabCapture.getMediaStreamId()` directly on the active Meet/Teams/Zoom tab with a single hotkey (`Alt+Shift+V`) or popup click. |
| **Tab/popup resilience** | Refreshing, closing, or background-throttling the web recorder tab cuts the recording. | Audio capture, `AudioWorklet` framing, and Deepgram WebSockets run in an isolated **MV3 Offscreen Document** (`apps/extension/src/offscreen`), surviving popup closes and tab switches. |
| **Worker sleep recovery** | In-page JS state is lost on reload. | Session state persists in `chrome.storage.session`; on wake, `rehydrateStateOnWake()` pings the offscreen document to restore timers, transcripts, and badges. |
| **Always-visible trust cues** | Easy to forget an app is recording in a background tab. | Renders a red `REC` toolbar badge, red-dot extension icon swap, draggable Shadow DOM in-page pill (`REC mm:ss`), and live dashboard status badge simultaneously. |
| **Call-tab close safety** | Tab navigation silently orphans streams. | Background listeners (`tabs.onRemoved` / `tabs.onUpdated`) flush buffered segments, upload the final audio chunk, mark the meeting `processing`, and notify the user. |
| **Offline resilience** | Network drops can lose utterances. | `@vinxa/capture-core` buffers finalized segments in an **IndexedDB Outbox** and drains them automatically on reconnect while showing `unsynced` counts. |

---

## Architecture

### Extension Internals & Real-Time Dashboard Sync

The Chrome/Edge extension separates **UI surfaces**, **lifecycle orchestration**, and **audio/STT processing** across three isolated MV3 contexts, synchronized two-way with the Next.js dashboard:

```mermaid
flowchart TB
  subgraph MeetingTab["Active Meeting Tab (Meet · Teams · Zoom Web)"]
    PILL["Shadow DOM Floating Pill\n(REC mm:ss · Pause · Stop)"]
    CONSENT["Consent Countdown Overlay\n(Alt+Shift+V · Esc cancels)"]
  end

  subgraph ExtCore["Chrome / Edge MV3 Extension"]
    POP["Popup UI (Preact)\nMode · Consent · Live Levels · Reset"]
    SW["Background Service Worker\nState (chrome.storage.session) · Badge/Icon · Auth · Tab Listeners"]
    OFD["Offscreen Document (@vinxa/capture-core)\n16kHz AudioWorklet · 48kHz Playback · Deepgram WS · Outbox"]

    POP <-- "UiToBg (START/STOP/PAUSE/RESET_IDLE)" --> SW
    PILL <-- "STATE / STOPPED / STOP / PAUSE" --> SW
    CONSENT --> SW
    SW <-- "BgToOff / OffToBg (START/NEED_TOKEN/STATE/LEVELS)" --> OFD
  end

  subgraph WebApp["Next.js Web Dashboard & Serverless API (Vercel)"]
    DASH["Dashboard & Meeting Workspace\nExtensionStatusChip · RecentMeetings · OpenActions · Notes"]
    API["Next.js API Routes\n/api/stt/token · refine · summarize · export · share · delete"]
    DASH --> API
  end

  subgraph Cloud["Cloud & Realtime Services"]
    SB[("Supabase\nPostgres · Auth · Storage · Realtime")]
    DG["Deepgram Nova-3\nLive WS + Pre-recorded Refinement"]
    CF["Cloudflare Workers AI\n@cf/meta/llama-3.1-8b-instruct-fast"]
  end

  DASH <-- "externally_connectable (PING phase/meetingId · VINXA_AUTH · STOP/PAUSE)" --> SW
  OFD -- "PCM16 16 kHz WebSocket\n(120 s Bearer token)" --> DG
  OFD -- "RLS segment upserts (1.5 s batch)\n+ Opus audio parts (≤ 5 min)" --> SB
  API --> SB
  API --> DG
  API -- "Strict JSON Schema" --> CF
  SB -- "Supabase Realtime\n(meetings · segments · summaries · action_items)" --> DASH
```

### Live Recording & Cross-Device Sync Sequence

```mermaid
sequenceDiagram
  autonumber
  participant U as User
  participant SW as Extension Service Worker
  participant OFD as Offscreen Doc (capture-core)
  participant API as Next.js API
  participant DG as Deepgram Nova-3
  participant DB as Supabase
  participant WEB as Web Dashboard (Any Device)

  U->>SW: Press Alt+Shift+V or click Start in Popup
  SW->>U: Prompt consent / 3 s countdown overlay
  U->>SW: Confirm consent
  SW->>DB: rpc create_meeting (meeting + consent_record + "You" speaker)
  SW->>SW: tabCapture.getMediaStreamId(targetTabId) + swap to red REC badge/icon
  SW->>OFD: START {meetingId, streamId, config}
  OFD->>API: POST /api/stt/token (Bearer JWT via SW)
  API-->>OFD: Ephemeral Deepgram token (120 s TTL)
  OFD->>DG: Open WS mic ("You") + WS tab (diarized remote speakers)
  loop Every 100 ms audio frame
    OFD->>DG: PCM16 frame (or KeepAlive when paused)
    DG-->>OFD: Interim & final words
    OFD->>SW: STATE / LEVELS / PREVIEW (updates Popup & bottom-left Pill)
  end
  OFD->>DB: Batch-upsert finalized segments (1.5 s) + IndexedDB Outbox
  OFD->>DB: Upload Opus audio parts (≤ 50 MB)
  DB-->>WEB: Realtime transcript, stats, and recording status
  WEB-->>SW: PING polls live {phase, meetingId} & can send STOP/PAUSE/RESUME
  U->>SW: Stop (Alt+Shift+V, Pill, Popup, or Dashboard)
  OFD->>DG: Finalize + CloseStream
  OFD->>DB: Flush Outbox + final audio parts
  SW->>DB: Set meeting status = processing
  Note over U,SW: Clicking "Open meeting" or "Start new meeting" resets popup to idle
```

### Post-Meeting AI & Export Pipeline

```mermaid
flowchart LR
  REC["Opus Audio Chunks\n(Supabase Storage)"] --> REF["1. Refine Job\nDeepgram Nova-3 Diarized Pass"]
  REF --> SWAP["Atomic Swap\nrpc apply_refinement"]
  SWAP --> SUM["2. Summarize Job\nCloudflare Workers AI (JSON Schema)"]
  SUM --> GROUND["Citation Grounding\nMap S-refs to UUIDs · Drop ungrounded items"]
  GROUND --> TITLE["3. Title Job\nAuto-title if title_source = 'auto'"]
  TITLE --> RT["Supabase Postgres + Realtime"]
  RT --> WS["Meeting Workspace\nNotes · Transcript · Ask"]
  RT --> DASH["Home Dashboard\nStats · Meetings · Open Action Items"]
  WS --> EXP["Export MD / PDF (pdf-lib)\n& Public Share (/s/token)"]
```

---

## Core Principles

1. **Extension-first, zero-bot capture** — Captures your active browser tab and microphone locally with no virtual participant joining calls.
2. **Visible, explicit consent** — Capture starts only after an explicit user action and stored consent record (`consent_records`), accompanied by a red `REC` toolbar badge, red-dot icon, floating in-page timer pill, and live dashboard indicator.
3. **Grounded AI outputs** — Every decision, key point, and action item links to real transcript segment IDs. Unmentioned owners and due dates stay `null`.
4. **Full ownership & real deletion** — One-click permanent deletion removes Storage audio files first, cascades all Postgres rows, and records a deletion receipt.

---

## Features

| Area | Capabilities |
|---|---|
| **MV3 Extension Capture** | `tabCapture` + isolated offscreen capture surviving popup closes, clean cream/dark UI matching the dashboard, auto-reset from saved state (`Open meeting` / `Start new meeting`), draggable Shadow DOM pill with live ticking timer, red `REC` badge/icon, and hotkeys (`Alt+Shift+V`, `Alt+Shift+P`, `Alt+Shift+M`). |
| **Extension ↔ Dashboard Sync** | Two-way sync via `externally_connectable` (`VINXA_AUTH`, `PING` with live `{ phase, meetingId }`, remote `STOP`/`PAUSE`/`RESUME`) so the dashboard header and hotkey bar reflect active extension recording in real time. |
| **Live Transcription** | Dual-source Deepgram Nova-3 WebSocket streaming (`16 kHz` PCM16), interim partials, `You` vs diarized remote speaker attribution, silence/overlap markers, Jaccard echo suppression, and IndexedDB offline outbox. |
| **Two-Pass Refinement** | Post-stop pre-recorded Deepgram Nova-3 pass over recorded audio parts atomically swapped via `apply_refinement` (preserving live segments if refinement fails). |
| **Grounded AI Notes** | **Cloudflare Workers AI** (`@cf/meta/llama-3.1-8b-instruct-fast`) using strict `json_schema` mode for Overview, Key Points, Decisions, Action Items, auto-titles, and Ask-this-meeting Q&A. |
| **Cross-Device Realtime UI** | Supabase Realtime subscriptions keep Meeting Notes, Summaries, Titles, Dashboard Stats, Recent Meetings, and Home Open Action Items updated automatically across devices without refreshing. |
| **Editing, Export & Sharing** | Tiptap rich-text notes editor with autosave, inline meeting/speaker rename, speaker merge, `⌘K` / `/app/search` Postgres full-text search with `?t=<ms>` timestamp links, Markdown & `pdf-lib` PDF export, revocable `/s/[token]` share pages, HMAC webhooks with SSRF guard, and permanent delete with receipt. |

---

## Tech Stack

| Layer | Technology |
|---|---|
| Monorepo | pnpm 9.15.9 workspaces + Turborepo |
| Language | TypeScript 5 (strict mode, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) |
| Extension | Chrome/Edge MV3 · Preact · esbuild (`background`, `offscreen`, `popup`, content scripts, AudioWorklet) |
| Web App | Next.js 15 (App Router) · React 19 · Tailwind CSS 3.4 · Radix UI · Tiptap |
| Database & Realtime | Supabase (PostgreSQL, Auth, Storage, Realtime, RLS, `pg_trgm`) |
| Speech-to-Text | Deepgram Nova-3 (live WebSocket + pre-recorded batch refinement) |
| LLM | Cloudflare Workers AI (`@cf/meta/llama-3.1-8b-instruct-fast`) with structured JSON Schema |
| PDF Export | `pdf-lib` (pure JS, serverless-compatible) |
| Validation & Testing | Zod at every boundary · Vitest |
| Hosting | Vercel (Next.js app & serverless API routes) |

---

## Repository Layout

```text
apps/
  extension/             Chrome / Edge MV3 extension (service worker, offscreen, popup, pill) + esbuild packager
  web/                   Next.js dashboard, live/meeting workspaces, share view, and API routes
packages/
  capture-core/          Shared AudioGraph, AudioWorklet framer, Deepgram client, SegmentAssembler, Outbox
  shared/                Errors, logger, Result/retry helpers, Zod schemas, LLM client, DB types
  ui/                    Design tokens (light & dark themes) and reusable UI components
  config/                Shared TypeScript, ESLint, and Tailwind presets
supabase/
  migrations/            Postgres schema, RLS policies, RPCs, Storage bucket, Realtime publication
  tests/                 Two-user RLS isolation check procedure
scripts/                 Key generation (`gen-extension-key.mjs`) and STT evaluation (`stt-eval`)
docs/                    Product, architecture, database, capture, AI, UI, contracts, standards, deployment
```

---

## Getting Started (Local Setup)

### Prerequisites

- **Node.js 22+** (matches `.nvmrc`)
- **pnpm 9** (`corepack enable` if not installed)
- **Supabase project**
- **Deepgram API key** with **Member** scope (required for ephemeral `/v1/auth/grant` tokens)
- **Cloudflare Account ID & Workers AI API Token**
- **Chrome or Microsoft Edge** (Chromium 116+)

### 1. Install Dependencies

```bash
pnpm install
```

### 2. Apply the Supabase Database Schema

Run [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql) in the **Supabase SQL Editor**, or push via Supabase CLI:

```bash
supabase link --project-ref <your-project-ref>
supabase db push
```

In the Supabase Dashboard:
1. Under **Authentication → Providers**, enable **Email** authentication (and Google if desired).
2. Under **Authentication → URL Configuration**, add Redirect URLs:
   - `http://localhost:3000/**`
   - `https://<your-vercel-domain>.vercel.app/**` (for production)

### 3. Generate a Deterministic Extension Key & ID

Run the key generator once from the repository root:

```bash
node scripts/gen-extension-key.mjs
```

Save the printed:
- **Public key** (`VINXA_EXTENSION_KEY`)
- **32-character Extension ID** (used in `NEXT_PUBLIC_EXTENSION_IDS` and `ALLOWED_EXTENSION_IDS`)

### 4. Configure Web Environment (`apps/web/.env.local`)

Copy the example file:

```bash
cp apps/web/.env.example apps/web/.env.local
```

Fill in `apps/web/.env.local`:

```env
# Public (exposed to browser)
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<supabase-anon-key>
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_EXTENSION_IDS=<32-char-extension-id>
NEXT_PUBLIC_ENABLE_SIMULATOR=0
NEXT_PUBLIC_ENABLE_GOOGLE=0

# Server-only secrets
SUPABASE_SERVICE_ROLE_KEY=<supabase-service-role-key>
DEEPGRAM_API_KEY=<deepgram-member-scope-key>
CLOUDFLARE_ACCOUNT_ID=<cloudflare-account-id>
CLOUDFLARE_API_TOKEN=<cloudflare-workers-ai-token>
CLOUDFLARE_MODEL=@cf/meta/llama-3.1-8b-instruct-fast
ALLOWED_EXTENSION_IDS=<32-char-extension-id>
LOG_LEVEL=info
```

### 5. Configure, Build & Load the Extension (`apps/extension`)

Copy `apps/extension/.env.example` to `apps/extension/.env`:

```bash
cp apps/extension/.env.example apps/extension/.env
```

Point it to your local server (`http://localhost:3000`) or deployed Vercel app (`https://<your-app>.vercel.app`):

```env
VINXA_WEB_ORIGIN=http://localhost:3000
VINXA_API_BASE=http://localhost:3000
VINXA_SUPABASE_URL=https://<project-ref>.supabase.co
VINXA_SUPABASE_ANON_KEY=<supabase-anon-key>
VINXA_EXTENSION_KEY=<base64-public-key-from-step-3>
```

Build the extension bundle:

```bash
pnpm --filter @vinxa/extension build
```

This outputs `apps/extension/dist/` and packages `apps/extension/vinxa-live-extension-v0.1.0.zip`.

Load it into Chrome or Edge:
1. Open `chrome://extensions` (or `edge://extensions`).
2. Enable **Developer mode**.
3. Click **Load unpacked** and select `apps/extension/dist`.
4. Pin **Vinxa Live** to the browser toolbar.

### 6. Start the Web App & Connect the Extension

```bash
pnpm dev
```

1. Open [http://localhost:3000](http://localhost:3000) and sign in on `/login`.
2. Click the **Vinxa Live** extension icon → **Sign in to Vinxa Live** to bridge your session into the extension.
3. Verify the dashboard header displays **`Extension connected · v0.1.0`**.

---

## Deploying to Vercel

1. Import the GitHub repository into Vercel.
2. Set **Root Directory** to `apps/web` and enable **Include source files outside of the Root Directory** so the pnpm workspace packages resolve.
3. Set **Install Command** to `pnpm install --frozen-lockfile` and **Build Command** to `pnpm --filter @vinxa/web build`.
4. Add all web environment variables from Step 4 in **Vercel Project Settings → Environment Variables**, setting `NEXT_PUBLIC_APP_URL` to your `https://<app>.vercel.app` origin.
5. Update `apps/extension/.env` so `VINXA_WEB_ORIGIN` and `VINXA_API_BASE` point to your Vercel URL, run `pnpm --filter @vinxa/extension build`, click **Reload** in `chrome://extensions`, and sign in from the extension popup once to link the production session.

See [`docs/09-DEPLOYMENT.md`](docs/09-DEPLOYMENT.md) for the complete deployment reference and troubleshooting guide.

---

## Keyboard Shortcuts

| Action | Default Shortcut | Notes |
|---|---|---|
| Start / Stop recording | `Alt+Shift+V` | Works on Google Meet, Microsoft Teams web, and Zoom web |
| Pause / Resume recording | `Alt+Shift+P` | Sends Deepgram `KeepAlive` while muting capture frames |
| Mark a moment | `Alt+Shift+M` | Drops a timestamped bookmark in the meeting |

Shortcuts can be remapped anytime in `chrome://extensions/shortcuts`.

---

## Key Routes

| Route | Purpose |
|---|---|
| `/` | Marketing landing page & install overview |
| `/login` | Sign in (email/password + optional Google OAuth) |
| `/app` | Main workspace: synced stat tiles, hotkey & live extension sync, recent meetings, synced open action items |
| `/app/record` | Browser-only or shared-tab recording setup + optional sample simulator |
| `/app/meetings/[id]/live` | Live streaming transcript, audio level meters, scratchpad, bookmarks |
| `/app/meetings/[id]` | Notion-style notes editor, AI overview/decisions/action items, speaker tools, Ask, MD/PDF export, Share, Delete |
| `/app/search` | Full-text search across meetings, transcripts, and summaries (`⌘K` / `Ctrl+K`) |
| `/app/settings` | Profile, language, custom vocabulary keyterms, hotkey instructions, webhook configuration |
| `/s/[token]` | Public, read-only (`noindex`) shared meeting view |
| `/extension` | Extension installation guide |
| `/extension/connect` | Auth bridge linking the web session into the MV3 extension |
| `/privacy` | Privacy, consent, data retention, and deletion disclosure |

---

## Database & Security

- **Strict RLS on all tables**: Every query verifies `meetings.owner_id = auth.uid()` (and child tables derive access via parent meeting ownership). Storage objects under `recordings/{user_id}/{meeting_id}/` are owner-scoped.
- **Verify two-user isolation**:
  ```bash
  cd apps/web
  node --import tsx scripts/check-db.ts --create-users
  node --import tsx scripts/check-db.ts
  ```
  See [`supabase/tests/rls-check.md`](supabase/tests/rls-check.md).
- **Idempotent writes**: `unique(meeting_id, source, pass, seq)` guarantees safe retries and offline outbox flushing without duplicate segments.
- **Permanent deletion**: Storage objects are deleted first; only upon confirmed storage deletion does `rpc delete_meeting_rows` cascade Postgres rows and persist a `deletion_receipts` record.

---

## Scripts

| Command | Description |
|---|---|
| `pnpm dev` | Start Next.js dev server and workspace watchers |
| `pnpm build` | Build all packages and apps |
| `pnpm --filter @vinxa/extension build` | Bundle MV3 extension (`apps/extension/dist` + `.zip`) |
| `pnpm -r typecheck` | Run strict TypeScript checking across all workspaces |
| `pnpm -r lint` | Run ESLint across all workspaces |
| `pnpm -r run test` | Run all Vitest unit test suites |
| `pnpm --filter @vinxa/shared test:coverage` | Run `@vinxa/shared` tests with coverage |
| `pnpm format` | Format codebase with Prettier |

---

## Documentation

| Document | Contents |
|---|---|
| [`docs/01-PRD.md`](docs/01-PRD.md) | Product requirements, principles, non-goals, functional specs |
| [`docs/02-ARCHITECTURE.md`](docs/02-ARCHITECTURE.md) | System topology, ADRs, sequence diagrams, security overview |
| [`docs/03-DATABASE.md`](docs/03-DATABASE.md) | Entity-relationship diagram, RLS design, tables, deletion flow |
| [`docs/04-TRANSCRIPTION.md`](docs/04-TRANSCRIPTION.md) | Capture pipeline, AudioWorklet framing, Deepgram Nova-3, echo suppression, refinement |
| [`docs/05-AI-NOTES.md`](docs/05-AI-NOTES.md) | Cloudflare Workers AI JSON Schema pipeline, grounding, chunking, Ask, webhooks |
| [`docs/06-DESIGN-SYSTEM.md`](docs/06-DESIGN-SYSTEM.md) | Theme tokens, typography, web screens, extension popup & floating pill |
| [`docs/07-CONTRACTS.md`](docs/07-CONTRACTS.md) | Error codes, API handlers, Zod schemas, extension protocol, MV3 manifest |
| [`docs/08-ENGINEERING-STANDARDS.md`](docs/08-ENGINEERING-STANDARDS.md) | Error boundaries, logging/redaction, TypeScript/ESLint standards |
| [`docs/09-DEPLOYMENT.md`](docs/09-DEPLOYMENT.md) | Supabase, Deepgram, Cloudflare, Vercel, extension packaging & troubleshooting |

---

## Contributing

- Follow Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`, etc.).
- Keep TypeScript strict (no `any`, no `@ts-ignore`) and validate external inputs with Zod.
- Guard every I/O boundary with `AppError` and avoid logging transcript text, audio, tokens, emails, or keys.
- Run `pnpm -r typecheck && pnpm -r lint && pnpm -r run test` before submitting changes.

## License

All rights reserved by the authors.
