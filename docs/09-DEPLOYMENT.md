# 09 · Deployment (all free)

## 1. Topology
Vercel Hobby (Next.js web + API routes) · Supabase Free (DB/Auth/Storage/Realtime) · Deepgram (credit) · Gemini free tier (+ optional Groq) · GitHub (repo, Actions, Releases for the extension zip).

## 2. Accounts & keys — do these TODAY (not build-day time sinks)
1. **Supabase:** new project (region closest to you, e.g. Mumbai/Singapore). Save: Project URL, anon key, service_role key, project ref. Auth → Providers: enable Email (OTP/magic link); Google optional (needs Google Cloud OAuth client — skip if short on time).
   Auth → URL configuration: Site URL = Vercel URL; add Redirect URLs `http://localhost:3000/**` and `https://<app>.vercel.app/**`. Auth → email rate limits are low on the default SMTP — **create 2–3 test accounts early** and keep sessions open for the demo.
2. **Deepgram:** console.deepgram.com → create project → API key with Member (or higher) scope (needed for `auth/grant`). Never put it in the browser.
3. **Gemini:** aistudio.google.com → API key; note the currently free "flash" model id for `GEMINI_MODEL`. Optional **Groq** key + a free Llama/GPT-OSS model id for `GROQ_MODEL`.
4. **Vercel:** import the GitHub repo, Root Directory `apps/web`, enable "Include source files outside of the Root Directory" (monorepo), Framework Next.js; Install Command `pnpm install --frozen-lockfile` at repo root (set in project settings), Build Command `pnpm --filter @vinxa/web build` (or `turbo build --filter=@vinxa/web`).
5. **GitHub:** repo (public, per the brief), Actions enabled.

## 3. Env var matrix
| Var | Where | Secret? |
|---|---|---|
| NEXT_PUBLIC_SUPABASE_URL / _ANON_KEY | web + extension build | no (anon is public by design; RLS protects) |
| NEXT_PUBLIC_APP_URL, NEXT_PUBLIC_EXTENSION_IDS, NEXT_PUBLIC_ENABLE_SIMULATOR | web | no |
| SUPABASE_SERVICE_ROLE_KEY | Vercel (server) | **YES** |
| DEEPGRAM_API_KEY | Vercel (server) | **YES** |
| GEMINI_API_KEY, GEMINI_MODEL, GROQ_API_KEY, GROQ_MODEL | Vercel (server) | **YES** (keys) |
| ALLOWED_EXTENSION_IDS | Vercel | no |
Provide `.env.example` files (no values) for `apps/web` and `apps/extension`; `.gitignore` all `.env*` except examples.

## 4. Database setup
`supabase link --project-ref <ref>` → `supabase db push` (or paste `0001_init.sql` into the SQL editor). Verify: tables exist, RLS enabled, bucket `recordings` private, Realtime enabled on 3 tables.
Smoke test with two users: user A cannot read user B's meeting (docs/08 §5).

## 5. Extension distribution (demo-grade, honest)
- Build `pnpm --filter @vinxa/extension build` → `apps/extension/dist/` → zip as `vinxa-live-extension-vX.Y.Z.zip` → GitHub Release + also served from the web app at `/extension` (put the zip in `apps/web/public/downloads/`).
- Install (Chrome & Edge): open `chrome://extensions` / `edge://extensions` → Developer mode → Load unpacked (unzipped folder). The stable `key` in the manifest gives the SAME extension ID everywhere → set `NEXT_PUBLIC_EXTENSION_IDS`/`ALLOWED_EXTENSION_IDS` to that ID once.
- Generate the key with `node scripts/gen-extension-key.mjs` (prints the base64 public key + the extension ID; keep the private key out of git).
- **Store listings:** Microsoft Edge Add-ons is free to publish but review takes days; Chrome Web Store has a one-time developer fee and review time. Neither will finish by demo day — prepare the listing text/screenshots only if time remains, and tell judges "store submission in progress; sideload for the demo".

## 6. Release checklist
CI green · `/api/health` ok on prod · login works on prod URL · extension points at prod URL (rebuild with prod env) · hotkeys tested on the demo laptop · mic permission page done once on the demo browser profile ·
Supabase project active (not paused) · Deepgram credit visible · `NEXT_PUBLIC_ENABLE_SIMULATOR=1` on a separate preview or on prod for fallback demo.
Back-up plan: keep a pre-recorded 3-min demo video + a local `pnpm dev` ready; simulator mode plays the sample meeting through the *real* pipeline if the room is too noisy.

## 7. Troubleshooting quick table
401 on `/api/stt/token` from extension → CORS/Origin or expired JWT (background must refresh) · WS closes immediately (1008/4xx) → bad param name or token TTL; read Deepgram error body in `Metadata`/close reason ·
No tab audio → capturing before `getMediaStreamId` grant or wrong tab · Mic prompt never shows → offscreen can't prompt; use `permissions.html` · Realtime silent → table not in publication / RLS blocking · Vercel 504 → job > 60 s; split work.
