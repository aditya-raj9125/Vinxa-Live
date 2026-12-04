# 09 · Deployment & Operations Guide

## 1. Infrastructure Topology

- **Web & Serverless API**: Vercel (`apps/web`, Node.js 22+)
- **Database, Auth, Storage & Realtime**: Supabase (PostgreSQL + `recordings` bucket + Realtime)
- **Live & Pre-recorded Speech-to-Text**: Deepgram Nova-3
- **LLM Summarization, Q&A & Titling**: Cloudflare Workers AI (`@cf/meta/llama-3.1-8b-instruct-fast`)
- **Browser Capture**: Chrome / Edge MV3 Extension (`apps/extension`)

---

## 2. External Service Setup

1. **Supabase**:
   - Create a project in the region closest to your users.
   - Apply [`supabase/migrations/0001_init.sql`](../supabase/migrations/0001_init.sql) via `supabase db push` or the SQL Editor.
   - Confirm tables exist, RLS is enabled on all tables, the private `recordings` Storage bucket exists, and `supabase_realtime` publication includes `transcript_segments`, `meetings`, and `meeting_events`.
   - Under **Authentication → URL Configuration**, set **Site URL** to your production origin (e.g. `https://<app>.vercel.app`) and add redirect URLs `http://localhost:3000/**` and `https://<app>.vercel.app/**`.
   - Verify RLS isolation using [`supabase/tests/rls-check.md`](../supabase/tests/rls-check.md).

2. **Deepgram**:
   - Create an API key with **Member** scope (required for `/v1/auth/grant` temporary streaming tokens).

3. **Cloudflare Workers AI**:
   - Locate your **Cloudflare Account ID** and generate a Workers AI **API Token**.
   - Set `CLOUDFLARE_MODEL=@cf/meta/llama-3.1-8b-instruct-fast`.

4. **Vercel**:
   - Import the repository with Root Directory `apps/web` (enable **Include source files outside of the Root Directory** for the pnpm workspace).
   - Install Command: `pnpm install --frozen-lockfile`
   - Build Command: `pnpm --filter @vinxa/web build`
   - Add all server and public environment variables (see below) in **Project Settings → Environment Variables**.

---

## 3. Environment Variable Matrix

| Variable | Target | Secret? | Description |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Web + Extension build | No | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Web + Extension build | No | Supabase anonymous key (RLS enforces row ownership) |
| `NEXT_PUBLIC_APP_URL` | Web | No | Canonical app origin (`http://localhost:3000` or Vercel URL) |
| `NEXT_PUBLIC_EXTENSION_IDS` | Web | No | Comma-separated allowed extension IDs |
| `NEXT_PUBLIC_ENABLE_SIMULATOR` | Web | No | `1` enables `/dev/seed` and simulator button |
| `NEXT_PUBLIC_ENABLE_GOOGLE` | Web | No | `1` enables Google OAuth button on `/login` |
| `SUPABASE_SERVICE_ROLE_KEY` | Web server | **Yes** | Health checks, storage cleanup on delete, admin test scripts |
| `DEEPGRAM_API_KEY` | Web server | **Yes** | Ephemeral streaming tokens & pre-recorded batch refinement |
| `CLOUDFLARE_ACCOUNT_ID` | Web server | **Yes** | Cloudflare account ID for Workers AI |
| `CLOUDFLARE_API_TOKEN` | Web server | **Yes** | Cloudflare Workers AI Bearer token |
| `CLOUDFLARE_MODEL` | Web server | No | Model ID (defaults to `@cf/meta/llama-3.1-8b-instruct-fast`) |
| `ALLOWED_EXTENSION_IDS` | Web server | No | CORS origin allowlist (`chrome-extension://<id>`) for `/api/stt/token` |
| `LOG_LEVEL` | Web server | No | `debug` \| `info` \| `warn` \| `error` |
| `VINXA_WEB_ORIGIN` | Extension build | No | Target web dashboard origin |
| `VINXA_API_BASE` | Extension build | No | Target API base URL |
| `VINXA_SUPABASE_URL` | Extension build | No | Matches `NEXT_PUBLIC_SUPABASE_URL` |
| `VINXA_SUPABASE_ANON_KEY` | Extension build | No | Matches `NEXT_PUBLIC_SUPABASE_ANON_KEY` |
| `VINXA_EXTENSION_KEY` | Extension build | No | Manifest public key (keeps extension ID deterministic) |

---

## 4. Building & Loading the Extension

1. Generate a deterministic manifest key once (if not already set):
   ```bash
   node scripts/gen-extension-key.mjs
   ```
   Copy the base64 public key into `VINXA_EXTENSION_KEY` in `apps/extension/.env` and add the resulting extension ID to `NEXT_PUBLIC_EXTENSION_IDS` and `ALLOWED_EXTENSION_IDS` on the web app.
2. Build the extension:
   ```bash
   pnpm --filter @vinxa/extension build
   ```
   Outputs `apps/extension/dist/` and `apps/extension/vinxa-live-extension-v0.1.0.zip`.
3. In Chrome or Edge, open `chrome://extensions` (or `edge://extensions`), enable **Developer mode**, click **Load unpacked**, and select `apps/extension/dist`.
4. After updating extension env vars or rebuilding, click **Reload** on the extension card and re-connect via the extension popup (**Sign in to Vinxa Live**) if pointed at a new web origin.

---

## 5. Troubleshooting

| Symptom | Likely Cause | Fix |
|---|---|---|
| `401` on `/api/stt/token` from extension | Extension ID not in `ALLOWED_EXTENSION_IDS`, or extension pointing at wrong origin | Verify `ALLOWED_EXTENSION_IDS` in Vercel/`.env.local` and rebuild extension with matching `VINXA_API_BASE`. |
| Extension popup still shows localhost or old UI | Unpacked build wasn't rebuilt/reloaded | Run `pnpm --filter @vinxa/extension build` and click **Reload** in `chrome://extensions`. |
| Summarization returns `502` / invalid format | Missing Cloudflare credentials or schema mismatch | Verify `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, and `CLOUDFLARE_MODEL=@cf/meta/llama-3.1-8b-instruct-fast` in Vercel env vars and redeploy. |
| Dashboard shows `Extension not connected` | Origin mismatch in `manifest.json` `externally_connectable` or ID missing in `NEXT_PUBLIC_EXTENSION_IDS` | Ensure `VINXA_WEB_ORIGIN` matches the deployed URL (no wildcards) and `NEXT_PUBLIC_EXTENSION_IDS` contains your extension ID. |
