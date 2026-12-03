# 02 · System Architecture

## 1. Decisions that differ from the earlier ChatGPT plan (and why)
| Earlier plan | This plan | Reason |
|---|---|---|
| Node/Express WebSocket gateway between browser and STT | **Browser/extension → Deepgram directly** with a short-lived token minted by a Next.js route | Free hosts either sleep (cold start kills a live demo) or can't hold WebSockets (Vercel). One fewer hop = lower latency. Fewer moving parts to break on stage. |
| Prisma + self-managed Postgres | **Supabase** (Postgres + Auth + Storage + Realtime) with SQL migrations + generated types | You asked for DB-as-a-service; RLS replaces most backend authorization code. |
| Single mixed audio stream | **Two separate streams (mic, tab)**, one STT connection each | "You" is known for free; remote speakers diarized separately; no cross-talk confusion. |
| LLM output = paragraph | Structured JSON validated by zod, grounded by segment IDs | Hallucination control, testable. |

## 2. Component diagram
```mermaid
flowchart LR
  subgraph Browser["Chrome / Edge"]
    EXT["Extension (MV3)\nservice worker · offscreen doc · popup · content pill"]
    WEB["Web dashboard (Next.js)\nrecording page · meetings · search"]
    CORE["@vinxa/capture-core\nAudioGraph · StreamingTranscriber · SegmentAssembler · Outbox"]
  end
  EXT --- CORE
  WEB --- CORE
  CORE -- "PCM16 16 kHz ×2 sources (WS, ephemeral token)" --> DG["Deepgram Nova-3 streaming"]
  CORE -- "segments (RLS upsert) + audio parts" --> SB[("Supabase\nPostgres · Auth · Storage · Realtime")]
  WEB -- "/api/stt/token · /api/meetings/:id/jobs/* · export · delete" --> API["Next.js Route Handlers (Vercel)"]
  API --> SB
  API --> DGB["Deepgram pre-recorded (refinement)"]
  API --> LLM["Gemini (free) / Groq fallback"]
  SB -- "Realtime: segment inserts" --> WEB
  API -- "signed webhook" --> HOOK["Azure DevOps / Jira / Slack (optional)"]
```

## 3. Live recording sequence (extension)
```mermaid
sequenceDiagram
  participant U as User
  participant SW as Service worker
  participant OFF as Offscreen doc (capture-core)
  participant API as Next.js API
  participant DG as Deepgram
  participant DB as Supabase
  U->>SW: Alt+Shift+R (grants activeTab)
  SW->>U: inject consent overlay (countdown 3s, Esc cancels)
  U->>SW: confirm
  SW->>DB: rpc create_meeting (creates meeting + consent_record + "You" speaker)
  SW->>SW: tabCapture.getMediaStreamId(targetTabId)
  SW->>OFF: START {meetingId, streamId, config}
  OFF->>API: POST /api/stt/token (Bearer user JWT via SW)
  API-->>OFF: ephemeral token
  OFF->>DG: open WS mic + WS tab (linear16/16k, interim, diarize on tab)
  loop every 100 ms
    OFF->>DG: PCM frame (+KeepAlive when paused)
    DG-->>OFF: interim / final results
    OFF->>SW: STATE/LEVELS/PREVIEW (popup + pill)
  end
  OFF->>DB: upsert finalized segments (batched 1.5 s, outbox on failure)
  OFF->>DB: upload audio part every 5 min (mic-0001.webm, tab-0001.webm)
  U->>SW: Alt+Shift+R (stop)
  OFF->>DG: CloseStream, drain finals
  OFF->>DB: flush outbox, last audio parts
  SW->>DB: update meeting status=processing
  Note over API,DB: web app runs jobs: refine → summarize → title (client-orchestrated, idempotent)
```

## 4. Post-meeting pipeline (client-orchestrated, resumable)
1. `POST /api/meetings/:id/jobs/refine` → signed URLs for audio parts → Deepgram pre-recorded (`diarize`, `utterances`, `smart_format`, keyterms)
   per part in parallel → map to segments (+part offset) → dedupe mic-vs-tab echo → `rpc apply_refinement` (atomic swap). Failure = keep live transcript.
2. `POST …/jobs/summarize` → chunk transcript → chunk summaries (checkpointed in `summaries.chunk_summaries`) → merge → zod-validate → write
   summary/decisions/action_items. 3. `POST …/jobs/title` (only if `title_source='auto'`). 4. status → `ready`.
Each job: idempotent, ≤ 60 s, status in `jobs` table, retry button in UI, never blocks viewing the live transcript.

## 5. Auth
- Web: `@supabase/ssr` cookies; middleware protects `/app/*`.
- Extension: popup "Sign in" opens `${WEB}/extension/connect?ext=<id>`. After login that page calls
  `chrome.runtime.sendMessage(extId, {type:'VINXA_AUTH', session})`. Manifest `externally_connectable.matches` lists the exact web origin(s).
  Background validates sender origin + zod schema, stores in `chrome.storage.local`, refreshes on demand (service workers sleep; no timers).
  Offscreen doc has NO chrome.storage → asks background for a fresh access token over `chrome.runtime.sendMessage` per use.

## 6. Failure modes (design → behaviour)
| Failure | Detection | Behaviour |
|---|---|---|
| Popup closed | n/a | Capture lives in offscreen doc; unaffected |
| Tab navigates / closes | `MediaStreamTrack.onended` | Stop gracefully, flush, notify, status = processing |
| Mic permission missing | getUserMedia NotAllowedError | Open `permissions.html` tab once; if denied, offer tab-only mode with warning |
| No tab audio track (web share) | `getAudioTracks().length===0` | Blocking message with "check Share tab audio" + retry; never silently record nothing |
| STT socket drops | `close`/`error` | Exponential backoff + jitter, buffer last ≤ 20 s of frames, resend after reconnect, timeline offset from sample index, show "Reconnecting…" |
| Token expired mid-session | 401/close code | Mint new token, reconnect (token only needed at connect) |
| Supabase write fails | PostgrestError | Outbox (IndexedDB) retries with backoff; badge shows "unsynced N"; final flush on stop; never lost silently |
| Deepgram quota/credit exhausted | 402/429 | Show a clear error; keep recording audio so the refinement pass can transcribe it later (never fake transcripts) |
| LLM 429/invalid JSON | status/parse error | Retry ×2 with repair prompt → fallback provider → store `failed` with retry button; transcript still available |
| Service worker killed | n/a | State is reconstructed from offscreen doc (`chrome.runtime.getContexts` + STATE ping) |
| Echo (mic hears remote audio) | text similarity + time overlap | Drop mic segment when ≥ 0.8 similar to a tab segment overlapping ±1.5 s (docs/04 §7); recommend headphones |

## 7. ADR index
- ADR-1 Serverless-first, no WS server. - ADR-2 Two sources, separate STT connections. - ADR-3 Two-pass transcript (live + refined).
- ADR-4 Direct RLS writes from client (no write API) with DB-enforced idempotency `(meeting_id, source, pass, seq)`.
- ADR-5 LLM provider abstraction + structured output + grounding. - ADR-6 esbuild for the extension (predictable, no plugin magic).
- ADR-7 Realtime = segment inserts only (no partial broadcast; stays inside free limits).
- ADR-8 Timeline = recording clock from sample counters; pause = silence (not MediaRecorder pause) so audio and transcript stay aligned.
- ADR-9 Extension distribution for demo = signed-by-key unpacked zip + install page; Edge Add-ons submission started but not depended on.

## 8. Security & privacy summary
RLS on every table · Storage policies by `{owner_id}/` prefix · ephemeral STT tokens (TTL ≤ 120 s) · service role only in server routes ·
zod on every route · rate limit `/api/stt/token` · webhook URLs https-only + private-IP blocklist (SSRF) + HMAC signature ·
consent record per meeting · deletion receipt · logs never contain transcript/audio/tokens · CSP headers on web app.

## 9. Verified on build day (MV3, 2026-12-04)
Verified against installed `@types/chrome@0.0.354` (and MV3 spec):
- `chrome.tabCapture.getMediaStreamId(options: { targetTabId?: number; consumerTabId?: number }, callback: (streamId: string) => void)`: requires `activeTab` granted by a user gesture (popup click or `chrome.commands.onCommand`). Consumed in the offscreen document via `navigator.mediaDevices.getUserMedia({ audio: { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: streamId } }, video: false })`.
- `chrome.offscreen.createDocument({ url, reasons: [Reason.USER_MEDIA, Reason.AUDIO_PLAYBACK], justification })`: single-instance per extension; check `chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })` before creating and on service worker wake.
- Offscreen documents only have access to `chrome.runtime` messaging (no `chrome.storage` or `chrome.tabs`), so auth tokens are requested from the background service worker via `NEED_TOKEN` / `TOKEN`.
- Microphone permission prompts cannot be triggered from an offscreen document; on `MIC_DENIED`, the background opens `permissions.html` in a tab to prompt `getUserMedia({ audio: true })`, then closes and resumes.
- `chrome.runtime.onMessageExternal`: checks `sender.origin` against exact `ALLOWED_WEB_ORIGINS` (no wildcards in `externally_connectable.matches`).
- `chrome.commands`: `Alt+Shift+R` / `Alt+Shift+P` / `Alt+Shift+M` work when browser has focus; Chrome supports optional "Global" scope at `chrome://extensions/shortcuts`, while Edge may not — documented honestly in Settings.
- esbuild MV3 bundle: ESM service worker (`background.js`), separate IIFE bundles for `offscreen.js`, `popup.js`, `content-pill.js`, `content-consent.js`, `permissions.js`, and `worklets/pcm16-framer.js` (no `eval`, no remote code, no inline scripts).
