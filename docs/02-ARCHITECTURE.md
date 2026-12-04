# 02 · System Architecture — Vinxa Live

## 1. High-Level Topology

Vinxa Live uses a **serverless-first** architecture: audio streaming flows directly from the browser/extension to Deepgram over WebSockets using short-lived ephemeral tokens, while durable transcript segments and audio chunks are persisted directly to Supabase via Row-Level Security (RLS).

```mermaid
flowchart LR
  subgraph Browser["Chrome / Edge Client"]
    EXT["MV3 Extension\nService Worker · Offscreen · Popup · Pill"]
    WEB["Next.js Web App\nDashboard · Live View · Meeting Workspace"]
    CORE["@vinxa/capture-core\nAudioGraph · StreamingTranscriber · SegmentAssembler · Outbox"]
  end

  EXT --- CORE
  WEB --- CORE

  CORE -- "PCM16 16 kHz WebSocket\n(ephemeral Bearer token)" --> DG["Deepgram Nova-3\nLive Streaming STT"]
  CORE -- "RLS segment upserts +\nOpus audio parts (≤ 5 min)" --> SB[("Supabase\nPostgres · Auth · Storage · Realtime")]

  WEB -- "Authenticated API calls\n(/api/stt/token, jobs, export, share, delete)" --> API["Next.js Route Handlers\n(Vercel Serverless)"]
  API --> SB
  API -- "Pre-recorded diarization" --> DGB["Deepgram Nova-3\nBatch Refinement"]
  API -- "Structured JSON notes / Ask / Title" --> CF["Cloudflare Workers AI\n(@cf/meta/llama-3.1-8b-instruct-fast)"]
  SB -- "Realtime updates\n(meetings · segments · action items)" --> WEB
  API -- "Signed HTTPS webhook" --> HOOK["External Webhook\n(Slack · Jira · Azure DevOps)"]
```

---

## 2. Architectural Decision Records (ADRs)

| ID | Decision | Alternatives Considered | Rationale |
|---|---|---|---|
| **ADR-1** | **Serverless-first; browser → Deepgram direct** | Node/Express WebSocket proxy server | Serverless hosts like Vercel do not maintain long-lived WebSocket relays cleanly. Direct browser-to-Deepgram streaming with short-lived server-minted tokens (120 s TTL) avoids an extra network hop and removes relay infrastructure. |
| **ADR-2** | **Two independent audio pipelines (Mic + Tab)** | Mix mic and tab into one mono channel | Keeping local mic (`You`) separate from remote tab audio (`tab`) avoids attributing the local speaker inside remote diarization and preserves independent echo cancellation rules. |
| **ADR-3** | **Two-pass transcript (`live` + `refined`)** | Live streaming transcript only | Streaming prioritizes immediacy; running a post-stop pre-recorded Deepgram pass on stored audio chunks produces cleaner punctuation, formatting, and stable full-context speaker diarization, then swaps atomically via `apply_refinement`. |
| **ADR-4** | **Direct RLS writes + composite idempotency** | Route every segment chunk through Next.js API | Clients batch-upsert finalized segments directly to Supabase with `unique(meeting_id, source, pass, seq)`, enabling safe retries and IndexedDB outbox drains without hitting Next.js on every utterance. |
| **ADR-5** | **Single structured LLM provider (Cloudflare Workers AI)** | Multi-provider fallback chains | Using `@cf/meta/llama-3.1-8b-instruct-fast` via Cloudflare Workers AI with `response_format: { type: 'json_schema' }` and Zod validation keeps inference fast, deterministic, and unified across local and production environments. |
| **ADR-6** | **esbuild MV3 bundle for extension** | Webpack / Vite CRX plugins | Explicit esbuild targets produce clean, inspectable bundles (`background.js`, `offscreen.js`, `popup.js`, `content-pill.js`, `content-consent.js`, `permissions.js`, and `pcm16-framer.js`) with zero `eval` or inline scripts. |
| **ADR-7** | **Realtime DB subscriptions for state, not interim words** | Broadcast partial STT tokens through Supabase | Keeping high-frequency interim words local to the capture UI and using `supabase_realtime` for committed segments, meeting status, and action items avoids exhausting Realtime message quotas. |
| **ADR-8** | **Sample-counter clock (`sampleIndex / 16`)** | `Date.now()` wall-clock offsets or `MediaRecorder.pause()` | Computing timestamps from the AudioWorklet's emitted sample counter and muting/keeping alive on pause keeps audio files and transcript timestamps strictly aligned. |
| **ADR-9** | **Sideloaded signed-key zip (`dist/`) for Chrome & Edge** | Wait for Web Store / Edge Add-ons review | Embedding the public `key` in `manifest.json` ensures a deterministic extension ID (`ALLOWED_EXTENSION_IDS` & `NEXT_PUBLIC_EXTENSION_IDS`) across developer installations. |

---

## 3. Live Recording Sequence (Extension)

```mermaid
sequenceDiagram
  autonumber
  participant U as User
  participant SW as Service Worker
  participant OFD as Offscreen Doc (capture-core)
  participant API as Next.js API
  participant DG as Deepgram Nova-3
  participant DB as Supabase

  U->>SW: Press Alt+Shift+V or click Start recording
  SW->>U: Show consent overlay / modal
  U->>SW: Confirm consent
  SW->>DB: rpc create_meeting (meeting + consent_record + "You" speaker)
  SW->>SW: tabCapture.getMediaStreamId(targetTabId)
  SW->>OFD: START {meetingId, streamId, config}
  OFD->>API: POST /api/stt/token (Bearer user JWT via SW)
  API-->>OFD: Ephemeral Deepgram token (120 s TTL)
  OFD->>DG: Open WS mic + WS tab (linear16 / 16 kHz)
  loop Every 100 ms
    OFD->>DG: PCM16 frame (or KeepAlive when paused)
    DG-->>OFD: Interim & final words
    OFD->>SW: STATE / LEVELS / PREVIEW (updates popup & pill)
  end
  OFD->>DB: Batch-upsert final segments (1.5 s) + Outbox fallback
  OFD->>DB: Upload Opus audio part every 5 min (≤ 50 MB)
  U->>SW: Press Alt+Shift+V or click Stop
  OFD->>DG: Finalize + CloseStream, drain finals
  OFD->>DB: Flush outbox + final audio parts
  SW->>DB: Update meeting status = processing
  Note over API,DB: MeetingWorkspace triggers jobs: refine → summarize → title
```

---

## 4. Post-Meeting Processing Pipeline

1. **Refine (`POST /api/meetings/:id/jobs/refine`)**: Generates 60 s signed Storage URLs for recorded audio parts, runs pre-recorded Deepgram Nova-3 transcription with diarization (`concurrency = 3`), applies echo suppression, and calls `rpc apply_refinement` to atomically replace `live` segments with `refined` segments. If refinement yields too few words or fails, the live transcript is preserved.
2. **Summarize (`POST /api/meetings/:id/jobs/summarize`)**: Formats the transcript with compact `[S<n>]` citation refs (merging same-speaker turns `< 5 s`), splits long meetings into `24,000`-character overlapping chunks (`overlap = 4`), runs Cloudflare Workers AI `@cf/meta/llama-3.1-8b-instruct-fast` with strict JSON Schema output, validates with Zod (`NotesSchema`), discards ungrounded citations, and writes `summaries`, `decisions`, `action_items`, and initial `notes_docs` Tiptap JSON.
3. **Title (`POST /api/meetings/:id/jobs/title`)**: Updates `meetings.title` (`title_source = 'ai'`) only if `title_source === 'auto'`.
4. **Realtime Propagation**: Supabase Realtime pushes DB updates to open Meeting Workspace and Dashboard views automatically.

---

## 5. Security & Privacy Controls

- **Row-Level Security**: Enabled on every table; child rows derive access from `meetings.owner_id = auth.uid()`. Storage paths are scoped to `{owner_id}/{meeting_id}/`.
- **Short-lived STT Tokens**: `DEEPGRAM_API_KEY` stays server-side; `/api/stt/token` is rate-limited (`20 req/min/user`) with strict CORS for configured extension IDs.
- **SSRF & Webhook Protection**: Webhooks require `https://`, resolve DNS to reject loopback/private/link-local IPs, sign payloads with HMAC-SHA256 (`X-Vinxa-Signature`), and disable redirects.
- **No PII in Logs**: Redaction helper strips `token`, `key`, `secret`, `authorization`, `password`, `text`, and `email` fields from structured logs.
- **Security Headers**: Content Security Policy (CSP), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy` configured in `apps/web/next.config.mjs`.
