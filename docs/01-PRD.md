# 01 · Product Requirements — Vinxa Live

## Overview

**Vinxa Live** is a bot-free AI meeting notetaker built as a Chrome/Edge MV3 extension paired with a Next.js web workspace. It captures meeting audio directly in the browser, streams live transcripts, and produces grounded summaries, decisions, and action items immediately after a call ends.

### Core Principles
1. **No bot in the room** — audio is captured from the browser tab and local microphone, never as an intrusive virtual participant.
2. **Visible consent** — capture never starts without an explicit user gesture and a stored consent record; a pulsing `REC` pill and toolbar badge remain visible while active.
3. **Grounded AI outputs** — every decision, key point, and action item cites real transcript segment IDs. Owners and due dates remain `null` unless explicitly stated in the conversation.
4. **Full user ownership** — one-click permanent deletion removes both database records and audio storage objects and returns a deletion receipt.

### Non-Goals
- Meeting bots joining calls as fake guests
- Native desktop or mobile clients (targets Chrome and Edge on desktop, capturing Google Meet, Microsoft Teams web, and Zoom web)
- Calendar auto-join
- Biometric voiceprint identification
- Team billing / multi-tenant workspaces

---

## Functional Requirements

| ID | Capability | Description |
|---|---|---|
| `F-AUTH` | Authentication & Extension Bridge | Supabase Auth (email/password and optional Google OAuth) with SSR cookies on web and `VINXA_AUTH` token handoff to the Chrome/Edge extension via `/extension/connect`. |
| `F-REC-WEB` | Dashboard Recording | Browser capture from `/app/record` supporting mic-only or tab + mic, device selection, live audio meters, and Room Mode ("Multiple people on my mic"). |
| `F-REC-EXT` | Extension Recording | MV3 `tabCapture` + offscreen document capture pipeline that survives popup closes and service-worker restarts. |
| `F-HOTKEY` | Keyboard Shortcuts | `Alt+Shift+V` (Start / Stop), `Alt+Shift+P` (Pause / Resume), `Alt+Shift+M` (Mark moment), customizable in `chrome://extensions/shortcuts`. |
| `F-CONSENT` | Participant Consent | Explicit consent prompt (or 3-second cancellable countdown on hotkey start), copyable announcement text, and immutable `consent_records` row per meeting. |
| `F-INDICATOR` | Recording Indicators | Pulsing red `REC` badge + red-dot extension icon, draggable in-page Shadow DOM pill, and real-time `"Recording live"` badge in the web dashboard header and hotkey bar. |
| `F-LIVE` | Live Transcript | Dual-source Deepgram Nova-3 WebSocket streaming with interim partials, finalized segments, speaker attribution (`You` vs remote diarized speakers), pause dividers, and overlap markers. |
| `F-REFINE` | Post-Stop Refinement | Pre-recorded Deepgram Nova-3 pass over uploaded audio parts with full-context diarization and atomic database swap via `apply_refinement`. |
| `F-NOTES` | Grounded AI Notes | Structured JSON generation via Cloudflare Workers AI (`@cf/meta/llama-3.1-8b-instruct-fast`) producing Overview, Key Points, Decisions, Action Items, and auto-generated titles. |
| `F-REALTIME` | Live Dashboard Sync | Real-time Supabase subscriptions update meeting status, transcripts, summaries, decisions, titles, and dashboard open action items without manual page refreshes. |
| `F-DOC` | Editable Workspace | Tiptap rich-text notes editor with autosave, Regenerate option, inline meeting/speaker rename, speaker merge, and inline transcript editing. |
| `F-SEARCH` | Full-Text Search | Global `⌘K` / `Ctrl+K` command palette and `/app/search` using Postgres `tsvector` + `pg_trgm` with highlighted snippets and `?t=<ms>` timestamp deep-linking. |
| `F-EXPORT` | Markdown & PDF Export | Download meeting notes and transcripts as `.md` or multi-page `.pdf` (`pdf-lib`). |
| `F-SHARE` | Public Share Links | Opt-in, revocable read-only share pages at `/s/[token]` (`noindex`, no auth required). |
| `F-DELETE` | Permanent Deletion | Hard delete across Supabase Storage (`recordings` bucket) and all Postgres tables, returning a verified deletion receipt. |
| `F-ASK` | Ask This Meeting | Transcript-grounded Q&A (`POST /api/meetings/:id/ask`) returning answers with clickable timestamp citations. |
| `F-HOOK` | Webhook Hand-Off | Signed `vinxa.meeting.completed` HMAC-SHA256 webhooks (HTTPS + private-IP SSRF protection) and Azure DevOps JSON Patch action-item export. |
| `F-I18N` | Multi-Accent / Language | Supports `en-IN` (default), `en-US`, `en-GB`, and `multi` (multilingual / Hinglish code-switching) with custom keyterm boosting. |
| `F-THEME` | Dual Theme | Cream light and high-contrast dark themes synced across web and extension popup. |
