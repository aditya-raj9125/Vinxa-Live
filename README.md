# Vinxa Live

**Bot-free AI meeting notetaker.** A Chrome/Edge MV3 extension and a Next.js dashboard that capture meeting audio directly in the browser, stream live speaker-labeled transcripts, and generate grounded decisions, action items, and editable meeting notes — without adding a bot to the call.

---

## Core Principles

1. **No bot in the room** — Audio is captured directly from your browser tab and local microphone rather than joining calls as an external guest.
2. **Visible, explicit consent** — Capture starts only after an explicit user action and stored consent record; a pulsing red `REC` toolbar badge, extension dot, floating in-page pill, and dashboard status pill remain visible throughout recording.
3. **Grounded AI outputs** — Every decision, key point, and action item cites real transcript segments. Unmentioned owners and due dates stay `null` instead of being fabricated.
4. **Full ownership & real deletion** — One-click permanent deletion removes audio chunks from Supabase Storage, cascades all Postgres rows, and returns a deletion receipt.

---

## Architecture

### System Topology

```mermaid
flowchart LR
  subgraph Client["Chrome / Edge Browser"]
    EXT["MV3 Extension\nService Worker · Offscreen · Popup · Floating Pill"]
    WEB["Next.js Web App\nDashboard · Live View · Meeting Workspace"]
    CORE["@vinxa/capture-core\nAudioGraph · StreamingTranscriber · SegmentAssembler · Outbox"]
  end

  subgraph Cloud["Serverless & AI Services"]
    API["Next.js Route Handlers\n(Vercel Serverless)"]
    DG_LIVE["Deepgram Nova-3\nLive Streaming WebSocket"]
    DG_REF["Deepgram Nova-3\nPre-recorded Refinement"]
    CF["Cloudflare Workers AI\n@cf/meta/llama-3.1-8b-instruct-fast"]
  end

  SB[("Supabase\nPostgres · Auth · Storage · Realtime")]
  HOOK["External Webhook\nSlack · Jira · Azure DevOps"]

  EXT --- CORE
  WEB --- CORE
  CORE -- "PCM16 16 kHz WebSocket\n(ephemeral Bearer token)" --> DG_LIVE
  CORE -- "RLS segment upserts +\nOpus audio parts" --> SB
  WEB -- "/api/stt/token · jobs · export · share · delete" --> API
  API --> SB
  API --> DG_REF
  API -- "JSON Schema mode" --> CF
  SB -- "Realtime updates\n(meetings · segments · action items)" --> WEB
  API -- "HMAC-SHA256 HTTPS" --> HOOK
```

### Live Recording & Sync Flow

```mermaid
sequenceDiagram
  autonumber
  participant U as User
  participant SW as Extension Service Worker
  participant OFD as Offscreen Doc (capture-core)
  participant API as Next.js API
  participant DG as Deepgram Nova-3
  participant DB as Supabase
  participant WEB as Web Dashboard

  U->>SW: Press Alt+Shift+V or click Start recording
  SW->>U: Prompt participant consent
  U->>SW: Confirm consent
  SW->>DB: rpc create_meeting (meeting + consent_record + "You" speaker)
  SW->>SW: tabCapture.getMediaStreamId(targetTabId)
  SW->>OFD: START {meetingId, streamId, config}
  OFD->>API: POST /api/stt/token (Bearer JWT)
  API-->>OFD: Ephemeral Deepgram token (120 s TTL)
  OFD->>DG: Open WS mic + WS tab (linear16 / 16 kHz)
  loop Every 100 ms frame
    OFD->>DG: PCM16 audio frame (or KeepAlive if paused)
    DG-->>OFD: Interim & final transcript words
    OFD->>SW: STATE / LEVELS / PREVIEW (updates popup & pill)
  end
  OFD->>DB: Batch-upsert final segments (1.5 s) + Outbox fallback
  OFD->>DB: Upload Opus audio part every 5 min (max 50 MB)
  DB-->>WEB: Realtime transcript & status updates
  U->>SW: Press Alt+Shift+V or click Stop
  OFD->>DG: Finalize + CloseStream
  OFD->>DB: Flush outbox & final audio parts
  SW->>DB: Set meeting status = processing
```

### Post-Meeting Processing & Output Pipeline

```mermaid
flowchart LR
  REC["Uploaded Opus Audio Parts\n(Supabase Storage)"] --> REF["1. Refine Job\nDeepgram Nova-3 Diarized Pass"]
  REF --> SWAP["Atomic Swap\nrpc apply_refinement"]
  SWAP --> SUM["2. Summarize Job\nCloudflare Workers AI (JSON Schema)"]
  SUM --> GROUND["Grounding Filter\nMap S-refs to UUIDs · Drop ungrounded items"]
  GROUND --> TITLE["3. Title Job\nAuto-title if title_source = 'auto'"]
  TITLE --> RT["Supabase Postgres + Realtime"]
  RT --> WS["Meeting Workspace\nNotes · Transcript · Ask"]
  RT --> DASH["Home Dashboard\nMeetings · Open Action Items"]
  WS --> EXP["Export MD / PDF (pdf-lib)\n& Public Share (/s/token)"]
```

---

## Features

| Area | Capabilities |
|---|---|
| **Bot-free Capture** | Chrome/Edge MV3 extension (`tabCapture` + offscreen capture that survives popup closes) and browser recorder (`/app/record`) supporting `Tab + Mic` and `Mic only` + Room Mode. |
| **Live Transcription** | Dual-source Deepgram Nova-3 WebSocket streaming (`16 kHz` PCM16), interim partials, speaker labels (`You` vs diarized remote speakers), silence/overlap markers, echo suppression, and IndexedDB offline outbox. |
| **Two-Pass Refinement** | Post-stop pre-recorded Deepgram Nova-3 diarization pass over recorded audio chunks, atomically swapped via `apply_refinement` (with automatic fallback to live segments if insufficient audio). |
| **Grounded AI Notes** | Single-provider **Cloudflare Workers AI** (`@cf/meta/llama-3.1-8b-instruct-fast`) enforcing strict JSON Schema output for Overview, Key Points, Decisions, Action Items, Titles, and Ask-this-meeting Q&A. |
| **Real-Time Workspace & Sync** | Live extension badge (`REC`), red-dot icon, ticking bottom-left floating pill, synced dashboard `"Recording live"` chip, and Supabase Realtime updates across Meeting Notes, Decisions, Titles, and Home Open Action Items without manual refreshes. |
| **Editing, Search & Hand-off** | Tiptap rich-text notes editor with autosave, inline meeting/speaker rename, speaker merge, `⌘K` / `/app/search` Postgres full-text search with `?t=<ms>` jump links, Markdown & `pdf-lib` PDF export, revocable public share links (`/s/[token]`), HMAC-signed webhooks with SSRF guard, and permanent delete with receipt. |

---

## Tech Stack

| Layer | Technology |
|---|---|
| Monorepo | pnpm 9.15.9 workspaces + Turborepo |
| Language | TypeScript 5 (strict mode, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) |
| Web App | Next.js 15 (App Router) · React 19 · Tailwind CSS 3.4 · Radix UI · Tiptap |
| Extension | Chrome/Edge MV3 · Preact · esbuild (`background`, `offscreen`, `popup`, content scripts, AudioWorklet) |
| Database & Realtime | Supabase (PostgreSQL, Auth, Storage, Realtime, RLS, `pg_trgm`) |
| Speech-to-Text | Deepgram Nova-3 (live WebSocket + pre-recorded batch refinement) |
| LLM | Cloudflare Workers AI (`@cf/meta/llama-3.1-8b-instruct-fast`) with structured JSON Schema |
| PDF Export | `pdf-lib` (pure JS, serverless-compatible) |
| Validation & Testing | Zod at every boundary · Vitest |
| Hosting | Vercel (Next.js app & API routes) |

---

## Repository Layout

```text
apps/
  web/                   Next.js dashboard, meeting workspace, share view, and API routes
  extension/             Chrome / Edge MV3 extension + esbuild packager
packages/
  shared/                Errors, logger, Result/retry helpers, Zod schemas, LLM client, DB types
  capture-core/          Shared AudioGraph, AudioWorklet framer, Deepgram client, SegmentAssembler, Outbox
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
- **Chrome or Microsoft Edge** (Chromium 116+) for loading the extension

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
1. Go to **Authentication → Providers** and ensure **Email** authentication is enabled (and Google if desired).
2. Under **Authentication → URL Configuration**, add Redirect URLs:
   - `http://localhost:3000/**`
   - `https://<your-vercel-domain>.vercel.app/**` (for production)

### 3. Generate a Deterministic Extension Key & ID

Run the key generator once from the repository root:

```bash
node scripts/gen-extension-key.mjs
```

Keep the printed:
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

### 5. Configure & Build the Chrome / Edge Extension (`apps/extension`)

Copy `apps/extension/.env.example` to `apps/extension/.env`:

```bash
cp apps/extension/.env.example apps/extension/.env
```

Set the target origin to either local dev (`http://localhost:3000`) or your Vercel URL (`https://<your-app>.vercel.app`):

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

This creates `apps/extension/dist/` (and `apps/extension/vinxa-live-extension-v0.1.0.zip`).

Load it into Chrome or Edge:
1. Open `chrome://extensions` (or `edge://extensions`).
2. Enable **Developer mode**.
3. Click **Load unpacked** and select `apps/extension/dist`.
4. Pin the **Vinxa Live** extension icon to the toolbar.

### 6. Run the Web App Locally

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000), sign in on `/login`, open the extension popup, and click **Sign in to Vinxa Live** to connect the extension session.

---

## Deploying to Vercel

1. Import the GitHub repository into Vercel.
2. Set **Root Directory** to `apps/web` and enable **Include source files outside of the Root Directory** so the pnpm workspace packages resolve.
3. Set **Install Command** to `pnpm install --frozen-lockfile` and **Build Command** to `pnpm --filter @vinxa/web build`.
4. Add all web environment variables from Step 4 in **Vercel Project Settings → Environment Variables**, replacing `NEXT_PUBLIC_APP_URL` with your `https://<app>.vercel.app` origin.
5. Update `apps/extension/.env` so `VINXA_WEB_ORIGIN` and `VINXA_API_BASE` point to your Vercel URL, run `pnpm --filter @vinxa/extension build`, click **Reload** in `chrome://extensions`, and re-authenticate the extension popup.

See [`docs/09-DEPLOYMENT.md`](docs/09-DEPLOYMENT.md) for the complete deployment reference and troubleshooting guide.

---

## Keyboard Shortcuts

| Action | Default Shortcut | Notes |
|---|---|---|
| Start / Stop recording | `Alt+Shift+V` | Works on Google Meet, Microsoft Teams web, and Zoom web |
| Pause / Resume recording | `Alt+Shift+P` | Keeps Deepgram alive while muting capture frames |
| Mark a moment | `Alt+Shift+M` | Drops a timestamped bookmark in the meeting |

Shortcuts can be customized anytime in `chrome://extensions/shortcuts`.

---

## Key Routes

| Route | Purpose |
|---|---|
| `/` | Marketing landing page & install overview |
| `/login` | Sign in (email/password + optional Google OAuth) |
| `/app` | Main workspace: stat tiles, hotkey & live extension sync, recent meetings, synced open action items |
| `/app/record` | Browser-only or shared-tab recording setup + optional sample simulator |
| `/app/meetings/[id]/live` | Live streaming transcript, audio level meters, scratchpad, bookmarks |
| `/app/meetings/[id]` | Notion-style notes editor, AI overview/decisions/action items, speaker tools, Ask, MD/PDF export, Share, Delete |
| `/app/search` | Full-text search across meetings, transcripts, and summaries (`⌘K` / `Ctrl+K`) |
| `/app/settings` | Profile, language, custom vocabulary keyterms, hotkey instructions, webhook configuration |
| `/s/[token]` | Public, read-only (`noindex`) shared meeting view |
| `/extension` | Extension installation guide and zip download |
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
