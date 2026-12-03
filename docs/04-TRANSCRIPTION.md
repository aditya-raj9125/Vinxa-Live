# 04 · Transcription system (HIGHEST PRIORITY — 15 % of score + it powers everything else)

Goal: words appear while people talk (p50 < 1 s, p95 < 2 s), speakers are labelled, pauses/overlaps are visible, the saved record is better than the live view,
and we can PROVE quality with numbers. Implemented once in `packages/capture-core`; used by the web recorder and the extension offscreen doc.

## 1. Pipeline overview
```
getUserMedia(mic) ──┐                                   ┌─► AudioContext(16 kHz) ► AudioWorklet "pcm16-framer" ► 100 ms Int16 frames ► StreamingTranscriber(mic)  ─┐
                    ├─ per source ─────────────────────┤                                                                                                         ├► SegmentAssembler ► Outbox ► Supabase
tab stream ─────────┘                                   ├─► MediaRecorder(opus) ► 5-min parts ► Storage                                                          │  (+ UI store)
                                                        └─► (tab only) AudioContext(48 kHz).destination  ← keeps tab audio audible to the user                  ┘
```
Rules: **separate pipeline per source**; the 48 kHz playback context and the 16 kHz STT contexts are different `AudioContext`s fed by the same `MediaStream`.

## 2. Capture details
- **Mic constraints:** `{ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }`. Selectable device (`enumerateDevices`), persisted.
- **Tab (extension):** `chrome.tabCapture.getMediaStreamId({targetTabId})` in the service worker → offscreen doc →
  `getUserMedia({ audio: { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: streamId } } })`.
- **Tab (web):** `getDisplayMedia({ video: true, audio: true })`. Immediately stop the video track (`track.stop()`) but keep audio. If `getAudioTracks().length === 0`
  → `AppError('NO_TAB_AUDIO')` with UI "Tick 'Also share tab audio' in the picker". Listen to `audioTrack.onended` → graceful stop.
- **Do not apply noise suppression to tab audio** (it is already clean, and NS harms music/other voices).
- **Playback restore:** tab capture mutes the tab for the user. Connect `MediaStreamSource(tab) → playbackCtx.destination` (offscreen/web page) so they still hear the call.
- **Silence/permissions:** after 8 s of RMS < 0.002 on a source that should be live, show a non-blocking warning ("No audio detected from tab — is the meeting muted?").
- **Levels:** AnalyserNode per source → 10 Hz level events for the UI meters (these double as a "mic is live" trust signal).

## 3. Audio framing (AudioWorklet — exact spec)
- STT context: `new AudioContext({ sampleRate: 16000 })` (Chromium resamples inputs automatically).
- Worklet `pcm16-framer`: collect 128-sample render quanta into a Float32 ring; every **1600 samples (100 ms)** convert to Int16 LE (`clamp(x*32767)`) and `port.postMessage({ pcm: Int16Array.buffer, sampleIndex }, [buffer])`.
  `sampleIndex` = number of samples emitted so far for that source = **the master clock** (`ms = sampleIndex / 16`).
- Worklet file must be a separate bundled asset (`worklet.js`) loaded with `audioWorklet.addModule(new URL(...))`/chrome.runtime.getURL. In the extension it is listed
  in the build output; no `eval`, no remote code.
- **Pause** = stop forwarding frames to STT, send Deepgram `KeepAlive` every 5 s, and zero the recorder input via a `GainNode(0)`. The timeline continues (ADR-8).

## 4. Deepgram streaming configuration (VERIFY param names in live docs before coding)
Endpoint `wss://api.deepgram.com/v1/listen`. Browsers can't set headers → authenticate with the WebSocket sub-protocol: `new WebSocket(url, ['bearer', accessToken])`
for temporary tokens (`['token', apiKey]` is for raw keys — never ship that). Token from `POST https://api.deepgram.com/v1/auth/grant` (server-side, `ttl_seconds: 120`).

| Param | Value | Why |
|---|---|---|
| `model` | `nova-3` | current flagship; supports `keyterm` |
| `language` | `en-IN` (default) · `en-US` · `en-GB` · `multi` (Hinglish/code-switching) | Indian English accuracy; verify `en-IN` is accepted for nova-3 |
| `encoding` / `sample_rate` / `channels` | `linear16` / `16000` / `1` | matches framer |
| `interim_results` | `true` | words appear immediately |
| `smart_format` | `true` | punctuation, numerals, dates |
| `punctuate` | `true` | |
| `endpointing` | `400` (ms) | quicker finalisation than 10 s default; test 300–600 |
| `utterance_end_ms` | `1200` | fallback boundary when endpointing misses |
| `vad_events` | `true` | SpeechStarted → UI "speaking" pulse |
| diarization | tab stream: enable. **Streaming `diarize=true` is flagged deprecated — use `diarize_model` (values `latest`/`v1`; `v2` unsupported on streaming).** Mic stream: off unless `room_mode`. | |
| `keyterm` (repeat param) | ≤ 50 terms: user glossary + meeting title words + defaults `Vinxa, EVOCS, EVIA, Velloe` | domain accuracy (Nova-3 only; plain terms, no weights) |
| `filler_words` | `false` | clean transcript |

Messages: `Results` (`is_final`, `speech_final`, `channel.alternatives[0].words[]` with `speaker`, `start`, `end`, `confidence`), `UtteranceEnd`, `SpeechStarted`, `Metadata`.
Send `{"type":"KeepAlive"}` when no audio flows ≥ 3 s; on stop send `{"type":"Finalize"}` then `{"type":"CloseStream"}` and drain until the socket closes (≤ 5 s timeout).

## 5. `StreamingTranscriber` contract (packages/capture-core/src/stt)
```ts
interface StreamingProvider {                       // Deepgram impl + Mock impl (for tests / offline dev)
  start(): Promise<void>; sendFrame(pcm: Int16Array, sampleIndex: number): void;
  pause(): void; resume(): void; stop(): Promise<void>;
  on(event: 'partial'|'final'|'status'|'metric'|'error', cb): () => void;
}
type SttStatus = 'idle'|'connecting'|'live'|'reconnecting'|'paused'|'closing'|'closed'|'failed';
```
Behaviour requirements:
1. **Token on demand:** `getToken()` injected; called at every (re)connect.
2. **Reconnect:** on unexpected close/error → status `reconnecting`, backoff `min(8s, 250ms·2^n) + jitter(0–250ms)`, max 8 attempts, then `failed` (recording of audio continues).
3. **Frame buffer:** ring buffer of the last 20 s of frames (≈ 200 frames). After reconnect, resend all frames **not yet acknowledged**; define "acknowledged" as frames whose
   end time ≤ last `is_final` word end seen. Dedup after resend is handled by `seq`/time (see §6).
4. **Timeline offset:** each connection stores `offsetMs = sampleIndex(firstFrameSentOnThisConnection)/16`. Absolute `start_ms = offsetMs + word.start*1000`.
5. **Metrics event** per final result: `latencyMs = nowWallMs − (connectionOpenWallMs + (offsetMs-adjusted audioEndMs))` approximated by
   `performance.now() − frameCaptureTime(audioEnd)` using a map sampleIndex→performance.now() kept for the last 30 s. Aggregate p50/p95 in the debug panel (`?debug=1`) and log to `meeting_events` every minute.
6. **Backpressure:** if `ws.bufferedAmount > 1 MB` drop to buffering mode (do not stall the audio graph).
7. Never throw from event callbacks; wrap in try/catch → `error` event with `AppError`.

## 6. SegmentAssembler (turns word streams into readable, persistable segments)
Input: finalized words (with speaker idx, start/end ms, confidence) per source. Output: `PartialLine` (UI only) and `Segment` (persisted).
- **Partial line** per source: the latest interim hypothesis for the current utterance, rendered in muted italic after the last final segment; replaced on each interim; cleared when finalized.
- **Segment boundary** closes the open segment when any is true: speaker index changes · gap to next word > **1.2 s** · `speech_final` or `UtteranceEnd` received · text length > 600 chars · stop.
- **Speaker mapping:** mic → speaker `(mic,0)` "You" unless `room_mode` (then `(mic, idx)`); tab → `(tab, idx)` via `rpc ensure_speaker` (cache in memory; create lazily on first word).
  Label text defaults to `Speaker N`; users rename later.
- **Seq:** monotonic per (source) starting at `max(seq)+1` loaded from DB on resume.
- **Confidence:** mean word confidence; segments < 0.5 get a subtle "low confidence" dotted underline in UI (hover shows score).
- **Idempotency:** a Segment is immutable after creation (except user edits).
- **Pause markers (UI):** between consecutive segments in merged order, if `next.start − prev.end ≥ 2000 ms` render "— paused 4 s —" (or "no speech 4 s"). Real pauses via `meeting_events(paused/resumed)` render as "Recording paused 00:12:03–00:13:10".
- **Overlap markers:** if segments from different speakers overlap by > 300 ms render a thin "↔ overlapping speech" chip between them (crosstalk is explicitly judged).

## 7. Echo / duplicate suppression (mic hears the tab through speakers)
Run in the assembler on close of each mic segment and again in the refinement job:
`normalize(text)` = lowercase, strip punctuation. If there exists a tab segment overlapping the mic segment's `[start−1500, end+1500]` and
`tokenSetSimilarity(mic, tab) ≥ 0.8` (Jaccard on word sets, ≥ 3 words) → **drop the mic segment** and log `meeting_events('mic_echo_dropped')`.
UI hint at setup: "Use headphones for the cleanest transcript." Include unit tests with synthetic examples.

## 8. Two-pass transcript (refinement job; docs/02 §4)
After stop, audio parts are in Storage. Server route (`/jobs/refine`):
1. For each `recordings` part → short signed URL (60 s).
2. `POST https://api.deepgram.com/v1/listen?model=nova-3&language=…&smart_format=true&punctuate=true&utterances=true&diarize=true&keyterm=…` with body `{ "url": signedUrl }`
   (diarize only for `tab` parts, and for `mic` only when `room_mode`). Run parts in parallel (concurrency 3). Add the part's `start_ms` to all times.
3. Map `utterances`/words → segments with the SAME boundary rules as §6 (shared pure function `buildSegments(words, rules)` in `packages/shared` so live + refined stay consistent).
4. Ensure speakers (`ensure_speaker`), run echo suppression, number `seq` per source, then `rpc apply_refinement` (atomic). If refinement returns < 30 % of the live word count → treat as failure, keep live.
5. Mark `meetings.refined = true`; summarisation runs on the refined transcript.

## 9. Quality measurement (what judges can see) — build `pnpm eval:stt`
Script `scripts/stt-eval/run.ts` (Node, uses the same `buildSegments`):
- **Latency test:** stream a WAV (16 kHz mono) to Deepgram **at real-time speed** (100 ms frames + 100 ms timers), record `latencyMs` per final and per first-interim-after-speech-start; print p50/p95.
- **WER test:** compare final transcript against `eval/reference/*.txt` using normalized word-level Levenshtein (lowercase, strip punctuation, expand numerals via smart_format off for eval).
  Report WER, substitutions/insertions/deletions, and the 10 worst segments.
- **Speaker test:** for a 2-speaker file with ground-truth turn times in `eval/reference/*.turns.json`, report diarization error rate approximated as % of speech time with wrong label.
- Output `docs/TRANSCRIPTION-REPORT.md` (table + notes + date + audio description). Put the headline numbers on a slide. **Report honestly; include the bad cases.**
Test audio sources: (a) the two-person demo script in docs/11 read aloud by teammates in Indian English with a real headset; (b) one noisy-café variant; (c) one crosstalk variant.
Never use copyrighted audio. Do not commit large audio (>5 MB) — use `eval/audio/.gitkeep` + README with how to record.

## 10. UX for transcription trust
- Header shows `● Live` / `Reconnecting…` / `Paused` / `Unsynced 3` and per-source meters; clicking shows the debug panel (latency p50/p95, WS state, outbox size, last error).
- Auto-scroll with "Jump to live" pill when the user scrolls up. Timestamps `mm:ss` (`h:mm:ss` > 1 h) in mono font. Click a timestamp → seek audio (stretch) / highlight.
- Notice under the live transcript: "Speaker labels are refined when the meeting ends."
- Speaker chips: color per speaker (design tokens), rename inline, merge two speakers (updates segments).

## 11. Test matrix (manual, in Phase 2/3 gates)
Two humans, headphones · two humans, speakers (echo) · crosstalk · background noise · Indian accents · long silence (2 min) · pause/resume · Wi-Fi off 15 s then on ·
close extension popup mid-call · navigate the meeting tab · mic unplugged · token expiry (set TTL to 20 s in dev) · 60-minute soak (use the simulator at 2× speed if short on time).

## 12. Verified on build day — 2026-12-03

`developers.deepgram.com` and `supabase.com/docs` were unreachable from this environment
(WebFetch/PowerShell rejected by the harness classifier). Verification therefore uses the
**installed, version-pinned package types** (`@deepgram/sdk@5.21.0`,
`@supabase/realtime-js@2.120.0`). URL-based live-doc verification is **NOT VERIFIED** and must be
re-checked before the demo if these packages are upgraded.

### Deepgram ephemeral token

Source: `@deepgram/sdk@5.21.0`, `api/resources/auth/.../tokens/client/Client.{d.ts,js}`,
`api/types/GrantV1{Request,Response}.d.ts`, `core/CustomClient.js`.

```
POST https://api.deepgram.com/v1/auth/grant
body:  { "ttl_seconds"?: number }        // default 30
200:   { "access_token": string, "expires_in"?: number }
scope: API key with Member or higher    // quoted from TokensClient.grant TSDoc
```

STT WebSocket auth (browsers cannot set headers): `new WebSocket(url, ['bearer', access_token])`.
The SDK builds `["bearer", token]` from an `Authorization: Bearer …` header
(`CustomClient.js`: “For Bearer tokens: Sec-WebSocket-Protocol: bearer,TOKEN_GOES_HERE”).

### Streaming listen parameters

Source: `api/resources/listen/resources/v1/client/Client.d.ts` (`V1Client.ConnectArgs`) and
`api/types/ListenV1*.d.ts`.

| Param | Verified type / value |
|---|---|
| `model` | required; `"nova-3"` is a supported literal |
| `language` | `unknown` (BCP-47); `en-IN` acceptance for nova-3 **not proven by types** |
| `encoding` | `"linear16"` (also linear32, flac, alaw, mulaw, opus, …) |
| `sample_rate` | `unknown` (number in practice; required when encoding is set) |
| `channels` | `unknown` (number in practice) |
| `interim_results` | boolean |
| `smart_format` | boolean |
| `punctuate` | boolean |
| `endpointing` | string or number (ms) |
| `utterance_end_ms` | string or number |
| `vad_events` | boolean |
| `keyterm` | repeatable plain terms, no weights (SDK TSDoc) |
| `diarize_model` | streaming supports `latest` (v1) and `v1`; **`v2` validation error**; enables diarization |
| `diarize` | **deprecated** in favour of `diarize_model` |
| `filler_words` | not present in `ConnectArgs`; leave unset (default false) |

Client control messages (all `{ "type": "…" }`): `KeepAlive`, `Finalize`, `CloseStream`.

### Message shapes

Source: `api/resources/listen/resources/v1/types/*.d.ts`.

```
Results {
  type: "Results"; is_final?: boolean; speech_final?: boolean;
  channel: { alternatives: [{ transcript: string; confidence: number;
    words: [{ word; start; end; confidence; speaker?: number }] }] };
}
UtteranceEnd { type: "UtteranceEnd"; channel: number[]; last_word_end: number }
SpeechStarted { type: "SpeechStarted"; channel: number[]; timestamp: number }
Metadata { type: "Metadata"; request_id: string; duration: number; channels: number; … }
```

### Supabase Realtime filter

Source: `@supabase/realtime-js@2.120.0` `RealtimePostgresFilterBuilder.d.ts` TSDoc.

```
channel.on('postgres_changes', {
  event: 'INSERT', schema: 'public', table: 'transcript_segments',
  filter: 'meeting_id=eq.<uuid>',
}, cb)
```

Filter syntax is `column=operator.value`; multiple conditions are comma-separated AND. The
builder `postgresChangesFilter().eq('meeting_id', id)` serialises to the same string.

### Remaining NOT VERIFIED

- Member-scoped key smoke test: `.env.local` currently holds a placeholder/insufficient key.
- `en-IN` support on Nova-3 (needs a real key + a short stream, or the live models page).

