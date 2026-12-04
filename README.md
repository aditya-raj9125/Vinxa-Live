# Vinxa Live

**Bot-free AI meeting notetaker.** A Chrome/Edge extension and a Next.js dashboard that capture
meeting audio in the browser, transcribe it live, and turn it into grounded decisions and action
items — without a bot joining the call.

> **Project status — Phases 1–4 implemented (all automated gates green).** The monorepo, Supabase RLS data layer,
> capture-core + Deepgram Nova-3 streaming, MV3 Chrome/Edge extension, two-pass refinement, grounded AI notes,
> Notion-style meeting workspace, search, MD/PDF export, share links, and permanent delete are built and verified.
> See [`docs/PROGRESS.md`](docs/PROGRESS.md) for the verified gate ledger and pending manual browser/audio QA.

---

## Why

Priya is an engineering manager with 5–7 Meet/Teams/Zoom-web calls a day. When a call ends, the
next one starts in two minutes. She needs notes she can trust *now* — but typing means missing the
conversation, and bot notetakers feel awkward in front of clients.

Vinxa Live is built around three constraints:

1. **No bot in the room** — audio is captured by the browser, not a participant.
2. **Visible consent** — recording never starts without an explicit action and a stored consent
   record; a REC pill and toolbar badge stay visible.
3. **Grounded notes** — every decision and action item cites real transcript segments. Unknown
   owners and dates stay empty instead of being invented.

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Chrome / Edge"]
    EXT["Extension (MV3)\ntab = microphone capture"]
    WEB["Next.js dashboard\nrecorder · meetings · settings"]
    CORE["@vinxa/capture-core\naudio graph · STT · segments · outbox"]
  end

  EXT --- CORE
  WEB --- CORE
  CORE -- "PCM16 16 kHz, ephemeral token" --> DG["Deepgram Nova-3"]
  CORE -- "segments (RLS upsert)" --> SB[("Supabase\nPostgres · Auth · Storage · Realtime")]
  WEB -- "/api/*" --> API["Next.js route handlers"]
  API --> SB
  API --> LLM["Gemini / Groq"]
```

Two independent audio sources are transcribed separately: the microphone ("You") and the meeting
tab (remote speakers, diarised). A sample-counter clock keeps audio and transcript aligned.

## Features

| Area | Status |
|---|---|
| Email magic-link auth, protected dashboard | ✅ Phase 1 |
| Dual-theme design system (dark default + light) | ✅ Phase 1 |
| Dashboard, rename/delete shell, settings, privacy page | ✅ Phase 1 |
| Supabase schema, RLS, RPCs, storage policy | ✅ Phase 1 |
| Typed API wrapper, rate limiting, client error intake | ✅ Phase 1 |
| Browser recorder + live transcript (≤2 s) | Phase 2 |
| Chrome/Edge MV3 extension, hotkeys, consent countdown | Phase 3 |
| Refined transcript, grounded AI notes, search, export, share, permanent delete | Phase 4 |

## Tech stack

| Layer | Choice |
|---|---|
| Monorepo | pnpm 9.15.9 workspaces + Turborepo |
| Language | TypeScript 5 (strict, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) |
| Web | Next.js 15 (App Router) · React 19 · Tailwind CSS 3.4 · Radix/shadcn-style components |
| Backend | Supabase (Postgres, Auth, Storage, Realtime) |
| Validation | zod at every boundary |
| Tests | Vitest |
| STT / LLM | Deepgram Nova-3 · Cloudflare Workers AI (`@cf/meta/llama-3.1-8b-instruct-fast`) |
| Hosting | Vercel (free tier) |

## Repository layout

```
apps/web                 Next.js dashboard + API route handlers
apps/extension           Chrome/Edge MV3 extension (phase 3)
packages/shared          errors, logger, Result, retry, time, env, zod schemas, DB types
packages/ui              design tokens + accessible component kit
packages/config          shared tsconfig, ESLint flat config, Tailwind preset
packages/capture-core    audio graph + transcription pipeline (phase 2)
supabase/migrations      schema, RLS, RPCs, storage, realtime
supabase/tests           two-user RLS verification checklist
docs                     PRD, architecture, database, transcription, design, contracts, progress
```

## Getting started

### Prerequisites

- Node.js 22+ (matches `.nvmrc`; Supabase JS requires ≥22)
- pnpm 9 (`corepack enable` if needed)
- A Supabase project

### 1. Install

```bash
pnpm install
```

### 2. Configure

```bash
cp apps/web/.env.example apps/web/.env.local
```

Fill in at minimum:

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### 3. Apply the database schema

In the Supabase SQL editor, run [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql).
Alternatively:

```bash
supabase link --project-ref <ref>
supabase db push
```

Enable **Email** auth and add redirect URLs `http://localhost:3000/**`.

### 4. Run

```bash
pnpm dev
```

Open <http://localhost:3000>. Sign in with a magic link, or generate one from
Supabase → Authentication → Users.

### Key routes

| Route | Purpose |
|---|---|
| `/` | Landing page |
| `/login` | Email magic-link sign in |
| `/app` | Dashboard (protected by middleware) |
| `/app/settings` | Language, glossary, quick start, theme |
| `/app/welcome` | Onboarding shell |
| `/app/record` | Recorder placeholder (phase 2) |
| `/privacy` | Privacy & consent note |
| `/dev/kitchen-sink` | Component gallery (development only) |
| `/dev/seed` | Sample meetings (`NEXT_PUBLIC_ENABLE_SIMULATOR=1`) |

## Environment variables

| Variable | Scope | Secret | Purpose |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | web | no | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | web | no | anon key (RLS protects data) |
| `NEXT_PUBLIC_APP_URL` | web | no | canonical origin for auth redirects |
| `NEXT_PUBLIC_ENABLE_SIMULATOR` | web | no | `1` enables `/dev/seed` |
| `NEXT_PUBLIC_ENABLE_GOOGLE` | web | no | `1` shows Google sign in |
| `SUPABASE_SERVICE_ROLE_KEY` | server | **yes** | health check, test-user creation, deletion |
| `DEEPGRAM_API_KEY` | server | **yes** | ephemeral STT tokens (phase 2) |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | server | **yes** | notes generation (phase 4) |
| `GROQ_API_KEY` / `GROQ_MODEL` | server | **yes** | LLM fallback (phase 4) |
| `ALLOWED_EXTENSION_IDS` | server | no | CORS allowlist for the STT token route |
| `LOG_LEVEL` | server | no | `debug` \| `info` \| `warn` \| `error` |

Only `NEXT_PUBLIC_*` values reach the browser. The service-role key is guarded by `server-only`
and must never be imported into a client component.

## Database & security

- **RLS on every table.** Meetings are owned by `owner_id = auth.uid()`; child-table policies
  check the parent meeting's owner. Storage objects live under `{user_id}/{meeting_id}/`.
- **Idempotent ingestion.** `unique(meeting_id, source, pass, seq)` lets clients upsert safely
  through retries and an offline outbox.
- **Two-pass transcript.** Live segments and the refined pass share one table; `apply_refinement`
  swaps them atomically.
- **Permanent deletion.** The API removes storage objects first, then `delete_meeting_rows` cascades
  rows and writes a receipt. No silent soft-delete.
- **Consent records.** Every meeting stores the consent version, method and whether the
  announcement was copied.

Verify isolation with two users:

```bash
cd apps/web
node --import tsx scripts/check-db.ts                 # expects RLS CHECK PASSED
node --import tsx scripts/check-db.ts --create-users  # create the two test users first
```

See [`supabase/tests/rls-check.md`](supabase/tests/rls-check.md) for the manual procedure.

## Scripts

| Command | What it does |
|---|---|
| `pnpm dev` | Next dev server + workspace watchers |
| `pnpm build` | Build every package/app |
| `pnpm -r typecheck` | Strict TypeScript across the workspace |
| `pnpm -r lint` | ESLint flat config across the workspace |
| `pnpm -r run test` | Vitest unit tests |
| `pnpm --filter @vinxa/web build` | Production build of the web app |
| `pnpm --filter @vinxa/shared test:coverage` | Coverage for errors/retry/time |
| `pnpm format` | Prettier |

CI (`.github/workflows/ci.yml`) runs install → typecheck → lint → tests → web build.

## Privacy & consent

No audio is captured in the current build. When recording lands: consent is required before
capture, the REC indicator is always visible, participants are told, and deletion is permanent with
a receipt. Providers: Deepgram (transcription), Gemini/Groq (notes), Supabase (storage). Full note:
[`/privacy`](apps/web/app/privacy/page.tsx).

## Roadmap

1. **Phase 2** — capture-core, Deepgram streaming, web recorder, live workspace, outbox, latency eval.
2. **Phase 3** — MV3 extension: tab + mic capture, hotkeys, consent countdown, toolbar pill/badge.
3. **Phase 4** — refinement, grounded notes, Notion-style doc, search, export, sharing, permanent delete.

## Contributing

- Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, …).
- Strict TypeScript: no `any`, no `@ts-ignore`, zod at every boundary.
- Every I/O boundary returns a typed `AppError`; no empty catches; no `console.log` in app code.
- Run `pnpm -r typecheck && pnpm -r lint && pnpm -r run test` before opening a PR.

## License

Hackathon project — all rights reserved by the authors.
