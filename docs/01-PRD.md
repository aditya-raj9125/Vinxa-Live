# 01 · PRD — Vinxa Live (Track 01: Vinxa Web)

## One-page PRD (give this to your mentor for sign-off — edit the persona to your own words)
**User:** Priya, engineering manager at a services firm. 5–7 Google Meet / Teams / Zoom-web calls a day, on a laptop with a headset, in Chrome or Edge.
**Moment:** the call ends and the next one starts in 2 minutes. She needs notes she can trust and forward *now*.
**Problem:** typing notes means missing the conversation; bot notetakers feel awkward with clients; raw transcripts are too long to use.
**Job-to-be-done:** "When a call ends, give me the decisions and who-does-what, grounded in what was actually said, without a bot in the room."

**Must-haves (maps 1:1 to the brief)**
1. Capture tab audio + microphone (extension) or microphone / shared tab (dashboard). Consent prompt first; visible indicator always.
2. Live transcript, words on screen with ~≤ 2 s lag, timestamps, speaker labels ("You", "Speaker 2…"), pause markers.
3. On stop: summary, key points, decisions, action items (owner/due only when stated).
4. Keyword search across all notes (jump to the moment). 5. Export Markdown + PDF. 6. Permanent deletion (audio + transcript + notes) with a receipt.
7. Shareable read-only link. 8. Works in Chrome and Edge. 9. Rename meetings, rename speakers, edit notes.

**Non-goals (say them out loud):** no bot joining calls, no desktop/mobile apps, no calendar auto-join, no voice-print identification,
no team workspaces/billing, no capturing the Zoom *desktop* app (use Zoom in the browser).

**Success measures (we measure and publish them; they are targets, not promises)**
- First words on screen after speech: p50 < 1.0 s, p95 < 2.0 s (instrumented, docs/04 §9).
- Word error rate on our 5-min two-speaker Indian-English test set: report the number; target ≤ 12 %.
- Speaker attribution: "You" vs "others" correct ≥ 95 % of segments with headphones; remote speaker split reported honestly.
- Stop → notes visible: < 45 s for a 10-minute meeting.
- Zero secrets in client bundles; deletion leaves 0 rows / 0 storage objects for the meeting.

## Extended requirements
### Personas & journeys
Primary: Priya (above). Secondary: **Arjun, team lead sharing notes** (opens the share link, no account). Tertiary: **a meeting participant**
who must be able to tell they are being recorded (consent announcement text + visible indicator on the capturing user's side).

Journey (happy path): Land → Sign in (Google/email OTP) → Onboarding (install extension · test mic · read consent) → Dashboard →
press **Alt+Shift+R** in a Meet tab (or "Start recording" on the dashboard) → consent overlay (countdown) → recording (pill + badge + dashboard
live view) → press hotkey to stop → processing stepper → notes page → rename/edit → search → export/share → delete.

### Functional requirements (IDs used in prompts/tests)
| ID | Requirement | Phase |
|---|---|---|
| F-AUTH | Supabase Auth: email OTP/magic link + Google OAuth (optional if time). Extension signs in through the web app (auth bridge). | 1/3 |
| F-REC-WEB | Dashboard recording: mic, or tab+mic, "Multiple people on my mic" toggle | 2 |
| F-REC-EXT | Extension recording: tab+mic via tabCapture + offscreen doc; survives popup close | 3 |
| F-HOTKEY | `Alt+Shift+R` start/stop, `Alt+Shift+P` pause/resume, `Alt+Shift+M` mark moment; user-remappable | 3 |
| F-CONSENT | Consent prompt before capture; stored consent record; hotkey path shows 3-second countdown + Esc to cancel | 2/3 |
| F-INDICATOR | Pulsing REC pill in page, toolbar badge, dashboard top bar, document title | 2/3 |
| F-LIVE | Streaming transcript with partials, finals, timestamps, speaker labels, pause/overlap markers | 2 |
| F-REFINE | Post-stop refinement pass with diarization; replaces live transcript atomically | 4 |
| F-NOTES | Summary, key points, decisions, action items (grounded), AI title | 4 |
| F-DOC | Notion-style editable notes page (Tiptap) | 4 |
| F-RENAME | Rename meeting (inline), rename/merge speakers, edit segment text | 1/4 |
| F-SEARCH | Full-text search with highlighted snippets + deep link to timestamp; ⌘K palette | 4 |
| F-EXPORT | Markdown + PDF | 4 |
| F-DELETE | Permanent deletion incl. Storage objects, with deletion receipt | 4 |
| F-SHARE | Read-only link with revocable token | 4 |
| F-ASK | (stretch) "Ask this meeting" Q&A with timestamp citations | 4 |
| F-HOOK | (stretch) Signed webhook `vinxa.meeting.completed` | 4 |
| F-I18N | English (India) default; "Hinglish / multilingual" option | 2 |
| F-THEME | Dual theme (dark default + light), system-aware | 1 |

### Non-functional
Latency (above) · resilience (network drop ≠ lost transcript: buffer + reconnect + outbox) · security (RLS everywhere, no secrets client-side) ·
accessibility (keyboard, focus rings, contrast AA, reduced-motion) · observability (client error log table, request IDs) · cost: ₹0.
