# 06 · Design System & Screens

## 1. Principles

1. **Calm, editorial, high-contrast**: Generous spacing, clear typography hierarchy, and one primary accent (`#FFD43B`).
2. **Visible trust**: Recording state is unambiguous across the extension badge, floating in-page pill, extension popup, and web dashboard.
3. **Document-first workspace**: A finished meeting opens as an editable Notion-style notes page with linked transcript timestamps.
4. **Synced dual themes**: Light (warm cream `#FAF8F3`) and dark (`#0A0A0B`) themes driven strictly by CSS variables in `packages/ui/src/tokens.css`.

---

## 2. Design Tokens (`packages/ui/src/tokens.css`)

| Token | Dark (Default in Web UI) | Light |
|---|---|---|
| `--bg` | `#0A0A0B` | `#FAF8F3` |
| `--surface` | `#111113` | `#FFFFFF` |
| `--surface-2` | `#17171A` | `#F3F0E8` |
| `--border` | `#26262B` | `#E6E1D4` |
| `--text` | `#F5F3EC` | `#0C0C0D` |
| `--text-muted` | `#9A9AA3` | `#6B6B72` |
| `--accent` | `#FFD43B` | `#FFD43B` |
| `--accent-ink` | `#1A1500` | `#1A1500` |
| `--info` | `#7CB3FF` | `#2A5BD7` |
| `--rec` | `#FF4D4F` | `#E5373A` |
| `--success` / `--warn` | `#3DD68C` / `#F5A524` | `#13A564` / `#C77700` |

12 distinct `--speaker-0..11` palette variables tint speaker chips and timeline markers. Motion transitions honor `prefers-reduced-motion`.

---

## 3. Typography

- **Headings**: Bricolage Grotesque (`font-display`) with Instrument Serif Italic emphasis.
- **Body / UI**: Inter (`font-sans`).
- **Timestamps / Hotkey keycaps / Monospace**: JetBrains Mono (`font-mono`).

---

## 4. Web Application Screens

1. **Landing `/`**: Hero, live transcript preview mock, How It Works, Privacy & Consent overview, Features grid, and FAQ.
2. **Auth `/login` & Extension Connect `/extension/connect`**: Email/password login (plus optional Google OAuth), and extension token bridge.
3. **Onboarding `/app/welcome`**: Extension detection chip, microphone device test meter, and consent overview.
4. **Dashboard `/app`**:
   - Top bar with `⌘K` search palette, live **Extension status badge** (`Extension connected` / pulsing red `Recording live`), theme toggle, and account menu.
   - Summary stat tiles (total meetings, hours recorded, open action items count).
   - **Hotkey strip**: `Alt` `Shift` `V` with live extension connection & recording sync pill.
   - **Recent meetings**: Real-time Supabase-synced list with inline double-click rename, status badge, and quick actions.
   - **Open action items**: Real-time cross-meeting open task list with inline completion checkboxes and links back to each meeting.
5. **Browser Record Setup `/app/record`**: Mic-only or Tab + Mic selection, Room Mode toggle, language selector, device meter, and explicit consent step (plus optional sample simulator when `NEXT_PUBLIC_ENABLE_SIMULATOR=1`).
6. **Live Workspace `/app/meetings/[id]/live`**: Live REC header with audio meters, streaming transcript with partials, pause/overlap markers, Tiptap scratchpad, bookmark rail, and post-stop processing stepper.
7. **Meeting Workspace `/app/meetings/[id]`**:
   - Editable meeting title, status/platform/duration badges, `Export MD`, `Export PDF`, `Share` / `Revoke share`, `Live view`, and `Delete`.
   - Real-time synced **Notes** tab (Overview, Key Points, Decisions with timestamp links, Action Items checkboxes, and Tiptap `NotesEditor`), **Transcript** tab (search, speaker filter/rename/merge, inline segment edits, Compare Live vs Refined toggle), and **Ask** tab.
8. **Global Search `/app/search` & `⌘K` Palette**: Full-text search jumping directly to `/app/meetings/[id]?t=<ms>`.
9. **Settings `/app/settings`**: Display name, language, keyterms glossary, customizable hotkeys link, Quick-start toggle, and signed webhook configuration.
10. **Shared Meeting View `/s/[token]`**: Public, `noindex`, read-only view rendering Overview, Key Points, Decisions, Action Items, and speaker-attributed Transcript.
11. **Extension Install `/extension`**: Sideload instructions (`chrome://extensions` → Load unpacked) and zip download.

---

## 5. Chrome / Edge Extension UI

- **Popup (`apps/extension/public/popup.html`, `src/popup/popup.tsx`)**:
  - Matches the web dashboard's warm cream (`#FAF8F3`) light theme and `#0A0A0B` dark theme (via `prefers-color-scheme`), rounded `14px`/`16px` cards, rounded `12px` buttons, yellow `#FFD43B` primary actions, and Vinxa ⚡ branding.
  - **Signed out**: Clean card prompting one-click connection via `/extension/connect`.
  - **Ready (idle)**: Displays signed-in status (`Ready` green dot), **Tab + Mic** / **Mic only** selector cards, Room Mode toggle, **Start recording**, and hotkey legend (`Alt+Shift+V`, `Alt+Shift+P`, `Alt+Shift+M`).
  - **Consent**: Checkbox confirmation + one-click announcement copy + **Start capture**.
  - **Recording / Paused**: Pulsing red `Live` pill, live `REC mm:ss` counter, Mic & Tab level bars, scrolling mini-transcript preview, **Pause/Resume**, **Mark**, **Stop**, and **Open live view ↗**.
  - **Recording saved (`stopped`)**: Shows **Open meeting ↗** (opens the meeting workspace and resets the popup back to idle) and **Start new meeting** (immediately returns to the idle recorder setup screen).
- **Floating In-Page Pill (`apps/extension/src/content/pill.ts`)**: Draggable Shadow DOM pill pinned to the bottom-left with live ticking `REC mm:ss` timer, red/amber status dot, **Pause/Resume**, **Stop**, and collapse button.
- **Toolbar Icon & Badge (`apps/extension/src/background/badge.ts`)**: Swaps to a red-dot icon with red `REC` badge while recording, amber `II` while paused, `!` on errors, or numeric unsynced count.
