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
| `src/ui/room-chrome.ts` | Presentation observer | New presentation-only module using `MutationObserver` to reflect semantic state attributes (from the game's published `data-room-phase` and `data-item` since October 16) onto `document.body` (`data-room-state`, `data-has-story`, `data-rattle-active`, `data-next-visible`, `data-lab-open`), `#inventory` (`data-kind`), `#throw` (`data-aiming`), and `#lab-toggle` (`aria-expanded`). |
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
- `document.body.dataset.roomState`, mapped from the lifecycle phase that `src/game/room.ts` publishes as `body[data-room-phase]` (since October 16, branch `codex/hud-state`; before that it was guessed from `#status` and `#pause` text, which left completed rooms and failures showing as paused):
  - `"briefing"` — before entering the room, or when no phase has been published yet.
  - `"preparing"` — while the room opens (Start, Restart, a capture respawn, or Resume after a failure).
  - `"running"` — active play.
  - `"paused"` — suspended by Pause, the key panel, blur, a hidden page or rotation.
  - `"caught"` — a capture's respawn is pending, including a respawn held for Resume (highlights `.hud-bar` in crimson-amber and `#restart` as primary recovery CTA).
  - `"completed"` — the player reached the exit, in any chapter, draft or prototype room (highlights `.hud-bar` in emerald-gold; `#next-hall` appears only when a next campaign hall exists).
  - `"error"` — the room stopped after a failure (phase `stopped`), including a failed Start.
- `document.body.dataset.hasStory`: `"true"` when `#story` has chapter inscription copy, `"false"` otherwise.
- `document.body.dataset.rattleActive`: `"true"` when `#rattle` is visible, `"false"` otherwise.
- `document.body.dataset.nextVisible`: `"true"` when `#next-hall` is visible, `"false"` otherwise.
- `document.body.dataset.labOpen`: `"true"` when `#diagnostics` is visible, `"false"` otherwise (also syncs `aria-expanded` on `#lab-toggle`).
- `#inventory[data-kind]`: mapped from the carried item `src/game/room.ts` publishes as `#inventory[data-item]` (`stone`, `handbell`, `cloak` while worn, `none`): `"stone"` | `"handbell"` | `"cloak"` | `"empty"` (for `none`, also while caught or after the exit) | `"item"` (an unknown published item).
- `#throw[data-aiming]`: `"true"` while the room is running, a stone or the hand bell is carried, and the Throw button or a bound throw key is held; `"false"` otherwise.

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

Because `src/game/room.ts` and `src/ui/strings.ts` are owned by the gameplay agent, `src/ui/room-chrome.ts` originally derived `body[data-room-state]` and `#inventory[data-kind]` from DOM mutations on `#status`, `#inventory`, `#next-hall` and `#pause`. Request 1 below is now done in this form: `room.ts` publishes `body[data-room-phase]` and `#inventory[data-item]`, and `room-chrome.ts` maps them to its visual attributes, which it still owns. `#throw[data-aiming]` stays in `room-chrome.ts`.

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
- **Playwright Browser Suite (`SW_BROWSER_PORT=4179 SW_AUDIO_OUTPUT=fake` locally on Windows)**:
  - `tests/browser/ui-ux.spec.ts` (3/3): **PASS**
  - `tests/browser/short-landscape.spec.ts` (1/1): **PASS**
  - `tests/browser/settings.spec.ts` (6/6): **PASS**
  - `tests/browser/keybindings.spec.ts` (7/7): **PASS**
  - `tests/browser/bell-room.spec.ts` (2/2): **PASS**
  - `tests/browser/foundations.spec.ts` (14/14): **PASS**
  - `tests/browser/campaign.spec.ts` (2/2): **PASS**

### 6.2 Google Colab Hardware GPU Verification (`colab-hardware` under Authenticated Xvfb)
- **Allocation & Provisioning**:
  - Followed the H100-first runbook (`tools/colab/README.md`, `docs/COLAB_TESTING.md`): H100 allocation attempts (`standing-wave-uiux-h100-9a2b61fcaf8e`, `standing-wave-uiux-h100-f41ecc35ff19`) returned HTTP 503 (`Service Unavailable`); session absence was verified before allocating `G4`.
  - `G4` allocated an **NVIDIA RTX PRO 6000 Blackwell Server Edition** (`driver_version: 580.82.07`, Vulkan `1.4.312`, `PHYSICAL_DEVICE_TYPE_DISCRETE_GPU`).
  - Provisioned **Node `v24.19.0`**, **npm `11.17.0`**, **Google Chrome `155.0.8059.79`** (`chrome_deb_sha256: b7726070ca707965e9a17b38e4f15ba283bf6f65c339626c092862af7b19badc`), and private NVIDIA Vulkan userspace libraries (`--extract-only`).
- **Iterative Hardware Finding & Fix**:
  - On the initial G4 hardware run at commit `5c59fd3956dcc0fdbdc68c8696226c708815e242` (retained archive `standing-wave-uiux-g4-fc6761184b3f-evidence.tar.gz`, SHA-256 `196eb8638f5c42948d035521f216fba203e8293eaa6ce50e225d44d1c1df9967`), `tests/browser/ui-ux.spec.ts` test #1 caught a `0.2s` CSS `border-color` transition lag on `.entry-links a` in `src/ui/style.css` when `#continue` un-hid on the fast Linux Chrome 155 runtime (`383ms` total test runtime).
  - Removed `border-color 0.2s` from `.entry-links a` transition in `src/ui/style.css` so primary/secondary CTA borders switch instantaneously when `#continue` becomes visible.
- **Clean Hardware GPU Verification Pass (Commit `c2df00d8c6d64131db15139980897a032ec86152`)**:
  - Cloned from uploaded bundle (`bundle_sha256: 24a3b32c18130dcad23fa6fb4c080efd42b53a91cad564be9094dee19398b232`), verified `source_clean_before: true`.
  - `lint`, `typecheck`, `unit` (**236 / 236 unit tests passed across 75 suites**), `build`, and `room:build` all exited `0`.
  - **29 / 29 UI/UX, short-landscape, settings, keybindings, M0 foundation, and room prototype browser tests passed** (`0` skipped, `0` unexpected, `0` flaky, `33.84s`) under `SW_BROWSER_PROFILE=colab-hardware` + `xvfb-run -a -s '-screen 0 1440x1000x24'`:
    - `tests/browser/ui-ux.spec.ts` (`3/3` passed)
    - `tests/browser/short-landscape.spec.ts` (`1/1` passed)
    - `tests/browser/settings.spec.ts` (`6/6` passed)
    - `tests/browser/keybindings.spec.ts` (`7/7` passed)
    - `tests/browser/foundations.spec.ts` (`12/12` M0 foundation + room prototype tests passed)
  - Hardware capability & CDP `SystemInfo.getInfo` (`gpu-startup`) attachments verified `nvidia / blackwell` (`isFallbackAdapter: false`) for WebGPU, `Google Inc. (NVIDIA) / ANGLE (NVIDIA, Vulkan 1.4.312 (NVIDIA NVIDIA RTX PRO 6000 Blackwell Server Edition (0x00002BB5)), NVIDIA-580.82.7.0)` for WebGL2, zero console/network errors across all 32 audit attachments, and `processCrashCount: 0` before and after every test.
  - Downloaded and verified evidence archive `artifacts/colab/standing-wave-uiux-g4-3fd6a7e6f730-evidence.tar.gz` (SHA-256: `d221272a11edf2ad1de038ba5ecc02a9b7feda68c1d9327bac04ee2a9ef90147`, `32` manifest files verified).
  - Stopped session `standing-wave-uiux-g4-3fd6a7e6f730` and confirmed `No active sessions found on server.`

### 6.3 Sauce Labs Real-Phone Attempt & RDC Job Audit (`2026-10-15`)
- Built single-bundle room artifact (`npm run room:build` → `artifacts/room-build/room.html`, single JS chunk `assets/room-CuRjmUqq.js`, single CSS chunk `assets/room-CY9dUaZH.css`).
- Pre-run RDC job audit (`tools/sauce/audit-jobs.ps1`, saved to `artifacts/sauce/ui-ux-pre-audit.json` at `2026-10-15T15:08:53Z`) confirmed authentication against `eu-central-1` and `active: 0` (`count: 54` historical jobs).
- Executed sequential one-device-at-a-time real-phone room checks via `tools/sauce/run-phone.ps1 --workload=room`:
  1. `iPhone_15_free` (`artifacts/room/ios-iphone15-ui-ux-20261015.json`): Sauce Labs returned HTTP 500 `Warning: You have 0 public device concurrency so you can only access private devices, Please Talk to your org admin if usage of public device concurrency is needed.`
  2. `Samsung_Galaxy_S23_FE_free` (`artifacts/room/android-s23fe-ui-ux-20261015.json`): Sauce Labs returned the identical HTTP 500 `0 public device concurrency` response.
- Post-run RDC job audit (`artifacts/sauce/ui-ux-post-audit-20261015.json` at `2026-10-15T15:15:03Z`) confirmed `active: 0` (`count: 54`), verifying no orphaned or running RDC sessions remain.

### 6.4 Remaining Limitations
- **Physical Phone Acceptance Not Complete**: While the single-script/single-style `artifacts/room-build/` bundle is built and ready for `tools/sauce/run-phone.ps1 --workload=room`, the Sauce Labs account's public-device trial concurrency on `eu-central-1` is currently `0` (`0 public device concurrency`). All mobile viewport, safe-area, and multi-touch checks on this branch were verified via Chromium touch emulation (`CDP Input.dispatchTouchEvent` and responsive viewports `390×844`, `390×699`, `390×695`, `844×390`, `755×298`, `640×280`) both locally and on the Google Colab Linux Chrome 155 NVIDIA GPU runtime. Per `docs/REQUIREMENTS.md`, emulated touch and Colab desktop Linux Chrome are regression guards only and are **not** physical-phone evidence; real Android Chrome and iPhone Safari device acceptance on midrange hardware remains required once public/private device concurrency is available.
- **Full Game Completion**: Campaign and gameplay dynamics are concurrently under active development on the companion gameplay branch; full game acceptance is not claimed here.
