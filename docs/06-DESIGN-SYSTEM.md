# 06 · Design language, UX and screens

DeepSeek can't see your screenshots, so this document translates them into a precise spec. Build it faithfully — UX/design is 15 % and first impressions drive the "showcase" 10 %.

## 1. Principles
1. **Calm, editorial, high-contrast.** Big type, generous space, one accent. 2. **Trust is visible:** recording state is never ambiguous.
3. **Document-first:** a meeting is a Notion-like page you can edit, not a dashboard of widgets. 4. **Fast:** optimistic UI, skeletons, no layout shift.
5. **Dual theme from day 1** (tokens only; never hard-code colors in components).

## 2. Tokens (CSS variables in packages/ui/src/tokens.css; Tailwind maps to them)
| Token | Dark (default) | Light |
|---|---|---|
| `--bg` | `#0A0A0B` | `#FAF8F3` |
| `--surface` | `#111113` | `#FFFFFF` |
| `--surface-2` | `#17171A` | `#F3F0E8` |
| `--border` | `#26262B` | `#E6E1D4` |
| `--text` | `#F5F3EC` | `#0C0C0D` |
| `--text-muted` | `#9A9AA3` | `#6B6B72` |
| `--accent` (action/highlight, from Fontsight) | `#FFD43B` | `#FFD43B` |
| `--accent-ink` (text on accent) | `#1A1500` | `#1A1500` |
| `--info` (from AuthKit blue) | `#7CB3FF` | `#2A5BD7` |
| `--rec` (recording) | `#FF4D4F` | `#E5373A` |
| `--success` / `--warn` | `#3DD68C` / `#F5A524` | `#13A564` / `#C77700` |
| `--navy-a` / `--navy-b` (hero + auth glow) | `#0B1330` / `#05060F` | `#E9EEFF` / `#FAF8F3` |
Speaker colors (12): hues spaced ~30°, chroma low; used as a 6 px dot + soft tinted name chip. Contrast AA for text on tint. Radius: 8 / 12 / 20 / pill. Shadows: none in dark (use borders), soft in light.
Focus ring: 2 px `--accent` offset 2 px. Motion: 150–220 ms ease-out; respect `prefers-reduced-motion`.

## 3. Typography (next/font/google in web; system stack in the extension popup)
- Headings: **Bricolage Grotesque** 700–800, tight tracking. Emphasis words inside headings: **Instrument Serif Italic** (like "font" in Fontsight's hero).
- Body/UI: **Inter** 400–600. Timestamps/keys/code: **JetBrains Mono**. Scale: 12 / 14 / 16 / 20 / 28 / 44 / 72. Body 14–15 px in app, 18 px in marketing.

## 4. Signature components
- **Pill button** (primary = accent bg + accent-ink text; secondary = surface-2 + border). **Keycap chip** (`Alt` `Shift` `R`): 28 px tall, 1 px border, bottom 2 px darker edge, mono 12 px.
- **Annotation chips** on hero: small pills ("Speaker 2 · 00:41", "Decision", "Action: Priya") connected to the headline by 1 px lines — mimics Fontsight's font labels; subtle float animation (disabled for reduced motion).
- **Glass card** (auth/hero): `background: color-mix(in srgb, var(--surface) 55%, transparent)`, `backdrop-filter: blur(16px)`, 1 px hairline border, 4 tiny corner dots (AuthKit), radial navy glow + faint 32 px dot grid behind.
- **REC pill:** red dot pulsing (1.2 s), `REC 12:03`, optional mic/tab level meters; same visual in-page (extension content script), web top bar and popup.
- **Speaker chip, Timestamp link, Pause divider, Overlap chip, Decision card (left accent bar), Action row (checkbox, task, owner avatar, due chip), Callout block, Toggle block (transcript), Slash-menu-free Tiptap editor.**
- **Toasts** (sonner) for success/errors; **command palette** (⌘/Ctrl+K) for search + actions; **skeletons** everywhere data loads.

## 5. Screens (web)
1. **Landing `/`** — nav pill (Product · How it works · Privacy · Install). Hero: "Meetings, *minus the note-taking.*" (Instrument Serif italic on "minus the note-taking") + sub "Vinxa Live listens in your browser — no bot — and hands you decisions and action items before your next call." CTAs: **Add to Chrome / Edge** (accent pill) + "Open dashboard". Keycap row "then press Alt Shift R". Animated mock of the live transcript below (typing effect, speaker chips). Sections: How it works (4 steps), Privacy & consent (indicator + deletion), Features grid, FAQ, footer. Dark-first with theme toggle.
2. **Auth `/login`** — AuthKit look: navy radial glow + dot grid; giant gradient wordmark "Vinxa Live"; glass card "Sign in to Vinxa" with email field + Continue (OTP/magic link) + OR + "Continue with Google". Errors inline with `aria-live`. Also `/extension/connect` (success state: "Extension connected ✓ You can close this tab").
3. **Onboarding `/app/welcome`** — 3 checklist cards: ① Install extension (auto-detects via ping) ② Test microphone (live meter, device select) ③ Read how consent works (shows the announcement text with Copy). Skippable.
4. **Dashboard `/app`** — header (logo, ⌘K search, theme toggle, avatar). Greeting + big **Start recording** (accent) and hotkey keycaps. Stat tiles (meetings, hours, open actions). **Open action items** list across meetings (checkbox inline). **Recent meetings** list/grid: title (inline-rename on double-click), date, duration, platform icon, speakers avatars, status chip (Processing…/Ready/Failed+Retry), kebab (Rename, Share, Export, Delete). Empty state with illustration-free hero text. Extension status chip ("Extension connected · v0.1.0").
5. **Record setup (modal) `/app/record`** — Mode cards: **Microphone only**, **Browser tab + microphone** (recommended), toggle "Multiple people on my mic", language select (English India / Hinglish), device select + live mic meter, **Consent step** (checkbox "I will tell participants this meeting is recorded" + Copy announcement button) → **Start**.
6. **Live workspace `/app/meetings/[id]/live`** — Top bar: REC pill + timer, source meters (Mic, Tab), connection status, **Pause**, **Stop**, **Mark moment**. Center: Notion-width (720 px) transcript stream: speaker chip + mono timestamp + text; partial line muted italic; pause/overlap markers; "Jump to live" pill. Right rail (collapsible): **Scratchpad** (Tiptap) + bookmarks list. Bottom: debug drawer (`?debug=1`). On Stop → processing stepper (Finalizing audio → Refining speakers → Writing notes → Done) then redirect.
7. **Meeting page `/app/meetings/[id]`** — Notion-style page. Cover-less. Big editable **title**. Properties row (Date · Duration · Platform · Speakers · Tags · Language). Tabs: **Notes** (default) · **Transcript** · **Ask** (stretch). Notes = editable doc: callout overview; Key points; Decisions (cards); Action items (task list); toggles. Transcript tab = full transcript with search-in-page, speaker filter, rename speakers, edit text, click timestamp. Top-right: Share, Export (MD/PDF), ⋯ (Delete permanently). Processing/failed banners with Retry.
8. **Search ⌘K + `/app/search`** — instant results: meeting title, snippet with `<mark>`, speaker, timestamp; Enter opens the meeting at `?t=<ms>` (scroll + highlight).
9. **Settings `/app/settings`** — Profile, Language, Glossary (keyterms chips), Hotkeys (shows current, button "Open extension shortcuts" → instructions for chrome://extensions/shortcuts and edge://extensions/shortcuts), Quick-start toggle (with explicit warning copy), Webhook (stretch), Data (export all, delete account data).
10. **Shared `/s/[token]`** — read-only notes + transcript, "Recorded with Vinxa Live", no auth, noindex.
11. **Extension install `/extension`** — steps with screenshots-free instructions (download zip → chrome://extensions → Developer mode → Load unpacked), copyable URLs, version.
12. **404 / error pages** — branded, with retry and "report" (writes client_errors).

## 6. Extension UI
- **Popup (360×520):** header (logo, theme follows system), account row. States: *Signed out* → big "Sign in" button; *Ready* → platform detected chip ("Google Meet"), mode toggle (Tab + mic / Mic only), **Start recording** (accent) + keycaps; *Consent* → compact consent card + announce copy button + Start; *Recording* → REC pill + timer, meters, live mini-transcript (last 4 lines, partial in italic), Pause / Stop / Mark moment, "Open live view" link; *Processing* → stepper + "Open notes"; *Error* → plain-language message + action.
- **In-page pill (Shadow DOM, bottom-left, draggable, 44 px high):** `● REC 12:03 · Pause · Stop`; collapses to dot; consent overlay centered with countdown ring (3 s, Esc cancels, Enter starts now). Never blocks the call UI (z-index high, pointer-events only on pill).
- **Toolbar badge:** red `REC` while recording, amber `II` paused, `!` error; icon swap to a red-dot variant.

## 7. Dual theme implementation
`next-themes` with `attribute="class"`; tokens on `:root` and `.dark`; shadcn components consume tokens. Extension reads `prefers-color-scheme` (class on `<html>`). Test every screen in both themes; no flash of wrong theme (inline script by next-themes).

## 8. Accessibility checklist
Landmarks + skip link · focus visible · all controls reachable by keyboard · `aria-live="polite"` for transcript updates (throttled; add a "pause announcements" toggle) · min contrast AA · reduced-motion · labels on icon buttons · hit targets ≥ 36 px.

## 9. Microcopy (use as-is)
Consent announcement: "Heads-up: I'm using Vinxa Live to transcribe and summarise this meeting. Audio is processed to produce notes and you can ask me to delete it at any time."
Consent checkbox: "I will let everyone in this meeting know it's being recorded, and I have the right to record it."
Indicator tooltip: "Vinxa Live is recording this tab and your microphone." Empty state: "No meetings yet. Press Alt+Shift+R in a Meet, Teams or Zoom tab — or start from here."
