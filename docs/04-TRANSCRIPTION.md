# 04 · Transcription System (`@vinxa/capture-core`)

Implemented once in `packages/capture-core` and shared between the web recorder (`/app/record`) and the Chrome/Edge extension offscreen document.

## 1. Pipeline Overview

```mermaid
flowchart LR
  MIC["Microphone Stream\n(getUserMedia)"] --> AC16["AudioContext (16 kHz)\nAudioWorklet pcm16-framer (100 ms)"]
  TAB["Tab Audio Stream\n(tabCapture / getDisplayMedia)"] --> AC16T["AudioContext (16 kHz)\nAudioWorklet pcm16-framer (100 ms)"]
  TAB --> PLAY["AudioContext (48 kHz)\ndestination (keeps call audible)"]
  MIC --> REC1["MediaRecorder (Opus)\n5-min parts ≤ 50 MB"]
  TAB --> REC2["MediaRecorder (Opus)\n5-min parts ≤ 50 MB"]
  AC16 --> STTM["StreamingTranscriber (mic)"]
  AC16T --> STTT["StreamingTranscriber (tab)"]
  STTM --> ASM["SegmentAssembler + Echo Suppression"]
  STTT --> ASM
  ASM --> OUT["Outbox (IndexedDB) → Supabase RLS Upsert"]
  REC1 --> STO["Supabase Storage (recordings bucket)"]
  REC2 --> STO
```

Separate `AudioContext` instances isolate the `16 kHz` speech framing graph from the `48 kHz` playback restoration context.

---

## 2. Audio Capture Details

- **Microphone constraints**: `{ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }`, with user-selectable input device persisted in the browser.
- **Tab capture (extension)**: Service worker requests `chrome.tabCapture.getMediaStreamId({ targetTabId })` on user gesture; the offscreen document opens the stream with `chromeMediaSource: 'tab'`.
- **Tab capture (web)**: Uses `getDisplayMedia({ video: true, audio: true })`, immediately stops the video track, validates `getAudioTracks().length > 0` (`AppError('NO_TAB_AUDIO')` otherwise), and stops gracefully on `audioTrack.onended`.
- **No extra noise suppression on tab audio**: Tab media is already processed by the conferencing app; only local mic uses WebRTC noise suppression.
- **Audio playback restoration**: Capturing a tab mutes its output unless routed back to `playbackCtx.destination`.
- **Silence detection & meters**: An `AnalyserNode` per active source emits `10 Hz` RMS levels and warns if sustained silence (`RMS < 0.002` for `8 s`) occurs on a live track.

---

## 3. Audio Framing (`pcm16-framer` AudioWorklet)

- Collects `128`-sample render quanta inside a `16 kHz` `AudioContext` and emits `1600`-sample (`100 ms`) Int16 LE frames (`clamp(x * 32767)`).
- Tracks `sampleIndex` continuously as the master timeline clock (`ms = sampleIndex / 16`).
- Shipped as a standalone asset (`pcm16-framer.js`) loaded via `chrome.runtime.getURL` / `URL` without `eval`.
- **Pause behavior**: Stops forwarding audio frames to Deepgram, sends `KeepAlive` messages every `5 s`, and zeros recording gain via `GainNode(0)` so timestamps remain aligned across pauses.

---

## 4. Deepgram Nova-3 Streaming Configuration

WebSocket endpoint: `wss://api.deepgram.com/v1/listen` authenticated via sub-protocol `['bearer', accessToken]` using an ephemeral token minted by `POST /api/stt/token` (`POST https://api.deepgram.com/v1/auth/grant`, `ttl_seconds: 120`).

| Parameter | Configured Value | Purpose |
|---|---|---|
| `model` | `nova-3` | Streaming transcription model with custom keyterm support |
| `language` | `en-IN` (default), `en-US`, `en-GB`, `multi` | Configurable recognition language and multilingual code-switching |
| `encoding` / `sample_rate` / `channels` | `linear16` / `16000` / `1` | Matches `pcm16-framer` output |
| `interim_results` | `true` | Enables live partial captions |
| `smart_format` / `punctuate` | `true` | Formats punctuation, numerals, and dates |
| `endpointing` | `400` (ms) | Finalizes utterances cleanly after short pauses |
| `utterance_end_ms` | `1200` (ms) | Fallback utterance boundary |
| `vad_events` | `true` | Emits `SpeechStarted` signals |
| `diarize_model` | `latest` (enabled for `tab`, and `mic` when `room_mode` is on) | Labels distinct remote speakers (`Speaker N`) |
| `keyterm` | Up to 50 terms | Boosts domain vocabulary from user settings and meeting title |

Control frames: `{ "type": "KeepAlive" }` when idle, `{ "type": "Finalize" }` + `{ "type": "CloseStream" }` on stop (drained up to `5 s`).

---

## 5. `StreamingTranscriber` Resilience

- **Token on demand**: Fetches a fresh ephemeral token via `getToken()` on every connect/reconnect.
- **Reconnect backoff**: Up to `8` attempts using `min(8000, 250 * 2^attempt) + jitter(0..250 ms)`. Audio recording to Storage continues even if STT fails.
- **20-second frame ring buffer**: Retains the last `200` frames (`100 ms` each) and resends any unacknowledged frames after reconnect.
- **Timeline offset**: Computes `offsetMs = firstSampleIndex / 16` per connection so absolute timestamps stay aligned across reconnects.
- **Backpressure guard**: Drops to buffering if `ws.bufferedAmount > 1 MB` so the audio graph never stalls.

---

## 6. `SegmentAssembler` & Echo Suppression

- **Live partials**: Ephemeral per-source hypothesis displayed in muted italic until finalized.
- **Segment closing rules**: Closes on speaker change, word gap `> 1.2 s`, `speech_final` / `UtteranceEnd`, length `> 600` chars, or stop.
- **Markers**: Renders pause dividers for silent gaps `>= 2000 ms` (or explicit `meeting_events` pause ranges) and overlap indicators when speakers overlap by `> 300 ms`.
- **Echo suppression**: When closing a `mic` segment, normalizes words and compares against `tab` segments overlapping `[start - 1500, end + 1500]`. If Jaccard token similarity `>= 0.8` (minimum `3` words), the mic echo segment is dropped and logged (`mic_echo_dropped`).

---

## 7. Post-Stop Refinement (`POST /api/meetings/:id/jobs/refine`)

1. Creates short-lived signed URLs (`60 s`) for all uploaded `recordings` chunks in Supabase Storage.
2. Calls Deepgram pre-recorded transcription (`model=nova-3`, `smart_format=true`, `punctuate=true`, `utterances=true`, `diarize=true` for tab/room-mode mic, `keyterm`) in parallel (`concurrency = 3`).
3. Offsets word timestamps by each part's `start_ms`, applies shared `buildSegments` rules and echo suppression, ensures speakers via `ensure_speaker`, and executes `rpc apply_refinement` to atomically write `'refined'` segments.
4. Guards against partial/empty failure: if refinement yields `< 30%` of the live word count, preserves the `'live'` transcript.

---

## 8. Offline Evaluation Tool (`pnpm eval:stt`)

`scripts/stt-eval/run.ts` streams local `16 kHz` mono PCM16 WAV files (`eval/audio/`, gitignored) through `buildSegments` and compares against reference transcripts in `eval/reference/` using normalized word-level Levenshtein distance (WER). See [`eval/audio/README.md`](../eval/audio/README.md) for recording instructions.
