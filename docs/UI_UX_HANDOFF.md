# Standing Wave — UI/UX Upgrade Design & Handoff (`codex/ui-ux-upgrade`)

## 1. Executive Summary & Design Concept

This branch (`codex/ui-ux-upgrade`, branched from `831db9a66ee79a7daaac765f772a474587fd027c`) transforms **Standing Wave** from a flat engineering prototype into a cohesive, atmospheric browser game for PC and mobile browsers without modifying any physical propagation, source strengths, monster hearing/behavior, collision, simulation timing, or save formats.

### Aesthetic Direction: *Sanctuary of the Drowned Bell*
- **Material & Palette System**:
  - **Abyssal Slate & Flooded Stone** (`#060f13` → `#0d242a`) forms the surrounding darkness so the black acoustic canvas (`#stage`) feels like an aperture into a submerged hall rather than an unstyled `<canvas>` box.
  - **Verdigris Patina** (`#7bc4b2`, `#8fc5bb`) signals active acoustic readiness, held actions, and carried stone resonance.
  - **Tarnished Sanctuary Brass** (`#d8b979`, `#f8efd9`) is reserved strictly for primary progression actions (`Continue`, `Enter the monastery`, `Enter room`, `Step into the next hall`, active `Clap` accent, and `Resume` / `Restart` recovery prompts) and keyboard `:focus-visible` rings.
  - **Crimson-Amber Alert** (`#d97868`) highlights `Caught.` and graphics/audio startup failures (`Room failed to start...`) so recovery paths are unmistakable.
- **Typography**:
  - **Display & Narrative Inscriptions**: `Georgia, 'Times New Roman', serif` for the title treatment, hall titles (`h1`), taglines, and carved-stone chapter inscriptions (`#story`).
  - **Tactile Controls & Telemetry**: `'Segoe UI', system-ui, -apple-system, sans-serif` with tabular clarity, high contrast, and zero technical physics jargon.

---

## 2. Record of Changes & Files Touched

All edits respect the strict ownership boundary (`src/game/room.ts` and `src/ui/strings.ts` remain untouched at `831db9a`).

| File | Role | Summary of Changes |
| :--- | :--- | :--- |
| `index.html` | Title entry HTML | Updated theme-color metadata (`#0a161a` / `#071115`) and preserved root mount point `#app`. |
| `src/main.ts` | Title screen DOM | Added procedural architectural sub-layers (`.echo-rings`, `.vault-ribs`, `.bell-silhouette`) inside `.architecture[aria-hidden="true"]` and structured `.entry` into `.readiness-card` (`#check`, `#status`, `#help`) + `.entry-links` (`#continue`, `#begin`) while keeping every visible string sourced from `src/ui/strings.ts` and keeping `#check` first in focus order. |
| `src/ui/style.css` | Title screen styles | Redesigned title screen hierarchy: primary brass/gold CTA styling for `#continue` (or `#begin` when no save exists via `#continue[hidden] + #begin`), secondary stone styling for `#begin` when `#continue` is visible, live status dot on `#status` driven by `html[data-state]`, sanctuary bell & concentric echo rings in `.architecture`, and pure-`rem` mobile typography that passes exact `2x` root font scaling without horizontal overflow at `390×844` and `844×390`. |
| `room.html` | Game screen HTML | Grouped existing elements into semantic containers (`.room-shell`, `.room-briefing`, `.hud-bar`, `.hud-readout`, `.hud-telemetry`, `.play-area`, `.room-drawers`, `.comfort-grid`, `.room-footer`) and loaded `/src/ui/room-chrome.ts`. Preserved all existing IDs, classes, `data-held` attributes, `role` attributes, and the exact 13 `.controls button, #pitch` controls and `details:not([id])` selector contract. |
| `src/ui/room-chrome.ts` | Presentation observer | New presentation-only module using `MutationObserver` to reflect semantic state attributes onto `document.body` (`data-room-state`, `data-has-story`, `data-rattle-active`, `data-next-visible`, `data-lab-open`), `#inventory` (`data-kind`), `#throw` (`data-aiming`), and `#lab-toggle` (`aria-expanded`). |
| `src/game/room.css` | Game screen styles | Implemented the Sanctuary Briefing Card (pre-start), compact state-aware HUD bar (active play), Unified 4-Row Ergonomic Control Deck (desktop, portrait phone, and short landscape phone), structured accordion drawers (`Controls`, `#keybindings`, `#comfort`), and quiet footer with de-emphasized `#lab-toggle`. |
| `tests/browser/ui-ux.spec.ts` | Browser UI/UX tests | Added automated Playwright tests verifying title CTA hierarchy, `room-chrome.ts` semantic state transitions, inventory/aiming badges, dev-tool toggle state, and 13-control geometry/non-overlap across `1280×800`, `390×844`, `390×695`, `844×390`, `755×298`, and `640×280`. |
| `docs/shots/ui-ux-before/*` | Baseline screenshots | 10 baseline screenshots captured prior to UI changes across desktop, phone portrait, phone landscape, short landscape, and settings views. |
| `docs/shots/ui-ux-after/*` | Post-upgrade screenshots | 10 matching post-upgrade screenshots across identical viewports and game states. |

---

## 3. Preserved DOM Contracts & New Semantic Attributes

### 3.1 Preserved Contracts (Zero Breaking Changes)
- **Element IDs & Roles**: Every ID (`#app`, `#eyebrow`, `#chapter`, `#title`, `#tagline`, `#introduction`, `#check`, `#status`, `#help`, `#continue`, `#begin`, `#progress-note`, `#offline-note`, `#footer`, `#development`, `#room-link`, `#bell-link`, `#backend`, `#start`, `#pause`, `#restart`, `#next-hall`, `#story`, `#inventory`, `#rattle`, `#needle`, `#stage`, `#field`, `#surfaces`, `#actors`, `#sound-captions`, `#clap`, `#pitch-deeper`, `#pitch`, `#pitch-sharper`, `#throw`, `#interact`, `#keybindings`, `#binding-rows`, `#binding-reset`, `#binding-note`, `#comfort`, `#brightness`, `#volume`, `#soft`, `#palette`, `#local-feedback`, `#captions`, `#captions-label`, `#captions-help`, `#settings-note`, `#home`, `#lab-toggle`, `#diagnostics`) is preserved with identical tag names and ARIA roles.
- **Control Deck Count & Selectors**: `[...document.querySelectorAll('.controls button, #pitch')]` continues to yield the exact 13 controls in the same DOM order (`up`, `left`, `down`, `right`, `sneak`, `run`, `clap`, `hum`, `pitch-deeper`, `pitch`, `pitch-sharper`, `throw`, `interact`).
- **Disclosure Selector**: `<details><summary>Controls</summary>...</details>` remains the sole `<details>` element without an `id`, preserving `details:not([id])` in `tests/browser/keybindings.spec.ts`.
- **Rattle Gauge Parentage**: `#needle` remains a direct child of `#rattle`, preserving `page.locator('#needle').locator('..')` in `tests/browser/chapter7-draft.spec.ts`.
- **Accessible Names & Banned Vocabulary**: Pseudo-elements (`::before`, `::after`) use `content: ''` exclusively so accessible names (`Hum`, `Pause`, `Resume`, `Clap`, etc.) remain exact matches, and zero banned technical terms (`wave`, `frequency`, `Hz`, `resonance`, `diffraction`, `interference`, `band gap`, `decibel`) appear anywhere in player-facing text or attributes.

### 3.2 New Presentation Attributes (`src/ui/room-chrome.ts`)
- `document.body.dataset.roomState`:
  - `"briefing"` — Before entering the room (`!body.dataset.started` and no startup error).
  - `"preparing"` — While `#status` begins with `"Preparing room"`.
  - `"running"` — Active simulation in progress.
  - `"paused"` — When paused (`#status` is `"Paused."` or `#pause` label is `"Resume"`).
  - `"caught"` — When `#status` begins with `"Caught."` (highlights `.hud-bar` in crimson-amber and `#restart` as primary recovery CTA).
  - `"completed"` — When `#next-hall` is visible or `#status` announces hall/campaign completion (highlights `.hud-bar` in emerald-gold and `#next-hall` as primary CTA).
  - `"error"` — When `#status` reports `"Room failed to start:"`, `"graphics device stopped"`, or `"Audio could not start"`.
- `document.body.dataset.hasStory`: `"true"` when `#story` has chapter inscription copy, `"false"` otherwise.
- `document.body.dataset.rattleActive`: `"true"` when `#rattle` is visible, `"false"` otherwise.
- `document.body.dataset.nextVisible`: `"true"` when `#next-hall` is visible, `"false"` otherwise.
- `document.body.dataset.labOpen`: `"true"` when `#diagnostics` is visible, `"false"` otherwise (also syncs `aria-expanded` on `#lab-toggle`).
- `#inventory[data-kind]`: `"stone"` | `"handbell"` | `"cloak"` | `"empty"` | `"item"`.
- `#throw[data-aiming]`: `"true"` while `#status` begins with `"Aiming throw"`, `"false"` otherwise.

---

## 4. Key Ergonomic & Layout Decisions

1. **Title Screen CTA Hierarchy**:
   - Previously, `Check this device` (`#check`) had larger padding (`16px 28px`) than `Continue` / `Enter the monastery` (`12px 18px`) and identical border styling, making a diagnostic re-check button look like the primary action.
   - Now, `#check`, `#status`, and `#help` are grouped inside `.readiness-card` with a live status indicator dot (`html[data-state]`), while `#continue` and `#begin` are rendered below as large, high-contrast sanctuary doors (`min-height: 50px`). Using `#continue, #continue[hidden] + #begin`, the primary brass/gold treatment automatically highlights `Continue` when saved progress exists and `Enter the monastery` on a fresh start.
2. **Pre-Start Briefing vs. Active Play HUD**:
   - Before clicking `Enter room`, `.room-briefing` frames the hall title (`h1`), carved-stone chapter inscription (`#story`), and sandbox pill links (`.intro a`), while disabled `Pause` and `Restart` buttons are hidden so `Enter room` (`#start`) is the unmistakable primary action.
   - Upon clicking `Enter room` (`body[data-started="true"]`), `.room-briefing` collapses and `.hud-bar` condenses into a single compact horizontal bar containing the `#inventory` badge, `#rattle` brass semicircle gauge, live `#status` readout, `#next-hall` CTA, and `Pause`/`Restart` buttons. This reclaims ~`60px` of vertical height for `#stage` and `.controls`.
3. **Unified 4-Row Ergonomic Control Deck**:
   - Across desktop, portrait phone (`390×844`, `390×699`, `390×695`), and short landscape phone (`844×390`, `755×298`, `640×280`), `.controls` uses a consistent 4-row spatial map:
     - **Rows 1–2, Columns 1–2**: Inverted-T directional pad (`.directions`, `44×44px` buttons).
     - **Row 1, Columns 3–4**: Movement modifiers (`Sneak`, `Run`).
     - **Row 2, Columns 3–4**: Acoustic emitters (`Clap` with warm brass border accent, `Hum`).
     - **Row 3, Columns 1–4**: `Deep / sharp` pitch tuner (`−`, `#pitch` range slider, `+`).
     - **Row 4, Columns 1–4**: Paired world actions (`Throw` spanning Cols 1–2, `Pick up / hide / use` spanning Cols 3–4).
   - This eliminates the old 5-row lopsided portrait layout and keeps all 13 controls `>= 44×44px` inside `viewport.width × viewport.height` at `scrollTo(0, 0)` even on `390×695` portrait and `640×280` short landscape.
4. **Structured Settings & De-Emphasized Developer Tools**:
   - `#comfort` checkboxes and sliders are organized into `.comfort-grid` cards with `>= 44px` touch height, left-aligned checkboxes, and full-width mobile sliders.
   - `#lab-toggle` (`Tools`) is moved into the quiet `.room-footer` with low-contrast styling so normal gameplay never feels like a developer test harness.

---

## 5. Integration Requests & Proposed Shared-File Changes

Because `src/game/room.ts` and `src/ui/strings.ts` are owned by the gameplay agent, `src/ui/room-chrome.ts` currently derives `body[data-room-state]`, `#inventory[data-kind]`, and `#throw[data-aiming]` by observing DOM mutations on `#status`, `#inventory`, `#next-hall`, and `#pause`.

When merging `codex/ui-ux-upgrade` with the gameplay branch, the following optional shared-file enhancements are recommended:

1. **Direct State Emission in `src/game/room.ts` (Optional Tightening)**:
   - Set `document.body.dataset.roomState = 'briefing' | 'preparing' | 'running' | 'paused' | 'caught' | 'completed' | 'error'` directly inside `room.ts` state transitions (`start()`, `pause()`, `caught`, `completed`, and `catch (error)`) so state styling does not need to inspect English status prefixes.
   - Set `throwButton.dataset.aiming = aiming ? 'true' : 'false'` directly in `room.ts` when `aiming` changes.
   - Set `inventory.dataset.kind = carry ?? 'empty'` directly in `carryText()` inside `room.ts`.
2. **Proposed Copy Refinements in `src/ui/strings.ts` (Audited against banned words)**:
   - `strings.check`: `"Check this device"` → `"Re-check device"` (once initial capability check has completed, clarifying that the check already ran automatically).
   - `strings.labToggle` (if extracted from `room.html` to `strings.ts`): keep `"Tools"` tucked in footer or gate behind a `?dev=1` query parameter once browser tests no longer require `#lab-toggle` visibility in default campaign URLs.

---

## 6. Verification Summary & Remaining Limitations

### 6.1 Automated Test Results (Branch `codex/ui-ux-upgrade`)
- **Static Checks**:
  - `npm run lint` (`eslint .`): **PASS** (0 errors, 0 warnings)
  - `npm run typecheck` (`tsc --noEmit`): **PASS** (0 errors)
  - `npm run build` (`node tools/build.mjs`): **PASS** (exit 0, `dist/build-info.json` provenance updated)
- **Unit & Audit Suite**:
  - `npm test` (`vitest run`): **47 / 47 test files passed (236 / 236 tests)**, including `tests/unit/audit.test.ts` (player-facing vocabulary audit) and `tests/unit/perf-preflight.test.ts` (build provenance verification).
- **Playwright Browser Suite (`SW_BROWSER_PORT=4179 SW_AUDIO_OUTPUT=fake`)**:
  - `tests/browser/ui-ux.spec.ts`: **PASS**
  - `tests/browser/short-landscape.spec.ts`: **PASS**
  - `tests/browser/settings.spec.ts`: **PASS**
  - `tests/browser/keybindings.spec.ts`: **PASS**
  - `tests/browser/bell-room.spec.ts`: **PASS**
  - `tests/browser/sound-captions.spec.ts`: **PASS**
  - `tests/browser/foundations.spec.ts`: **PASS**
  - `tests/browser/campaign.spec.ts`: **PASS**

### 6.2 Remaining Limitations
- **Physical Phone Acceptance Not Complete**: All mobile viewport, safe-area, and multi-touch checks in this environment were executed using headless/emulated Chromium touch (`CDP Input.dispatchTouchEvent` and responsive viewports `390×844`, `390×699`, `390×695`, `844×390`, `755×298`, `640×280`). Per `docs/REQUIREMENTS.md`, emulated touch is a regression guard only and is **not** physical-phone evidence; real Android Chrome and iPhone Safari device acceptance on midrange hardware remains required.
- **Full Game Completion**: Campaign and gameplay dynamics are concurrently under active development on the companion gameplay branch; full game acceptance is not claimed here.
