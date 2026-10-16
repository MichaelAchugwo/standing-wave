# Standing Wave progress

## 2026-10-16 — The room HUD follows the game's own state (branch `codex/hud-state`)

The HUD (`src/ui/room-chrome.ts`) used to guess the room's state by matching English status texts that the game never shows. So completing chapter 3, a draft or a prototype room, and every failure, showed as paused; the preparing state never appeared; and the hand bell never got its badge or aiming highlight. Now `src/game/room.ts` publishes its lifecycle phase as `body[data-room-phase]` on every status change, and the carried item as `#inventory[data-item]`. `room-chrome.ts` maps these to its existing `data-room-state` and `data-kind` values and no longer reads any display text.

A read-only review of the change found no regression. It did surface three older lifecycle bugs that the HUD now made visible, and all three are fixed:

- A finished room lost its completion message on a blur, hidden page or rotation.
- A Resume interrupted the same way left Resume disabled for good.
- A failed open sent the player back to the briefing, but the message still named the hidden Resume and Restart buttons. It now names Enter room (new string `roomStoppedBriefing`).

Verification on `7b4cc0e` (Windows, SwiftShader Chrome, fake audio):

- **Passed:** typecheck, lint, and 303/303 unit tests, including the new mapping tests and the player-text audit.
- **Browser:** all 30 non-parity spec files, 83 of 85 cases passed, with the known SwiftShader skip. The one failure is the known draft-7 desktop glass route (GAMEPLAY_HANDOFF.md, priority 5).
- **New coverage:** the new UI test covers completion without a next hall, all three lifecycle fixes, a graphics failure and the hand bell. The respawn test now checks that real catches show the caught, preparing and running states.

Logs are git-ignored, in the gameplay worktree under `artifacts/gameplay/final/hud-browser-{e7f6e5c,7b4cc0e}.log`. No simulation, creature or chapter content changed.

## 2026-10-16 — Second gameplay integration (`1b0cd70`)

At the owner's request, `codex/gameplay-dynamics` through `ff3006c` (the 30 commits after `b48cdc1`) is merged into `main` as `1b0cd70` (parents `cdc8945` and `ff3006c`), in a separate checkout. There were two conflicts, both outside game code: `tests/browser/phone-camera.spec.ts` keeps main's readiness waits and adds the branch's layout-box wait, and this file keeps both entries. UI-owned files are unchanged from main. After this merge, no local or remote branch has commits outside `main`. [AGENT_INTEGRATION.md](AGENT_INTEGRATION.md) records the boundary and evidence.

Verification of `1b0cd70` from a clean checkout (`artifacts/gameplay/final/main-merge-1b0cd70/`, git-ignored):

- **Passed:** typecheck, lint, 300/300 unit tests in 61 files, the production build, chapter solution and draft replays (draft hashes unchanged) and the A5 honesty audit.
- **Chapter 2–3 bots:** reckless 100/100 caught in each chapter; frozen 8/8 never caught.
- **Browser:** 81 of 84 cases pass across all 30 non-parity spec files, including main's UI/UX and throw-aim specs. One known SwiftShader skip. Two failures: the draft-7 desktop route, where the hunting creature's cry breaks the gallery glass first, and the gallery-checkpoint capture provocation. Both also fail on unmerged `main`: rerun twice each, `cdc8945` failed each test once, while `1b0cd70` failed the desktop route twice and passed the checkpoint test twice (`d7-compare/`). They are older draft-7 problems (GAMEPLAY_HANDOFF.md, priority 5), not merge regressions.
- **GPU parity:** 16/16.

A read-only review of the merge found no merge defect. It found stale docs (corrected in the next commit) and two older UI classification bugs in `src/ui/room-chrome.ts`, left to the UI owner. Production deploys from `main`. This integrates ongoing development; it is not a complete game or phone/performance acceptance.

## 2026-10-16 — Gameplay dynamics branch: creature v3, phone movement, chapters 1–3, drafts

Branch `codex/gameplay-dynamics` (base `831db9a`, pushed; fully merged into main, up to `b48cdc1` through merge `c917a77` and the rest through merge `1b0cd70`) deepens existing content only. **No new chapter was added, and the campaign is not complete.** The full account is in [GAMEPLAY_HANDOFF.md](GAMEPLAY_HANDOFF.md).

- **Creature behaviour v3.** One belief per heard sound episode, listening pauses between strides, active search on foot and slow alert decay ([CREATURE_DYNAMICS.md](CREATURE_DYNAMICS.md)).
  - A bounded, distance-scaled return home.
  - A 1 mm capture contact tolerance.
  - A world-side contact slide, so a player can no longer pin the creature.
  - Hearing, thresholds and the information boundary are unchanged, and the A5 honesty audit passes.
- **Phone movement.** A floating analog stick with gait tiers, press-acting Clap and Interact, doorway assist and a zoomed follow camera on narrow touch screens ([TOUCH_MOVEMENT.md](TOUCH_MOVEMENT.md)). This is Chrome emulation only; no real phone has run it.
- **Chapters 1–3, redesigned** (merged from the opening branch).
  - Arrival hides its exit until sound reaches it.
  - Behind the bars has a closed short lane and a mostly-sneaked long lane.
  - Fallen stones has a stone decoy and loose stones that can be picked up.
  - Two adversarial loophole passes closed the routes they found in chapter 2. Chapter 3's stone is still not needed: a single clap draws the creature off its post. That is recorded as open (owner decision).
- **Drafts.** A guarded echo chapel for chapter 5 (reckless 93/100 caught, no escapes) and checkpoints for drafts 4 and 7.
  - Draft 4 still fails its danger criterion (69/100); six redesign candidates were probed and retained as failures.
  - Draft 7's desktop browser route failed in every final full-suite batch: the creature's cry reaches 96.5 % of the glass's break threshold.
- **Tooling.**
  - The chapter probe has a `run` arm and refuses arms or routes it cannot honour.
  - Runners record the commit and a shared source fingerprint, and re-check them during runs.
  - A silent bot-process crash is retried once and recorded.

Final verification at `05c4141`, run from a clean worktree:

- **Passed:** typecheck, lint, 300/300 units, G1/G4 and the A5 honesty audit.
- **Draft replays:** unchanged.
- **Chapter 2–3 corpora:** 100/100 caught in each chapter; frozen 8/8 safe.
- **GPU parity:** 16/16.
- **Browser:** 77 of 81 cases passed, with 1 known SwiftShader skip and 3 failures. Two are draft-7 routes: the glass broken by the creature's cry (fails in every full batch), and a capture provocation that passes on rerun; one was a missing ffmpeg binary. The owner allowed the download afterwards, and that spec now passes (1/1 at `4ea40d4`).

The handoff lists the reports and their hashes. No real-phone, human or 60 fps evidence was produced.

## 2026-10-15 — Concurrent UI/gameplay integration

At the user's request, the committed UI/UX snapshot `1be99dd` and pushed gameplay snapshot `b48cdc1` are combined in a separate integration checkout. Both merges are conflict-free. Typecheck, lint, all 274 units, production build/provenance and player-text audit pass; all 14 focused browser cases have passing results across the initial run and targeted recheck. Two test assumptions were corrected (opening readiness and an authored wall landing); no runtime change was needed. [AGENT_INTEGRATION.md](AGENT_INTEGRATION.md) records exact commit boundaries and combined evidence. Active agent worktrees and uncommitted edits remain untouched. This is integration of ongoing development, not completion of the game or its phone/performance acceptance.

## 2026-10-15 — Large echo hall and phone-hosting setup

The new isolated chapter-five draft uses a 256×224 field and the complete five-field, three-class physical solver. Twelve full moving-creature worlds compare stone/moss perimeters at three source positions, with claps and quiet controls. The independent saved-ear audit reproduces 7,200 decisions. Southwest paths separate by 5.245 m. A subsequently authored ordinary crossing exits with claps in stone but is blocked in moss; both quiet controls exit. All four complete route arm payloads repeat exactly in the maintained runner, including traces and final-field hashes. Two fresh production draft replays finish without hunt/capture and match exactly. No source, threshold, behavior or physical resolution was reduced.

Typecheck/lint, all 236 units and production build/source/asset verification pass. The build audit records 1,539,106 bytes, zero banned terms and 95 non-title strings. All four focused browser tests pass: ordinary desktop/touch routes and independent GPU-world/four-restore comparisons on both backends. Gameplay decisions/player states agree exactly, creature positions match, and the worst normalized field/sensor error is below `6.1e-7`. [CHAPTER5.md](CHAPTER5.md) records source snapshots, controls, local software/fake-audio scope and unfinished teaching/pacing/danger/fairness/phone acceptance.

Both exported ordinary browser routes also finish in fresh CPU processes with all commands consumed and no hunt/capture. Their input timings differ (473 desktop ticks, 511 touch), so their final hashes legitimately differ. The 321-file evidence manifest binds the original physical experiments, measured-source snapshot, current runtime, local checks and inspected captures. It does not establish full-chapter or cumulative acceptance.

The user's live local preview is running on port 5173. A Vercel configuration and [phone-playtest runbook](VERCEL.md) prepare Git-based HTTPS hosting. The user observed `EBADENGINE` when deploying older commit `665634b` with Vercel's Node 24.21/npm 11.19. Configuration fix `4975678` was pushed separately during frozen-build browser execution. The hosted installation alone permits Vercel's managed versions; exact dependency locks and local strict engines remain intact. A successful hosted build has not yet been verified, and the personal-phone route does not imply 60 fps acceptance.

## 2026-10-15 — Stable listening turn and current gameplay regression

The ordinary creature now holds its entry head angle, turns once after 0.2 seconds and holds that second angle through its 1.2-second listening interval. Repeated eligible onsets still hunt immediately. Physics, sources, hearing thresholds, movement speeds and capture rules are unchanged. Brain checkpoint version 2 retains the listening anchor; explicitly supported old brain checkpoints continue under the new policy. [MONSTER_LISTENING.md](MONSTER_LISTENING.md) records migration details and retained failures.

The repeated 42-world comparison now resolves the second ordinary clap at all seven positions; independent saved-ear audits reproduce 15,120 decisions. Continuous hum remains unresolved, and maximum paired body-path separation is only 0.105390 m. This does not complete chapter five or establish an echo escape. The old baseline remains intact.

All 235 units, typecheck/lint, 22 paired fresh-process CPU replays across 11 prototype/draft/chapter levels, A5's 5,200 paired decisions, both standard software GPU suites and the two new ordinary desktop/touch head-turn tests pass. The full reckless corpus catches 100/100 in each of chapters two/three, and four 30-second frozen controls remain uncaught even when room sound drives the creature into contact. Chapter three's authored replay now waits 48 ticks longer before crossing; its no-throw counterfactual remains blocked. These are scoped checks; campaign/draft browser and complete restore results are recorded in MONSTER_LISTENING.md as they finish.

A fresh read-only Sauce audit succeeds with 54 matching ended jobs and zero active. The last allocation failed for zero public-device concurrency; no new phone allocation or account change was attempted. Real-phone and full-game performance acceptance remain open.

The completed browser regression adds 12 passes and one confirmed Windows software WebGPU canvas skip, covering chapters 1–3, both draft routes, both independent GPU worlds/four restores per draft and encounter respawn. Together with the new head-turn tests, 14 cases pass across two runs. Respawn measures 1,036 ms locally. Historical captures are preserved; representative new captures were inspected. The 350-file evidence manifest binds source, reports and captures; no cumulative milestone or phone/performance result is claimed.

## 2026-10-15 — Echo fixture transferred to ordinary moving-creature worlds

Added a guarded chapter-five development runner and independent saved-ear brain audit. Forty-two full CPU worlds compare the qualified north reflector with an otherwise identical absorbent room at seven player positions, using silence, ordinary claps and the production hum. Every quiet control is silent/asleep; all audible arms wake the creature. The audits reproduce 15,120 complete blind-brain decisions, and eight corrupted reports are rejected. Physics, sounds, hearing and behavior remain unchanged.

The gameplay result is not sufficient: paired creature paths differ by at most 0.103627 m, closest player approach is unchanged in every pair, and no audible arm has a resolved eligible detection. No escape or chapter pass follows. [CHAPTER5.md](CHAPTER5.md) preserves the exact initial/follow-up outcomes and identifies the short listening/head-sampling sequence as the next investigation. The 24 Hz hum uses an analog command value rather than an exact UI slider step, so a future playable route also needs a selectable pitch and fresh verification. No playable chapter or phone/performance claim is added.

Final typecheck/lint and all 232 unit tests pass. The 166-file ignored evidence manifest binds measured code, reports, audits, negative controls and comparisons. No runtime source or browser asset changed, and no browser/GPU/phone suite was repeated.

## 2026-10-15 — Echo direction fixture and audited verification

Completed seven perimeter-layout screens and full-corpus follow-ups while preserving the detector, sounds, corpus, head movement, score clock and physical solver. The four-cell absorbent section in the north reflector passes a fresh 200-case A1/A2 measurement: open median 0.628221°, echo median 1.658204°, ratio 2.639523×, no missing estimates. Fresh large references and open observations match the historical A1 run exactly; every new echo sample/observation/final-field hash matches its independent development run. The full all-moss control stays near the open result at 1.034248×. [ECHO_LAYOUTS.md](ECHO_LAYOUTS.md) preserves failed layouts, the initial diagnostic storage-guard error, exact evidence and limits.

All 10,800 fresh echo observations reproduce in the saved-ear audit. Legacy auditing still reproduces 148 missing cases. Verifier ingestion now requires the audit of the exact report bytes and checks complete frozen trial rows, coverage, medians, controls and gate labels. Actual new/legacy reports ingest with their correct passing/failing outcomes; seven corrupt candidate reports are rejected. The full unit suite passes 232 tests. Runtime gameplay/hearing/physics are unchanged; no browser, GPU, phone, performance or clean cumulative result is newly claimed. Chapter-five gameplay and M4.5 remain unfinished.

## 2026-10-15 — Moving-creature folded-passage draft

The eleven-expansion candidate now runs as `room.html?draft=4`, outside Continue and campaign progression. Six stationary full-world arms establish the intended contrast: both deep hum and clap wake the creature in the matched plain passage, whereas only deep hum wakes it in the expanded passage. Quiet controls remain asleep. Two corrected ordinary CPU routes exit without hunts/captures, and 9,280 saved moving-pose hearing observations reproduce in an independent audit. Two fresh production replays of the generated content have identical complete-world hashes. [CHAPTER4.md](CHAPTER4.md) records the unchanged physical rules, retained initial route failure, evidence and remaining acceptance work.

All 231 unit tests, typecheck and lint pass. The initial 230/231 unit result retains a fixture error from passing extra point properties to the strict route schema; only the fixture changed. Both independent GPU-world comparisons pass, including four restores each and matching player/creature decisions. Final desktop/touch UI cases pass with normal controls, restart and Continue isolation. The touch route needs two short detours; four earlier failed touch approaches are preserved. Captures were inspected, with provisional visual quality explicitly retained. Both exported routes repeat exactly in fresh paired CPU processes, completing with zero hunts/captures; source guards remain intact. Sauce authentication succeeds and the inventory shows zero active matching jobs; the preceding allocation failure was zero public-device concurrency, not a rejected credential. No phone or performance pass is inferred.

## 2026-10-14 — Cloak against the full listener

Completed sixteen full CPU worlds comparing still/walking controls with and without ordinary cloak use at four fixed distances. Movement and emitted source timing/cells match, wrapped footstep amplitudes are exactly one quarter, and silent controls remain silent/asleep. All walking arms still cause investigation: the cloak has not demonstrated a stealth solution in this open-floor scenario. No arm hunts or captures in the fixed interval, including the unwrapped positive controls. [CLOAK.md](CLOAK.md) records the full outcomes and limits.

All 4,800 production brain decisions match a second brain fed only permitted samples/pose/route/self-sound inputs. A separate saved-report audit reproduces them, and five corrupted-report controls are rejected. Typecheck/lint pass. Runtime/physics/hearing and browser assets remain unchanged; no additional unit/browser/phone acceptance is claimed. Chapter-six work must combine the item with measured environmental masking and a real route.

## 2026-10-14 — Temporary cloak gameplay

Implemented the required temporary muffling item with ordinary interaction, one use, ten simulation seconds, smooth source-gain fades, coherent version-5 world checkpoints and a safe room linked from the quiet room. It affects player steps/claps/humming and their optional local feedback; distant impacts and existing travelling fields remain unchanged. [CLOAK.md](CLOAK.md) records provisional choices and evidence. Chapter-six encounter integration remains unfinished.

The full unit suite passes 199 tests; the final extracted gain helper also passes all three focused cloak tests. Four prototypes and chapters 1–3 complete fourteen ordinary CPU replays in fresh paired processes, with no hunt/capture and matching final states. Every pre-existing world's hash matches the prior Bell Room regression. Initial desktop/touch-emulated cloak tests pass pickup, pause, expiry and restart. The wider browser follow-up found obsolete two-link Bell Room expectations after adding a third prototype link; final follow-up evidence is recorded in CLOAK.md and VERIFICATION.md.

Final browser follow-up passes all four Bell Room/cloak cases with the corrected three-link expectation and unchanged gameplay assertions. The preceding wider run passed the other seven cases, so nine distinct scenarios have passing final-build evidence across these runs. The complete suite was not rerun. Build audit reports 548,465 bytes and zero banned matches across 65 non-title strings. Desktop/portrait captures were inspected; final art and real-device coverage remain open.

## 2026-10-11 — Implementation planning

**Request:** think deeply and make an implementation plan for the supplied brief.

**Completed preparation:**

- Read the full attachment and inspected `D:\Standing Wave`.
- Confirmed the workspace was empty and was not a Git repository. No workspace or drive-root AGENTS.md was found at the inspected paths.
- Copied the complete attachment verbatim to `docs/SPEC.md`.
- Created the checkbox implementation plan, proposed decision record and this progress log.
- Independently reviewed numerical feasibility, browser/audio architecture and requirement/test consistency.
- Consulted primary technical specifications and official browser/hosting documentation; links are recorded next to the relevant decisions.
- Identified early proof points: CPU gates, independent GPU parity, the complete maximum-domain performance path, deterministic sensor delivery, and useful field-derived stereo.

**Verification performed:**

- Original attachment and SPEC.md SHA-256 both equal `5B92A58EAB84983FF3A7CB60A2281A32379F0495AA9D2857F5FC82BE60C91DBA`.
- Numerical values are planning calculations, not simulation measurements.
- Independent review confirmed grid/CFL/ear-delay/workload arithmetic. Review corrections preserved required items, included auxiliary state in source attribution, rejected benchmark passes from slowed simulation, and kept unheard-player fairness unresolved separately from finite frozen tests.
- No runtime code exists; no installation, build, physics test, browser playtest, GPU benchmark or `npm run verify` has been run.
- No milestone is complete. No Git commit or remote push was made because repository initialization is planned work, not part of this planning-only request.

**Known issues / unresolved decisions:**

- Cumulative milestone verification needs an explicit interpretation of the brief's all-gates requirement before M0 can be declared complete.
- Exact source colors require provenance state beyond one stored scalar; the proposed decomposition must be accepted and benchmarked.
- The finale's no-hunt solution and the frozen-player gate need the recorded contract resolutions before their dependent implementation.
- Field speed versus literal player outrunning remains a design tension.
- Offline reload cannot be guaranteed when persistent storage is denied; active-session play still must work.
- No hardware capability, Safari coverage, target GPU performance or audio quality has been established.
- Full CPU campaign/bot verification may be expensive; M1 includes throughput measurement before scheduling claims.

**Next step, if implementation is requested:** read all four documents, resolve the M0 verification contract, and begin M0.1–M0.3. Preserve the mandatory stops after M3 and M5. Do not interpret this progress entry as permission to begin implementation.

## 2026-10-11 — Private repository setup

**Request:** initialize the project and create a private GitHub repository.

**Completed:**

- Initialized local Git on `main`.
- Created [MichaelAchugwo/standing-wave](https://github.com/MichaelAchugwo/standing-wave) and confirmed GitHub reports `PRIVATE`.
- Configured `origin` with the repository's credential-free HTTPS URL.
- Set repository-local author identity from the authenticated GitHub profile, using its GitHub noreply email.
- Added README, ignore rules and line-ending attributes that preserve the supplied specification verbatim.
- Marked only M0.2 complete; application code, tooling, tests and all milestone acceptance remain outstanding.

**Checks:** reviewed the planned tracked files for credential/confidential-content indicators; no findings. Initial commit and remote synchronization are verified as the final steps of this setup task. No application tests exist yet.

**Next:** resolve M0.1's verification contract and implement M0.3 onward when development is requested. Keep the review stops after M3 and M5.

## 2026-10-11 — Live graphics capability verification

**Request:** verify hardware-accelerated WebGPU in the current development environment.

**Result:** hardware-accelerated WebGPU is unavailable in this environment under the tested default Chrome configuration.

- Tested installed Chrome 154.0.8037.99 in both normal and headless mode with isolated temporary profiles and a loopback HTTP diagnostic page. Neither run used GPU-enabling, blocklist-bypass or software-renderer override flags.
- Both runs reported a secure context and an exposed `navigator.gpu` API, but `navigator.gpu.requestAdapter()` returned `null`.
- Chrome graphics diagnostics reported `webgpu: unavailable_software`, with Microsoft Basic Render Driver as the detected rendering device.
- The planned four-value WebGPU compute/readback test could not run because no adapter was available. It is **environment unavailable**, not passed.
- WebGL2 context creation and `EXT_color_buffer_float` succeeded, but the renderer was ANGLE over Microsoft Basic Render Driver (D3D11), a software path. This does not establish fallback solver correctness or target performance.
- Independent Windows inventory identified an OpenStack virtual machine with basic/remote display adapters and no exposed Intel, AMD or NVIDIA GPU.
- Raw local diagnostics and the temporary probe script are under ignored `artifacts/hardware-probe/`; they are not committed. The initial diagnostic launcher was adjusted for Chrome's relaunch behavior before the two successful capability runs.

**Implication:** tooling, CPU physics and available software-rendered browser tests can proceed here. Hardware WebGPU validation and the target frame-rate gate require a GPU-backed environment. This check does not complete M0.5 or any physics, GPU parity or performance gate.

## 2026-10-11 — SwiftShader WebGPU experiment

**Request:** try the proposed software WebGPU configuration on the existing OVH VPS.

**Result:** WebGPU adapter creation, device creation and a basic compute/readback test passed through SwiftShader in both normal and headless Chrome 154.0.8037.99.

- Launched fresh temporary profiles against a loopback HTTP diagnostic page with `--enable-unsafe-webgpu --use-webgpu-adapter=swiftshader`; headless mode additionally used `--headless=new`.
- Both adapters reported vendor `google`, architecture `swiftshader`, and `isFallbackAdapter: true`.
- The four-element unsigned integer WGSL operation `x * 3 + 1` returned the expected `[4, 7, 10, 13]`. Both runs had a null validation error and an empty uncaptured-error list.
- Chrome's graphics feature summary still reported `webgpu: unavailable_software`. The actual adapter and compute result establish that the explicit software path works despite that general status.
- Reports are saved locally at `artifacts/hardware-probe/swiftshader-headless-report.json` and `artifacts/hardware-probe/swiftshader-headed-report.json`. These and the temporary diagnostic script remain ignored by Git.
- Normal browser settings and system drivers were unchanged. The isolated browser sessions were closed after testing.

**Implication:** software WebGPU execution is available for functional development here. This small integer compute check does not establish float-field solver correctness, render correctness, CPU/GPU parity, hardware acceleration or 60 fps performance. Hardware gates still require a GPU-backed environment. No milestone acceptance was marked complete.

## 2026-10-11 — Implementation begins; full PC and phone requirement

**Authorization:** implement the plan using SwiftShader for testing. During this work the user required full phone gameplay and selected current midrange Android Chrome/iPhone Safari as the mobile baseline. REQUIREMENTS.md records these changes without changing SPEC.md's original bytes. PLAN now makes touch mandatory by M3 and actual phone release evidence mandatory by M7.

**M0.1:** implemented a 29-gate manifest with preserved thresholds, evidence validation, prerequisites, eight M0 checks and 21 later gates. Scoped verification is explicit; the default release command cannot pass missing features. Software evidence cannot become a target-hardware pass. Contract unit tests challenge invalid measurements, missing coverage and emulated phone evidence; those synthetic tests do not implement physics/gameplay gates.

**Implementation validation so far:** local lint, typecheck, production build, 72 unit tests and eight browser tests pass. WebGPU Float32 compute and WebGL2 Float32 drawing return the expected values. The complete static artifact is 16,695 bytes. The first Playwright run failed its forced WebGPU case because of Playwright's automatic ANGLE flag; removing only that argument restored SwiftShader adapter discovery with the sandbox enabled. A one-line type-import lint issue was also corrected. Failed attempts are not counted as passes.

**Scope:** this is an entry/capability screen and deterministic/tooling foundation, not a playable room. CPU physics, GPU solver parity, field rendering/audio, gameplay, monster and chapters are still unimplemented. Touch tests exercise the foundation screen in Chrome emulation, not real mobile Safari or Android hardware. No Colab runtime or target GPU was used. Clean-checkout validation and task commit identifiers will be recorded below when complete.

### M0 completed implementation and clean-checkout evidence

**Implemented tasks:**

- M0.3: pinned the compatible strict TypeScript/Vite/Vitest/ESLint/Playwright toolchain and lockfile. No runtime library dependencies.
- M0.4–M0.5: procedural entry screen, real Float32 graphics probes, fallback/forced/unsupported behavior, relative static assets and nested hosting.
- M0.6: integer clock, resumable seeded RNG, canonical hashes, strict command/replay/level/material schemas and a built, audited player-text catalog. Seven semantic inputs accommodate both PC and touch; hold/release/cancel prevents accidental throws.
- M0.7: actual command and per-test evidence feed eight foundation gates. The full ledger has 29 gates, including mandatory touch gameplay and physical phone release evidence. The runner rejects stale reports, missing fallback coverage, browser retries/skips, missing audit attachments and source changes during verification.
- M0.8: documented run/deploy/clean-checkout workflows, current browser/device coverage and credits. Reviewed PC and phone screenshots. Enlarged phone text uses relative font sizes; a 200% test checks computed font size, actual text bounds, touch retry and reload recovery.

**Verified code revision:** `0132c71da9d95aff31d6082379d982bcbcbc8718` in the separate local clone `artifacts/clean-checkout-m0-31b68b3/` (directory retains its original creation name; checked-out revision is `0132c71`).

| Check | Actual result |
| --- | --- |
| `npm ci` | Installed 136 packages; npm audit reported 0 vulnerabilities. |
| `npm run verify -- --milestone=M0` | Exit 0; clean checkout; 8 M0 gates passed, 21 future gates not implemented. |
| ESLint / strict TypeScript / build | Passed. |
| Vitest | 72 passed, 0 failed, 0 skipped. |
| Playwright | 8 passed, 0 failed, 0 skipped, 0 retries; Chrome 154.0.8037.99. |
| WebGPU / WebGL2 | Actual Float32 compute/draw readback passed through software adapters; no hardware claim. |
| Runtime console/network | 0 console/page errors, 0 cross-origin requests, 0 failed asset requests in the tested cases. |
| Complete `dist/` | 16,802 bytes; relative static assets; no gameplay/audio assets yet. |
| Phone emulation | Portrait/landscape and 200% text passed; minimum tested button dimension 51 CSS px, no horizontal overflow; touch retry and reload passed. |
| Default `npm run verify` | Exit 1, intentionally incomplete for the same 21 missing future gates; all implemented checks passed again. |
| SPEC provenance / credential scan | Original SHA-256 unchanged; tracked-file credential pattern scan found no matches. |

The initial clean run at `31b68b3` passed before the text-scaling improvement; the final clean run above covers that correction. Local report copies are `artifacts/m0-clean-report.json` and `artifacts/release-incomplete-report.json`. Detailed command logs, fixture/source hashes, browser and unit reports, and bundle inventory are in the clean clone's ignored `artifacts/verification/` run directories. Captures are under ignored `docs/shots/m0-threshold.png` and `docs/shots/m0-phone.png`; they are not Git assets.

**Task commits:** `141211b` contract/phone scope; `200ab74` toolchain; `2fa1958` graphics probes; `01fc995` deterministic foundations; `877d530` responsive screen/browser checks; `c3946cc` verifier/audits; `31b68b3` workflow/credits; `0132c71` enlarged phone text/reentry. This final progress update changes documentation only, not the executable inputs tested above.

**What the player can do:** open the entry screen, check graphics support, retry using mouse/keyboard/touch, and receive an accurate unsupported or potentially-slow message. There is no gameplay button or simulated room yet.

**Known gaps:** physical iPhone/Android, Firefox/Edge/Safari and target-hardware performance are unverified. Full touch controls, mobile audio/lifecycle, offline caching and every physics/gameplay gate remain required work. Colab is researched only; no account or runtime is connected. Source attribution, sound-speed/product tension and the later fairness/finale contracts remain visible in PLAN/DECISIONS.

**Next authorized step:** M1.1, derive the CPU update/energy and freeze analytical fixture measurements before implementing/tuning the CPU solver. Do not begin gameplay before all P1–P6 gates pass. Preserve M3 and M5 user review stops, and the new full-phone requirements throughout.

## 2026-10-11 — Colab CLI installation and live GPU access

The user authorized installation, interactive Google login and H100/G4 access tests, and then specified H100 first for future attempts. Installed official `google-colab-cli==0.7.4` using uv in the existing Ubuntu-24.04 WSL distribution with Python 3.12.3. `colab version` confirmed 0.7.4. Google login was completed by the user in a separate terminal; authentication and runtime metadata remain in the Linux user's home, outside this repository.

Added `tools/colab/probe.py`, a bounded, dependency-free access probe using an existing Torch installation where available. It queries selected NVIDIA identity fields and runs actual Float32 arithmetic on `cuda:0`, with readback of `[-0.625, 0.25, 1.125, 2.375]`. It also inventories existing Vulkan/Chrome support without installing anything. Missing tools and failed calculations never become passes. A local negative-path run returned exit 2 as intended, and a separate agent reviewed the script before allocation.

| Attempt | Observed result |
| --- | --- |
| H100, attempted first | Allocation failed with HTTP 503 Service Unavailable before the script ran. Server assignments afterward matched the pre-test state. This does not establish permanent unavailability or lack of entitlement. |
| G4 | Allocated NVIDIA RTX PRO 6000 Blackwell Server Edition; driver 580.82.07; reported memory 97,887 MiB. |
| G4 CUDA operation | Passed through Torch 2.11.0+cu130 / CUDA 13.0, with exact expected four-value readback; probe exit 0. |
| Remote browser/Vulkan inventory | No Chrome executable in the queried PATH names, no `vulkaninfo`, and no ICD JSON files under `/usr/share/vulkan/icd.d`. These observations do not prove Vulkan is unsupported. WebGPU was not tested. |
| Runtime cleanup | `colab run` omitted `--keep` and reported termination. A fresh server assignment listing confirmed only the unchanged pre-existing runtime remained. No user runtime was stopped. |

The script execution limit was 90 seconds, with shorter subprocess bounds. No dependency or driver installation was made in the remote runtime. No compute was purchased or subscription changed; a short allocated runtime can consume existing compute units. Account balances, credentials, session identifiers and proxy details are not committed. Reproduction commands and the H100-first preference are in `tools/colab/README.md`.

This proves remote G4 GPU access and a small CUDA calculation only. It does not change the M0 game evidence, satisfy any later solver/graphics gate, or prove phone performance. Remote Chrome/Vulkan setup and a real WGSL dispatch remain necessary before claiming hardware WebGPU. The next game implementation step remains M1.1.

## 2026-10-11 — Complete implemented suites on hardware Colab; documented workflow

**Request:** find and execute a way to run complete tests on Colab, use online research where useful, and document the work well. This work runs every currently implemented check; it does not substitute for implementing future physics/gameplay/phone gates.

**Outcome:** a fresh, clean checkout of **`77d97bc370fd82739ce0737b01f5670e5bf73565`** passed all M0 checks on an actual NVIDIA GPU. The separate full-release invocation passed the same eight implemented gates and correctly returned exit 1 for 21 unimplemented future gates. The remote runner returned exit 0 with `implemented_checks_passed: true` and `complete_release_passed: false`.

### Environment and execution

- Tried H100 first again for the suite job; allocation returned HTTP 503 before any tests ran. G4 fallback allocated **NVIDIA RTX PRO 6000 Blackwell Server Edition**, driver **580.82.07**, reported memory **97,887 MiB**.
- Runtime: Ubuntu 24.04.4, Linux 6.6.122+ x64; Node **24.19.0**, npm **11.17.0**, Playwright **1.64.0**, Chrome **155.0.8059.39**; NVIDIA Vulkan **1.4.312**.
- Followed official Chrome/Chromium Colab GPU guidance, adapted to the actual driver. Extracted the matching NVIDIA userspace libraries to a private prefix using a verified archive, without installing/replacing the kernel driver. The provisioning report records package/archive hashes.
- `run-tests.py` cloned the uploaded Git bundle into a new directory at the exact commit, used a fresh HOME and restricted environment, ran `npm ci`, then `npm run verify -- --milestone=M0` and `npm run verify`. Both hardware commands ran under separate authenticated Xvfb instances; Chrome stayed headless. Initial and final source status were clean.
- Execution occurred **20:21:32–20:21:51 UTC**. The explicit Colab-only sandbox opt-out applies to this isolated root runtime and localhost project content; local Windows tests retain the sandbox.

| Check | Final observed result |
| --- | --- |
| Lint / strict TypeScript / build | Passed in both verifier invocations. |
| Unit suite | **72/72 passed** in each invocation. |
| Browser suite | **8/8 passed** in each invocation; zero failures, skips, flaky results or retries. |
| M0 gates | F1–F6, U1 and U2 passed; scoped verifier exit 0. |
| Full-release ledger | Eight passed, 21 `not-implemented`, zero failed gates; verifier exit 1 retained. |
| WebGPU | Real WGSL Float32 dispatch/readback passed; vendor `nvidia`, architecture `blackwell`, non-fallback adapter, `software: false`. |
| WebGL2 | Real RGBA32F draw/readback passed through ANGLE/NVIDIA Vulkan, `software: false`. |
| Both numerical outputs | Exact `[-0.625, 0.25, 1.125, 2.375]`. |
| GPU startup evidence | NVIDIA renderer before/after each test; every observed GPU process crash count was zero. |
| Browser audits | Zero console/page errors, cross-origin runtime requests or failed asset requests in the exercised cases. |
| Phone emulation | Portrait/landscape touch, 200% text and entry-screen re-entry passed; minimum tested button dimension **49 CSS px**, no horizontal overflow. This is Chrome emulation, not physical phone acceptance. |
| Build size | Complete production output **16,802 bytes**. |

### Failures retained and environment correction

The first clean hardware attempt at `26ad3fdd92aba85e765168c143ffdd44d797f4b9` failed three browser tests in each verifier invocation: initial WebGPU adapter discovery and initial WebGL2/fallback context use. NVIDIA Vulkan enumeration by itself did not establish functioning browser graphics.

The CDP `SystemInfo.getInfo` fixture at `43a4d09a9405a08374bbc6391d860574c2171707` recorded the hardware renderer and crash count, but the first M0 WebGPU test still failed (7/8 browser tests passed). Its later full-release browser invocation passed 8/8. This mixed run was retained as failed overall. No result was assembled from favorable portions of different invocations.

Fresh-HOME/browser diagnostics compared CDP-only startup, a blank compositor frame, and headed Chrome. The first virtual-display diagnostic omitted the temporary Xauthority path from its environment allowlist and failed X11 authorization; it was retained as a harness setup failure. After correcting that diagnostic environment, **30/30 independent browser launches passed**: five WebGPU and five WebGL2 trials for each configuration, with numerical/hardware/error/crash assertions unchanged. All trials used the same allocated VM, so they are cold browser/HOME evidence, not 30 independent GPU allocations.

The maintained runner now creates an authenticated display after filtering the environment, checks `xvfb-run`/`xauth` availability, and records its display mode. Chrome remains headless. There are no added application warm-ups, arbitrary sleeps, retries or relaxed assertions. The subsequent final clean run passed both complete implemented suites. The underlying browser/driver defect was not proven; future environments still require their own verification.

### Evidence, integrity and cleanup

All raw data remains under ignored `artifacts/colab/`. The final archive SHA-256 matched the remote runner, and **all 55 manifest entries** passed size/hash checks with an exact file inventory. Reports identify the clean source commit, browser/driver adapters and both verifier outcomes. The final extracted reports are in `artifacts/colab/xvfb-hardware/evidence/`; screenshots and logs are included.

| Retained artifact | SHA-256 |
| --- | --- |
| `failed-hardware-evidence.tar.gz` | `18ae10032bf2ea7d43c80d69a3c8e022142ee7c7dab98862b736f2f998a3e1f0` |
| `cdp-hardware-evidence.tar.gz` | `079d6bd17dcfa759be048bf08b77c0ec3d332ea875d8dd848ea507eac01ba285` |
| `cold-matrix-first.tar.gz` (diagnostic authorization failure) | `afbf50ded309880a878b78eb24cc8dfe0de8f83e29b43091b9e32b723d439480` |
| `cold-matrix-xvfb.tar.gz` (30 successful diagnostic launches) | `6c3cfc25fb0e97e971c502bfb8e04fce2a4b988b22f6c6fc7261bed5a42395e7` |
| **`xvfb-hardware-evidence.tar.gz`** (final clean verification) | **`8cc46f37e05f45760f56631e571b40d6c1a83f9aa7ee1753da9541d824e4b07f`** |

Downloaded evidence before issuing `stop` only for the exact task-owned suite runtime. The CLI reported termination; subsequent server inventory and usage checks reported **zero active assignments and 0.00 units/hour**. A runtime present at the beginning was also absent at the final check; no stop command targeted it, and the reason for its disappearance was not established. No credentials, OAuth/session data, account balances, proxy details or generated media were committed.

The [operator runbook](../tools/colab/README.md) contains source bundling, H100-first allocation, provisioning, test execution, evidence download, archive/manifest verification and cleanup. [COLAB_TESTING](COLAB_TESTING.md) explains architecture, failure interpretation, version limits, privacy and troubleshooting. The runner's environment/command/failure paths and runbook integrity examples were checked independently. `git diff --check` and credential-pattern scanning passed; SPEC's original hash remains unchanged.

**Remaining:** all 21 later release gates, including solver parity, game/audio/campaign work, representative PC performance and actual Android Chrome/iPhone Safari acceptance. Colab is additional Linux/NVIDIA functional coverage and does not satisfy those missing gates. Documentation changes after the tested source revision do not change executable test inputs. The next authorized game implementation step remains M1.1; M3 and M5 still require user review.

## 2026-10-11 — Phone wording and pre-M1 GPU feasibility fixture

The unsupported-browser help now asks players to try an up-to-date browser on their **phone or computer** with graphics enabled. The production build and the three relevant existing browser checks passed (unsupported state, visible/accessibility copy and phone layout/text scaling).

Added an isolated developer benchmark before M1 layout decisions: 704 × 576 cells, normalized staggered pressure/velocity, 14 substeps and 28 GPU passes per batch, with scalar and three-component variants on WebGPU/WebGL2. Three components use four storage lanes; memory and nominal shader traffic reflect that padding. It includes a small Float32 oracle, full-state finite/nonzero readback, raw timings, per-trial adapter metadata, build/source hashes and exportable JSON. It omits the full solver's materials, absorption, sources, sensors, drawing, audio and gameplay; no release gate is passed by this fixture.

Local checks: lint, strict TypeScript, build and all **75 unit tests** passed. All four final short software benchmark cases executed successfully with zero browser console/page/network errors; their short CPU comparisons met the fixed exploratory tolerance. Software timing is not target-device evidence. The initial diagnostic retained a favicon 404; adding an embedded empty favicon removed that audit failure. Subsequent evidence checks rejected deliberately stale source and modified build assets before running. Final local diagnostic: ignored `artifacts/perf-preflight/evidence-corrections-quick.json`.

[PERFORMANCE_PREFLIGHT.md](PERFORMANCE_PREFLIGHT.md) explains the workload, duration, timing overhead and feasibility limits. [REAL_DEVICE_TESTING.md](REAL_DEVICE_TESTING.md) records researched free physical-phone providers and owned-device routes with primary sources. PLAN now moves this investigation ahead of M1 and consistently retains **60 fps / p95 ≤16.7 ms** on the required phone class. Colab sustained measurements and real Android/iPhone/Iris Xe measurements are still pending at this entry; provider sign-up is not test evidence.

## 2026-10-11 — Sustained G4 and first physical-phone performance evidence

The full-size preflight now has standard-duration G4, Galaxy S23 FE and iPhone 15 measurements. [PERFORMANCE_RESULTS.md](PERFORMANCE_RESULTS.md) is the consolidated measurement record, with per-trial tables, precise source commits, raw evidence paths/hashes and limitations. Documentation is updated alongside test execution; historical pending entries above retain their original scope.

H100 was tried first and returned HTTP 503. The G4 fallback completed all four API/component cases, each with three 10-second warm-ups and 60-second measured trials, at clean source `3e477b99d037959cdb0e88889e641ce1d199ad8e`. All twelve trials met the bare budget. Numerical/state checks, NVIDIA hardware identity and empty browser audits passed. Downloaded archive and all 37 manifest entries were verified; the owned runtime was stopped and inventory showed zero active sessions. The maintained Colab preflight wrapper and its runbook preserve this workflow, with locally reviewed path/description improvements clearly separated from the archived executed wrapper.

The user connected Sauce Labs credentials interactively; Windows DPAPI keeps them outside the repository. The private tunnel initially passed readiness/connectivity checks, but public trial devices rejected it pending an organization waiver. No waiver/account setting was changed. The successful alternative transfers the verified compiled benchmark directly through WebDriver into a fresh HTTPS browser document, without publishing a site. It tests device GPU execution, not deployment, network/offline behavior or the full game. Tunnel/server processes were stopped after this route worked.

Trial setup failures are retained: the moving Appium `stable` label was unavailable, a Galaxy A56 catalog entry could not be allocated, and public-device tunneling was denied. The runner now pins `appium3-2026-10`, requests exact trial devices, preserves unavailable backends, sanitizes reports and deletes only its owned session. A first Android report comparison falsely failed because WebDriver reordered JSON object keys; a canonical comparison with a regression test fixed this without changing benchmark measurements. The original report remains intact.

Galaxy S23 FE (SM-S711B), Android 16/Chrome 155, exposed Samsung Xclipse 920 through ANGLE/Vulkan. The standard WebGL2 run at benchmark build `16423631f14dfce24cbda1e2f7368586dec47d0f` passed CPU/readback checks and manifest matching. Scalar throughput was 79.1–86.0 batches/s; **three active colours achieved only 27.6–28.7 batches/s with p95 completion 38.2–38.8 ms**, failing all three bare-budget trials. GPU timers were unavailable; these timings include synchronization and host scheduling. WebGPU returned no usable adapter in the quick diagnostic. The phone session cleanup was confirmed. This trial model does not silently redefine the agreed midrange baseline.

The first iPhone attempt was interrupted before a local report was retrieved. Provider reconciliation reported an ended Appium session after 90 seconds of inactivity, with no active jobs in the inspected inventory. The timeout is retained separately and is not an iPhone performance result. A fresh quick attempt completed all four cases; the subsequent sustained three-colour run completed both APIs at the same clean benchmark build as Android. WebGPU achieved **46.5–47.8 batches/s, completion p95 22–24 ms**, with GPU-only p95 **19.6–21.5 ms**. WebGL2 achieved **32.9–33.0 batches/s, completion p95 31 ms**. All six trials missed the bare budget while passing numerical/readback checks. The Apple adapters, secure context, visibility and manifest were verified, raw timing summaries were independently recomputed, and owned-session deletion was confirmed. iPhone scalar cases remain quick diagnostics only.

Local verification after the canonical manifest fix: **76 unit tests passed**, lint and strict TypeScript passed, and the maintained Python wrapper passed syntax compilation. No full-release or new M0 verification claim is made from these tool/documentation changes. PF.1/PF.2 are complete; PF.3/PF.4 remain open. D22 keeps the production source-colour layout provisional and records optimization questions without weakening physics, phone support or frame-time targets.

## 2026-10-11 — Phone solver optimization started

The user explicitly requested optimization to hit the existing target on both phones, preserving physics and gameplay. Added a selectable fused update with scalar component planes; the original kernel remains available. It preserves all pressure/velocity state, three components and fourteen acoustic steps, while reducing passes from 28 to 14 and eliminating the unused fourth storage lane. Local first-candidate software execution matched the CPU oracle exactly after 1,008 steps in all four API/component cases, with no browser errors. Physical-phone measurements are the next check. [SOLVER_OPTIMIZATION.md](SOLVER_OPTIMIZATION.md) records the derivation, reproduction commands and evolving evidence.


## 2026-10-11 — Equivalent solver kernels and sustained phone qualification

Implemented and measured four selectable equivalent update/layout candidates while preserving the baseline control: scalar-plane one-step fusion (`fused`), shared/recomputed two-step fusion (`temporal`), larger shared tiles or p/v texture vectors (`temporal-packed`), and contiguous one-step compute or p/v texture vectors (`packed`). All retain the full 704 x 576 grid, three active components, Float32 pressure/velocities and fourteen substeps per batch. The lower pass counts do not change the acoustic timestep. The strengthened broadband fixture compares 1,008 steps on 19 x 13 cells to the unchanged independent CPU oracle at the unchanged `1e-4` tolerance.

The investigation retained regressions instead of choosing by theoretical memory savings: larger shared tiles were slower on iPhone, and one-step vector WebGL textures were slower on Android. Optimized scalar layouts use 29,196,288 bytes of persistent field state versus the original 38,928,384. WebGPU's contiguous 64 x 4 workgroup and Android WebGL's scalar two-step stencil are distinct backend choices with the same physical contract. Later WebGL changes discard only overwritten destination attachments and replace nested-timer fence polling with minimum-1-ms scheduler tasks when supported, retaining actual GPU completion and one batch in flight.

Local checks passed strict TypeScript, lint and all **77 unit tests**, including packing round-trip/plane-boundary checks. Every tested new kernel passed the broadband oracle and finite/nonzero full-grid checks, with empty browser console/page/network audits. Local WebGPU used SwiftShader; local WebGL2 used Microsoft Basic Render Driver. Both are software evidence. Subsequent synchronization/attachment changes were exercised on both scalar and three-component WebGL cases; no new full-release gate is claimed.

The physical iPhone 15 `packed` WebGPU run at clean source `fc5cb29ecaa6841effd421eaca92874b72a28c45` passed three standard trials: **72.530, 72.583 and 72.833 completed batches/s; p95 completion 16 ms for each**. Numerical relative error was approximately `2.14e-6`. GPU timestamp p95 was 14.120–14.193 ms. The current WebGPU shader, shared shader module, model and packing files were hash-checked against that report and are unchanged by subsequent Android-only work. The retained report and SHA-256 are in [SOLVER_OPTIMIZATION.md](SOLVER_OPTIMIZATION.md).

An Android standard attempt failed before running because the allocated Chrome 156 lacked a matching provider ChromeDriver. Provider reconciliation confirmed the failed job ended before retry; no account/device configuration was changed. Its report is retained separately and supplies no timing evidence. The retry's sustained result and final resource reconciliation follow below.

README, requirements, plan, decision D23, preflight guide, result links, verification guidance and real-device/Sauce runbooks were updated alongside implementation. The original specification hash remains `5b92a58eab84983ff3a7cb60a2281a32379f0495aa9d2857f5fc82be60c91dba`. Materials, PML, live sources, per-substep sensors, audio, rendering and gameplay are still missing from this fixture and must retain their full original behavior when integrated. PF.3/PF.4, representative PC/midrange coverage and complete release performance remain open.


The successful Galaxy S23 FE retry at clean source `44795ca61f8fab35e4276eebd78a0f78272c15c1` used Android 16/Chrome 155 and hardware Xclipse 920. All three standard `temporal` WebGL2 trials passed: **74.723, 73.420 and 73.220 batches/s; p95 completion 15.4, 14.4 and 14.6 ms**. Broadband relative error was approximately `2.00e-6`; GPU timer queries remained unavailable. Independent sample-level auditing confirmed durations, completed step counts, throughput, p95, build identity, visibility and full-state checks. Its retained report hash is `fae6413c66aca861f97b369382450abd7d0ebea76fca6160ba19565067dba9ed`.

Both physical phones therefore meet the bare budget with their tested backend-specific kernels. No physics/gameplay reduction was made. Owned-session deletion was confirmed for both sustained passes; a final read-only provider reconciliation found **19 inspected Standing Wave jobs ended and zero active owned jobs** (`artifacts/sauce/optimization-job-cleanup.json`). No Colab runtime was allocated for this optimization turn. Raw reports, account credentials and provider details remain outside Git; only sanitized results/reproduction information are tracked. Changed-document relative links, UTF-8 decoding, whitespace and staged credential-pattern scans were checked before the documentation commit/push.


## 2026-10-11 — Full-reference integration started (M1.2/M1.3)

The user authorized continuing into full solver and gameplay integration while preserving phone physics and performance. Gameplay remains behind the original all-CPU-physics gate. Added the readable production CPU reference in `src/acoustics/`: Float32 staggered p/v, positive material impedance/loss, cubic split-pressure absorbing halo, ordered precomputed substep sources, total-field bilinear sensors, copied/restorable state including halo memory, coherent material edits and bounded step-stamped sensor packet ordering. The existing optimized GPU preflight remains separate; none of this new work is claimed to run at phone frame rate yet.

`PHYSICS.md` defines the update order, rounding, energy invariant, synchronized physical diagnostic and stability trend criterion before measurement. The initial P5 run completed **100,000 actual steps**, with finite assertions enabled at every update: initial invariant `0.005485252703723496`, maximum relative drift `8.989885711407908e-7` (0.0000899%), zero non-finite values, and no detected upward trend under the fixed `1e-4` projected-rise/quarter-mean criterion. The measured slope is slightly positive (`4.672790334474282e-14` energy/step), projecting to `8.518824176144705e-7` of initial energy, below that predeclared rounding-resolution threshold. Synchronized physical energy was reported separately (range 0.00584386–0.00601871); it is not substituted for the invariant. Raw report: ignored `artifacts/physics/first-reference.json`, development working-tree evidence.

Lint, strict TypeScript and **85 unit tests** passed. New tests include exact independent preflight-oracle agreement for 1,008 steps, an independently calculated energy correction, stone isolation, snapshot continuation through the halo, all-five-field source decomposition under geometry changes for 1,200 steps, post-injection substep samples, and delayed/reordered/invalid sensor blocks. `npm run test:physics` now runs the implemented CPU fixtures and records all six physics gate statuses; the cumulative verifier imports that ledger. An implemented-fixture exit 0 does not complete M1 while P1/P2/P3/P4/P6 are pending.

Next: finish the frozen propagation, absorption, material, slit and pipe fixtures, measure their results, then implement complete GPU parity/performance before Listening Room gameplay. M1.1 and M1.4–M1.9 remain open. No milestone/full-release pass, new phone measurement or playable build is claimed.


## 2026-10-11 — Six CPU fixtures and physical cavity integration

Implemented actual propagation, double-slit, rigid square-lattice, absorbing-halo and all-material reflection fixtures alongside the 100,000-step invariant test. Development measurements passed their unchanged thresholds. The original slit estimator failed at 3.6489%; that failure is retained. An independently tested fixed-window fitting correction passed a fresh run at 2.5936%, with all nine fitting resolutions/windows required to agree. The refined pipe dip stayed at 13 Hz, 21.300 dB below the low-frequency comparison. Full geometry, time windows, raw-report locations and metrology history are documented in PHYSICS.md.

Added a physically driven cavity/resonance/ring-down integration fixture, using total pressure from all attribution components, and maximum-grid CPU throughput projections. The cavity passed; the readable CPU implementation measured about 50 times slower than realtime at full capacity, making compiled acceleration a future verification need before campaign-scale corpora. No physics precision, grid size, source classes or substep rates were reduced. No GPU/gameplay or new phone performance pass is implied. Clean M1 verification follows this commit.


## 2026-10-11 — Clean M1 acceptance

A separate local clone at **bebdfdc668fd** installed the lockfile and completed `npm run verify -- --milestone=M1`: clean checkout true, every M0/M1 gate passed, full release explicitly incomplete. The report is `artifacts/clean-m1-bebdfdc/artifacts/verification/2026-10-11T23-10-15.298Z/report.json`; its physics companion SHA-256 is `8e34afed2ea8276a7634a058e9478769435e11f064937d36a46658f29a402a47`. All six numeric results repeated the development observations, including the refined scattering curve. The supplementary cavity passed. The full-size short CPU throughput run measured 28.79 million updates/s (35.49 times slower than realtime), versus 20.29 million in the earlier contended run; retain this observed variability when projecting verification cost.

Diagnostic PNG/PDF plots were generated from this exact report under `artifacts/physics/clean-m1-bebdfdc-plots/` and visually inspected. The local matplotlib installation lacked `six`; installed that missing dependency, then rendered successfully. M1 is complete. Full GPU implementation, hardware parity, complete-pipeline phone performance and Listening Room gameplay remain M2/M3 work. The original 60 fps target and all physical defaults are unchanged.


## 2026-10-11 — Full GPU physical baseline and local integration tests

Added production WebGPU and WebGL2 solvers with all material and halo terms, ordered dynamic sources, all three attribution classes, substep total-field sensor history and complete snapshot transfer. Added a separate full-solver lab with frozen parity corpus, maximum-grid live-source/sensor workload, 1080p field rendering and build provenance. Both single-step GPU paths matched every CPU state field and sensor exactly in the local corpus. The software WebGPU canvas path failed; explicit offscreen rendering passed and remains clearly labeled. The generic temporal WebGL candidate timed out and remains opt-in. FULL_SOLVER.md retains these distinctions, commands, layout tradeoffs and known gaps. Full GPU/gameplay performance is not yet accepted.


## 2026-10-11 — Hardware parity and full-workload budget regression measured

Actual iPhone 15 WebGPU and Galaxy S23 FE WebGL2 passed all three production parity scenes and canvas presentation, with maximum state error 1.2815e-5 of the fixed unit peak. The first short full-workload timing runs missed budget: iPhone 56.024 batches/s / 20 ms p95; Android 25.530 / 42.8 ms. This explicitly supersedes any assumption that bare-fixture success carries into full physics. The 60 fps requirement, source classes, grid, timestep, material physics and precision remain unchanged.

An Appium response-envelope problem initially prevented progress polling. JSON-string return transport fixed controlled runs on both devices; original failed sessions/reports remain retained and owned-session deletion was confirmed. Added exact-coefficient air specialization, more compact sensor evaluation and a revised two-step stencil. The temporal WebGL candidate now passes local parity instead of hanging during its test. Phone optimization and sustained qualification remain in progress; gameplay work is still behind M2 completion.


Further optimization retained physics and added source-buffer reuse, sparse changed-head uploads and exact corner-history reconstruction. The iPhone short run reached 62.438 batches/s but still missed latency at 18 ms p95. Android temporal/compact/partitioned experiments remained below target; compact storage is disabled by default. Rendering-only phone/desktop tiers are now explicit and recorded. R1/R2 are wired into cumulative verification; R3 stays open. The evidence and failed candidates are documented in FULL_SOLVER.md, with all raw reports ignored and all owned phone sessions confirmed closed.

## 2026-10-11 — Clean M2 ledger and fixed-tick handoff

Clean source `3cdbe49` passed all implemented foundations, six CPU physics gates and both local GPU parity gates. M2 and full release remain incomplete because target performance R3 is outstanding. Full phone-tier diagnostics still fail: iPhone 64.339 batches/s / 17 ms p95; Android 27.224 / 38.8 ms. Android host profiling attributes most elapsed time to completion wait, which includes GPU, transfer and scheduling rather than measuring GPU execution alone. FULL_SOLVER.md records report hashes and exact scope.

Added a bounded acoustic-to-gameplay tick coordinator and exercised it in the maximum-size lab. It consumes all fourteen substep samples before advancing integer gameplay time, supports pause at a coherent boundary, and rejects incomplete or overlapping work. New focused tests bring the unit suite to 98; typecheck and lint pass. Physics and the phone target are unchanged. The Listening Room, automatic recovery and sustained full-solver qualification remain unfinished.

Committed source `315b576` passed local maximum-size integration on both APIs and real iPhone execution; iPhone remained over latency budget at 62.906 batches/s / 18 ms p95. The first matching Android allocation failed before testing because Sauce lacked a driver for its installed Chrome 156 build. The later jobs inventory confirmed the failed allocation had ended and no owned full-solver jobs remained active. These facts do not replace the earlier Android measurement or qualify the unexecuted revision on Android.

An identical bounded Android retry then passed committed-build numerical/tick integration. Timing still failed at 22.768 batches/s / 47.8 ms p95. Its returned user agent reported Chrome 134, so the difference from earlier runs is not a controlled code comparison. Final inventory confirmed all 16 full-solver jobs ended with zero active. All current results, prior failures, browser differences and remaining M2/M3 requirements are retained in FULL_SOLVER.md and PLAN.md.

## 2026-10-12 — Controlled full-solver optimization

The [dated optimization record](FULL_SOLVER_OPTIMIZATION.md) contains same-allocation real-phone comparisons, six opt-in layout/dispatch candidates, report hashes and timing limits. Every candidate passed the physical parity checks, but none met the unchanged budget or justified replacing the default. Baseline bookends measured iPhone 60–61 batches/s / 18–19 ms p95 and Android about 27 / 38–41 ms. These short diagnostics do not qualify sustained performance.

Continued development adds the normal-build `/bench.html` page with nested hosting and JSON export, complete source provenance, bounded kernel sweeps and optional WebGPU timestamp interval diagnostics. A follow-up iPhone measurement confirms pass intervals overlap; they must not be summed as exclusive costs. The source, physical state and every sensor sample are preserved. A packed-layout edge case now restores inactive halo auxiliaries when damping is disabled.

Lint, typecheck, 103 unit tests and nine browser tests passed. The benchmark portrait screenshot was inspected. A provider creation failure exposed placeholder end timestamps; unique job-name recovery and terminal-status validation now prevent false cleanup claims. Final read-only inventory found 26 matching owned full-solver jobs, zero active. Raw failed/successful reports remain ignored locally; credentials and identifiers remain outside Git.

At this point in the history, M2 remained unfinished, including sustained target timing, representative PC/phone coverage, timed geometry changes and recovery/lifecycle tests; M3 gameplay/audio had not yet been implemented. Later development is recorded below. No acceptance target was relaxed.

Clean `bbdef2d`, after fresh `npm ci`, passed all 16 implemented foundation/physics/local-parity/language/network gates with 103 unit and nine browser tests. The M2 verifier correctly exits 1 for missing R3 acceptance; full release remains incomplete with 13 unimplemented gates. Report `artifacts/verification/2026-10-12T09-52-20.672Z/report.json`, SHA-256 `55ad78e938b5b66e52be737e1f9490d3e5ff944de5a795e56dd6c0fb1085a963`. Later documentation changes do not alter the measured implementation. Implementation and evidence documentation are pushed to the private repository.

## 2026-10-12 — Player integration, vector experiment and physical controls

Continued the user's full-solver/phone/gameplay request without changing cell size, precision, three-class attribution, 14 substeps or the 60 fps/p95 target.

- Implemented opt-in RGB-vector WebGL state layouts and one/two-step shaders, including exact air specialization and full auxiliary checkpoint state. Both controlled Android sweeps passed parity but were slower than their fused baseline bookends. Default `fused` remains unchanged. Latest full-size timings still fail: iPhone WebGPU 67.031 batches/s / 17 ms p95; Android WebGL2 26.850 / 39.4 ms. iPhone WebGL fallback also failed at 10.638 / 97 ms.
- Added ordinary player movement/collision, floor-dependent footsteps, clap and continuous moving hum. State commits at the acoustic sensor boundary. CPU/GPU player fixtures pass locally and on physical iPhone WebGPU/WebGL2 and Android WebGL2, in addition to the original parity scenes.
- Added `/room.html`, with PC controls matching the specification's implemented actions and simultaneous touch controls. The small authored room uses the full solver at unchanged physical resolution; it is not a substitute for the maximum-grid performance test. Audio and complete M3 interactions remain unfinished.
- Physical prototype controls now pass on both phones with matching source fingerprint and trusted concurrent movement/hum. Preserved two iPhone driver failures; native accessibility coordinates/clicks corrected them. Final checks also verify release, coherent pause/resume and trusted button clicks. No synthetic page event is treated as physical evidence.
- Updated README, plan, solver/performance, verification, real-device and Sauce documentation; added ROOM_PROTOTYPE.md with exact evidence, commands, authoring choices and limitations. All reports stay ignored; credentials stay outside Git.

Validation: lint, typecheck, 109 unit tests, production build and ten browser tests passed. The room test was subsequently extended to exercise Space/Shift and right-mouse/wheel pitch; that targeted test also passed. GPU numerical results and physical report hashes are in FULL_SOLVER_OPTIMIZATION.md and ROOM_PROTOTYPE.md. All new owned sessions confirmed deletion; final bounded inventory found 35 matching jobs and zero active. These development results are distinct from the previously documented clean cumulative M2 run at `bbdef2d`.

M2/M3 remain incomplete. Next solver work should measure WebGL GPU time separately from completion/transfer overhead before choosing another optimization. Next gameplay work needs moving probes and field-derived audio, remaining interactions, mechanism/objective, lifecycle/recovery and full phone control coverage. The full-size budget, sustained thermal test and representative target-PC/device coverage remain required; no acceptance checkbox was relaxed.

## 2026-10-12 — Field audio, Listening Room interactions and phone retests

Continued after `7de928c` with the unchanged physics and phone targets. Moving per-substep ears now feed a local AudioWorklet through timestamped transferable buffers. Two tested DSP prototypes preserve field-derived onset and stereo separation; the room provisionally uses signed-pressure carrier modulation. Local synthesized clap/footstep feedback stays separate. All seven command groups now reach ordinary gameplay: a throwable/recoverable stone, hiding that muffles rather than silences, local-pressure rattle feedback, authored geometry/floors, an ordinary exit and a canonical-hash-bound solution replay. Rendering adds decaying GPU light history and visual-only comfort controls.

Real-phone tests passed on iPhone Safari/WebGPU and Android Chrome/WebGL2, including trusted start, throw, concurrent movement/hum, hide/unhide, audio pause/resume and touch-only room completion. The initial runs exposed underruns. A pacing/buffering revision then failed on iPhone after resume when its audio queue filled. The corrected version creates a fresh processor and waits for its first render acknowledgment before restarting simulation; both phones passed all ten checks. Final post-resume processors still recorded one iPhone and two Android underruns. Statistics restart with the new processor, so these are not session totals or a controlled quality comparison. No listening/speaker capture or glitch-free claim is made. Exact fingerprints, failed attempts and hashes are in [AUDIO_GAMEPLAY.md](AUDIO_GAMEPLAY.md).

Further maximum-size sweeps preserved all physics and passed the original parity scenes plus moving-player/ear comparisons. Android lean reached 23.949 ticks/s / 47.9 ms p95; iPhone rows2 reached 62.843 / 18 ms. Both failed the combined budget, and no candidate replaced the default. Optional WebGL elapsed queries returned null on the tested Android; host wait remains unattributed. [Controlled comparisons](FULL_SOLVER_OPTIMIZATION.md) include baseline bookends and scope limits.

Development validation: lint, typecheck, 117 unit tests and production build pass. Earlier browser room revisions passed, but final local Chrome launches time out before application execution. This is retained as an infrastructure block, not a browser test pass. A separate Vite build stall was traced to its unbounded optional Windows `net use` lookup; maintained npm build/test commands now use a narrow process-local safe-realpath fallback. No machine-wide mappings or browser sandbox settings were changed. Original SPEC SHA-256 remains `5b92a58eab84983ff3a7cb60a2281a32379f0495aa9d2857f5fc82be60c91dba`.

All new phone attempts confirmed cleanup, including the failed audio run. Final bounded inventory found 43 matching full/room jobs, zero active. The local preview serves the updated room at `http://127.0.0.1:4173/room.html`. Evidence and credentials stay outside Git.

M2/M3 remain open. Next work: eliminate audio stalls/underruns with measured latency, review the audible mappings and overlap, exercise physical pickup/aim/cancel/pitch and lock/orientation, inspect updated phone layouts, and profile sensor/upload/readback overhead without changing solver physics. Full-size 60 fps, representative hardware and sustained thermal acceptance remain unresolved. The M3 review checkpoint still precedes monster/campaign development.

## 2026-10-14 — Reveal correctness, lifecycle, layout and CPU room replay

The user authorized continued full development while setting further 60 fps optimization aside for now. REQUIREMENTS records this deferral and continuation through earlier review stops without weakening acceptance or claiming human approval. No physics, gameplay scope or performance threshold was reduced.

Fixed reveal brightness to use total signed pressure before source-class hue. Both GPU shaders pass actual render-target cases for cancellation, positive controls, addition and decay. Fixed asynchronous initialization/resume so suspension invalidates pending work, with a delayed-manifest/blur regression check. Added compact portrait/landscape controls, safe-area padding and primary target/bounds checks; local screenshots were inspected.

Added the ordinary CPU acoustic backend and a two-fresh-process Listening Room replay. It consumes the authored solution through the real player/tick/field/rattle pipeline, completes the exit and matches all relevant state hashes. G1/G4 now report sandbox evidence in cumulative verification; campaign and monster remain unimplemented. A short ordinary-input gameplay recording and screenshots are saved under ignored `docs/shots/`; the recording has no audio.

Local Chrome 155 launches normally again with the sandbox retained. 117 unit tests passed, as did the twelve browser checks before capture; after installing missing Playwright FFmpeg, the targeted exit/capture check passed. The complete clean rerun will be recorded separately. Initial capture configuration/dependency failures remain distinguished from application failures. A lint-only import correction followed the check; final lint/typecheck/replay will be rerun.

Expanded the physical phone helper for pickup, simultaneous hum/pitch and native orientations with screenshots, but testing stopped before allocation: Windows could not decrypt the saved Sauce credential. The user chose to reconnect later. No new phone result, active-session audit or cleanup was invented. M2 performance, M3 audio/complete controls/recovery, monster and campaign remain open; independent development continues.

Clean follow-up at `8d5783d761ccc63dcdced8c704584bdbf20fb235` passed lint/typecheck, 117 unit tests, all 13 browser tests, all six CPU physics gates, supplementary cavity, both GPU parity gates and sandbox G1/G4. The cumulative M3 ledger is **18 passed / 11 not implemented**, clean checkout true, exit 1 because R3/T1 remain outstanding; full release remains incomplete. All evidence hashes are in [VERIFICATION.md](VERIFICATION.md). The preview at `http://127.0.0.1:4173/room.html` now serves this clean committed build and returned HTTP 200. The [Listening Room review](LISTENING_ROOM_REVIEW.md) assesses all six design rules without claiming human approval or finished gameplay. Further independent work remains authorized; phone checks await reconnection.

## 2026-10-14 — Room restart and coherent checkpoint restoration

Continued after `41b6d3c`. The room now offers Restart during play, after its ordinary exit and after graphics failure. It waits for an outstanding old tick, restores owned entry field/player/item/rattle state, creates fresh graphics/reveal/audio resources, releases held inputs and begins a new replay. Actual WebGL context loss followed by the visible Restart button restores a usable field. This is user-initiated entry recovery, not automatic recovery at an arbitrary location.

Added a versioned in-memory checkpoint and strict player-state restoration. A nonzero CPU fixture captures active pulses/hum and a flying stone after seven ticks, restores it, then compares every sensor block and all final fields/player/item/rattle state with uninterrupted play. Corruption and ownership cases cover incompatible content/geometry/configuration, mismatched clocks, nonfinite fields, invalid movement and item/source state. Campaign AI/mechanisms/save data must extend the schema before they use it.

An initial four-test room run passed, including context loss. Later audio startup failed before gameplay, including on unchanged clean source `8d5783d`. Diagnostics showed `state=running`, 44.1 kHz and `currentTime=0`; Windows exposed Remote Audio and both audio services were running. No OS/audio-service settings were changed. The cause is not proven; the comparison isolates this failure from the newly added restart behavior. Retained reports include `artifacts/room/restart-startup-failure-20261014.json` and `restart-stalled-audio-clock-20261014.json`, plus the failed unchanged-build rerun in its separate checkout.

An explicit fake-output Playwright mode then allowed actual worklet processing without that endpoint. The delayed-resume test exposed a separate application bug: an old completion called suspend on the newer run. Lifecycle and processor ownership guards fixed it. The failed race report remains `artifacts/room/restart-stale-resume-failure-20261014.json`.

Final development validation: lint/typecheck/build, **119 unit tests**, **15 browser tests** with Chrome 155 / SwiftShader / explicit fake audio output, and actual CPU solution replay pass. No browser errors, network failures, skipped cases or retries occurred. Normal restart measured 79.7 ms and post-context-loss restart 60 ms in this short local check; this does not establish phone or campaign respawn latency. Updated portrait/landscape controls fit the tested viewports; the portrait capture was inspected. The CPU solution full-state hash is unchanged. Detailed artifact hashes are in VERIFICATION. The latest clean cumulative ledger remains at `8d5783d`; these later development checks are not a new M3 acceptance pass.

Full-size performance remains failed and further optimization deferred. Default host audio output, real-phone recovery/controls, full input-adapter replay equivalence, audible quality, automatic recovery, monster perception and the campaign remain unfinished. Sauce reconnect is still deferred by the user. Next work should finish the shared input/replay boundary and move into the isolated acoustic monster; no unavailable phone account prevents independent development.


## 2026-10-14 — Initial monster hearing, behavior and fairness boundary

Continued after `fe4e01b` under the standing instruction to finish the game while deferring further performance optimization. Sauce reconnection remains deferred at the user's request; no new phone job ran.

Implemented isolated total-field hearing with a running noise floor, bounded binaural correlation, head-turn disambiguation and uncertain loudness/bearing memories. Added sleep/listen/investigate/hunt/search/return behaviors, deterministic static routing toward beliefs and strict data-only input copies. An import-graph regression guard checks all brain modules and approved pure dependencies. Runtime checks reject extra world fields, accessors, callbacks and shared/overridden sample buffers. These are owned-code regression boundaries, not a hostile JavaScript sandbox.

D09 now defines a world-only fair-contact veto requiring detected total sound and a player-attribution contribution above the same threshold at the actual ears. The receipt expires after eight physical seconds; contact also requires hunt and a 0.35-second tell. AI receives neither source labels nor the receipt. Tests include two actual CPU waves whose only difference is attribution: decisions remain identical while only the player-origin wave grants a receipt after propagation. This isolated policy still needs production component sampling and contact integration; it does not pass G3.

The frozen physical diagnostic retained 200 matched open/reflective pairs. Every open estimate resolved: median 0.6282 degrees, maximum 5.3540 degrees. Only ten reflective estimates resolved; 190 were missing. Raw 180-degree penalties are failures, not measured directional errors, and cannot pass A2. Open-boundary/noise qualification, masking and lattice hearing remain pending. No parameter/scoring-time changes were made between the retained 12-trial prefix and full corpus. Exact commands, hashes and limitations are in MONSTER.md.

Validation: typecheck, lint, all 127 unit tests and production build pass. Initial implementation failures were corrected: ES2022-compatible median sorting, rejection of typed-array instance overrides, and the audit's treatment of a data property named window/root AST parent. Mutation checks remained enabled. The full physical solver, physics constants and original SPEC were unchanged. No browser or clean cumulative run is claimed for these unintegrated modules, and no acceptance gate or milestone is promoted. README, PLAN, DECISIONS, VERIFICATION and MONSTER documentation reflect the unfinished state.

Next: investigate reflective missing estimates and qualify perception fixtures; integrate monster movement, acoustic/visual tells and self-noise; extend complete checkpoint/RNG/navigation/fairness restoration before playable opponent testing. Campaign chapters remain unfinished. The current Listening Room still has no monster.


## 2026-10-14 — Actual GPU ears feed the world listener; restore preserves its state

Continued after `603cfcc`. Replayed the retained 400 physical traces: all final observations match. The 190 missing reflective estimates all hit the recent-detection timeout; 189 had no detection during the second burst, while one briefly detected it before expiring. This diagnoses the limitation without changing thresholds, physics, source corpus or missing-estimate penalties. Perception gates remain unqualified.

Added actual source-attribution pressure alongside total ears in CPU/WebGPU/WebGL2 sensor blocks. GPU delivery uses existing recorded corners and the existing readback. The world-owned ListeningMonster adapter validates the interval, sends only copied total samples/own pose/restricted route replies to the brain, and supplies player contributions only to the fairness veto. Added versioned restoration of hearing windows/cues, detector clocks, behavior/tell timers, memories, routing state, RNG and receipts. Completed listening-state restore rejects inconsistent clocks and owns its arrays. A negative-zero round-trip failure was fixed while retaining exact snapshot comparisons.

Verification: lint/typecheck, 131 unit tests, production build, 15 browser tests and the ordinary CPU room replay pass. Browser audio was explicitly fake output. Both full GPU backends pass original state/sensor/moving-player checks plus every attribution sample and the 96-tick listener comparison: 1,344 physical steps, 2,688 total ear samples, 8,064 class samples, zero measured differences, matching detection/hunt/permission decisions and restored continuation. The extended fixture reaches positive permission after the tell: 21 asserted-contact ticks pass and every no-contact request is denied. No geometric encounter is claimed. The initial forced ANGLE SwiftShader startup failure and earlier 64-tick run are preserved; the established default profile passes. MONSTER.md records paths, hashes, fingerprint and exact limitations.

The Listening Room replay hash remains `28872bfe854447da88cb22ce0037f4b42090fe33178313561e1bf4ab0a4aedc6` in both fresh processes. No full physics rerun was needed for readback/restoration changes; existing stencil arithmetic/constants are unchanged and the numerical regression/parity checks pass. No new clean milestone or phone/Colab qualification is claimed. Documentation across README, PLAN, DECISIONS, MONSTER, FULL_SOLVER and VERIFICATION is updated. Sauce reconnection and further 60 fps optimization remain deferred under the standing instructions.

Next: implement the encounter coordinator with body clearance/motion, active sounds and tells, self-noise handling and pending navigation; restore that whole transaction with the field/player; expose a playable encounter and verify ordinary replays. The monster is not yet in the user-facing room. Complete chapters and remaining release gates are still required.

## 2026-10-14 — Playable listening encounter and complete world restore

Continued after `692c6b0`. `/room.html?encounter=1` now combines the player and moving monster in the full three-class solver, with five moving sensors, propagated footsteps/state cries, wall-clearance routing, pressure-driven visibility, a hunt tell, fair contact and automatic entry respawn. The original quiet room remains available. Version 2 checkpoints restore the complete field/player/monster transaction, including active/delayed sounds, routes, hearing, RNG and fairness receipts. Both prototype rooms now have two-fresh-process ordinary solution replays; the encounter completes without hunt or capture and hashes identically.

Integration exposed two failures. Immediate head turning/answering disrupted the first bearing window; listening now waits 168 physical steps before those actions. The closed lossless quiet room masked later sounds with reverberation and never reached hunt in a retained 600-tick probe. The separate encounter adds authored physical moss linings; its same ordinary-input probe catches at tick 204 after the tell. Neither change reduces solver physics or acceptance thresholds. Own-action suppression is provisional and may mask coincident external sound; full perception and frozen/reckless corpora remain required.

Validation: lint/typecheck/build, 136 unit tests, both local numerical GPU comparisons, and 17 browser tests pass. One WebGPU presentation test is explicitly skipped only after reproducing the identical native external-Instance error in the quiet room on Windows SwiftShader. This is unavailable presentation, not success; original failures are preserved. WebGL2 ordinary noisy contact respawns in an observed 971 ms. Browser audio uses explicit fake output and does not establish audible quality. The final WebGL2 screenshot was inspected: the creature is distinguishable but remains simple prototype art. Exact evidence hashes and limitations are in ENCOUNTER.md and VERIFICATION.md.

README, PLAN, MONSTER, ROOM_PROTOTYPE, DECISIONS and CREDITS now describe the integrated encounter. No clean M4 acceptance, real-phone or Colab execution is claimed. Sauce reconnection remains deferred at the user's request, and further 60 fps optimization remains deferred without changing its target. Full chapters, perception qualification, floor-dependent monster footsteps, platform checks and other release gates remain unfinished. Next work is hearing/self-noise qualification and the first authored chapters with their replay/bot coverage.

## 2026-10-14 — Arrival and the barred hall

Continued after `242aeb1`. The title screen now enters the authored campaign. Arrival is a monster-free clap/exit room; its ordinary exit leads to Behind the bars. The second hall gives a physical safe alcove, a propagated listening response, an optional stone and a quiet route into space reachable by both actors. JSON contains explicit per-cell material/walkability/floor maps, loaded identically by gameplay and the CPU runner. The canvas and moving sensors follow the selected level dimensions. The existing complete entry-checkpoint restore works for both chapter types. Original inscriptions remain in the audited string catalog.

Three new unit tests cover malformed content, actual body-clearance topology and the real clap through the bars; all 139 tests pass with lint/typecheck/build. All four exposed levels have ordinary solution logs, tested twice in fresh CPU processes. Both chapters complete with no hunts or captures, matching full state hashes. Exact coverage is chapters 1–2, not the full campaign. Prototype hashes are unchanged; physics/perception constants and SPEC are unchanged.

Browser integration found a real layout defect: the taller hall pushed the bottom movement controls outside the viewport. Display sizing now reserves control space. Screenshot review also caught landscape clipping, so the full stage is bounded by available height. An independent input-driver failure overshot the exit because default polling grew to one second; its retained trace identifies the wrong position. The driver now checks every 20 ms and asserts proximity before interaction, without enlarging the exit. Desktop and touch-only emulated Chrome subsequently completed both halls and restarted. Evidence, final suite results and visual critique are in CAMPAIGN.md and VERIFICATION.md.

These are opening drafts, not completed chapters 1–3/M5 acceptance or the required 60–90-minute game. Chapter 3, perception qualification, 100-seed reckless/frozen corpora, saved progression, intermediate checkpoints, final art/audio and real-phone verification remain open. No new Sauce/Colab session ran; reconnection and further performance optimization remain deferred. Next: implement the meaningful stone/decoy chapter and strengthen real perception/fairness evidence while preserving all physical and platform requirements.

Final browser suite: 19 passed, one existing software WebGPU presentation skip, no unexpected failures/retries. Both complete chapter routes work with ordinary inputs; the phone-sized case uses touch alone and checks landscape resume, renewed hearing and complete stage/control bounds. Desktop/portrait/landscape captures were inspected. Evidence hashes and visual limitations are recorded in CAMPAIGN.md. No failed attempt was relabeled a pass or deleted from the evidence record.

## 2026-10-14 — Fallen stones and physical actor contact

Continued after `ee3857c`. Chapter 3 now follows the barred hall through the normal exit. A safe alcove, narrow shared corridor and side chamber support a physical stone distraction. No source-coordinate hint or scripted attraction drives the creature. The same recorded route without the throw stays blocked; with it, the player completes without hunt/capture. The original open-room experiment exposed that actors could walk through each other. Mutual circle contact now runs at every original substep, with both bodies' sources/ears following their actual accepted motion and state committed only after acoustic completion. Checkpoints reject overlap.

The first T-hall browser test failed an overly strict side-room coordinate assertion. Its retained trace shows the impact was heard and the creature already moved far enough to clear the corridor. The test now measures real body clearance and still requires an ordinary exit. A revised physical opening also allows the first throw directly from the starting alcove. Neither detector thresholds nor physics were weakened. The original pre-contact open-room report was overwritten during exploration; only its console observation remains. Later diagnostic reports and the browser failure are retained separately, never counted as passes.

Validation: lint/typecheck/build, all 143 unit tests, both complete local GPU parity suites, five levels replayed twice in fresh CPU processes, and 19 browser tests pass. One exact known Windows software WebGPU canvas failure remains skipped after independent reproduction. Independent CPU/GPU Chapter 3 worlds compare all total/class ears and final fields; decisions and body positions match and relative errors remain far below 0.001. Desktop and touch-only emulated Chrome finish all three halls, restart and resume in landscape. Explicit fake audio output exercises the worklet, not audible output. Desktop/portrait/landscape captures were inspected: primary controls fit, but faint decay and simple art still need human review. Exact reports/hashes are in DECOYS.md and VERIFICATION.md.

README, PLAN, CAMPAIGN, ENCOUNTER, DECISIONS, FULL_SOLVER, VERIFICATION, CREDITS and this record reflect the current three-chapter draft. No clean M4/M5 acceptance, real-phone or Colab run is claimed. Sauce reconnection remains deferred at the user's request. Further 60 fps optimization remains deferred without changing the target or previous failures. Next: qualify perception and frozen/reckless chapter corpora, then develop remaining chapters, saved progression/checkpoints and platform/audio acceptance. The full game remains unfinished.

## 2026-10-14 — Generic reckless bots and meaningful shared-space danger

Continued after `d11c997`. Added a fixed 100-pair seed corpus and a generic full-speed, once-per-second-clapping controller. It sees static geometry, its own pose and the exit only. All 200 seed/chapter routes reach the exit through actual static player collision when the monster is absent. Fresh CPU processes retain ordinary inputs, physical outcomes, trace samples and full-state hashes. The runner preserves a JSONL journal, refuses existing output paths, and rejects source/revision changes during a corpus.

The initial complete corpus measured 0/100 catches in Chapter 2 and 100/100 in Chapter 3. The original short Chapter 2 bypass was therefore inadequate despite successful quiet replays. Its revised stone/moss corridor leads through the shared hall to the upper exit and retains a no-hunt sneaking route. An alternate-exit-only probe did not fix danger. A first narrow candidate caught the bot but exposed a real browser corner-overshoot problem. Extending the wall lets players align the turn physically; both desktop and touch-only emulated Chrome now complete all three halls. The superseded 32-trial candidate prefix remains explicitly incomplete after the source-change guard stopped it.

Frozen-entry and physical world-pulse challenges each run for thirty simulated seconds in both current eligible chapters. The final four challenges have zero catches, player movement, player-attribution pressure and capture receipts, including actual hunt/contact. A new paired-world test compares all total samples and complete brain/body state for 200 ticks when the same pulse is assigned to world versus player attribution. Only the player-origin positive control permits capture. This is physical evidence against idle-input immunity or an always-disabled attack; it does not qualify every checkpoint/ambient cycle or universal fairness.

Validation so far: strict typecheck/lint/build and 147 unit tests across 25 files pass. CPU-heavy tests initially hit five-second host timeouts during overlapping runs; running the full suite with one worker succeeds with existing limits, plus an explicit sixty-second allowance for the new paired-world integration test. The complete browser suite reports 19 passed and one known Windows software WebGPU presentation skip, with fake audio output. Its prior two corner failures are preserved. A replay metadata update initially used noncanonical hashing and was correctly rejected; it now uses the shared canonical hash function. No validation assertion or acoustic coefficient was relaxed. Exact final replay/corpus results belong in BOT_TESTING.md once their processes finish.

The final two-fresh-process runner passes all five ordinary solutions with matching full-state hashes. Chapter 2 now completes in 977 ticks with no hunt/capture; the other four hashes remain unchanged. The final complete reckless corpus catches 100/100 in Chapter 2 (capture ticks 203–264) and 100/100 in Chapter 3 (tick 143). An independent report audit verifies seed/index coverage, content hashes, terminal outcomes and full-speed/once-per-second-clap inputs at every tick. Source guards pass. BOT_TESTING.md records exact report hashes, failed attempts and limits. Only the concrete M5.5 corpus task is checked off; no milestone or G2 acceptance is promoted past its unfinished prerequisites.

The PC/phone game is still unfinished. Perception qualification, full frozen/checkpoint/ambient coverage, human listening/comprehension, chapters 4–9, saved progression and platform acceptance remain open. Sauce reconnection and further 60 fps optimization remain deferred. No phone or Colab session ran.

## 2026-10-14 — Dripping pipe, machinery source and tangent recovery

Continued after `870000a`. Added bounded authored drips and a seeded continuous tone-bank machine, injected into the physical world channel through the shared backend wrapper. The quiet Listening Room now contains a pipe. Current chapters and the encounter retain empty schedules. Browser/CPU replay/bot/GPU comparison paths use the same scheduler. Its phase follows the completed acoustic step, so restore resumes active bursts, startup and loops exactly without a separate mutable clock. Interactive switches and wind remain unfinished.

A regression first demonstrated that a 5e-10 m overlap accepted by the checkpoint tolerance could deepen by another 0.01 m. The corrected circle clamp blocks inward motion and permits retreat; both axes/sides and tangential cases pass alongside original crossing tests. No radius, speed, capture rule or physical coefficient changed.

Strict typecheck/lint/build and 152 unit tests pass. Both complete software GPU suites pass the new drip/machine scenes with zero observed field/ear/class differences, plus the existing independent Chapter 3 encounter comparison. The first waveform test distinguished omitted negative zero from positive zero; it now normalizes exact zero only. The first browser suite also exposed an outdated silence-after-restart assertion. Its retained failure shows real pipe pressure; class-specific checks now prove that player/monster pressure clears while world pressure returns, and that a new clap reaches player attribution. The complete rerun passes 19 tests with one known Windows software WebGPU presentation skip. Audio output remains explicit fake output.

The ambient screenshot was inspected: faint amber walls and controls are visible, but the pipe still needs finished art and the audio needs human listening. AMBIENT, README, PLAN, DECISIONS, VERIFICATION, FULL_SOLVER, ROOM_PROTOTYPE and CREDITS document the scope and limitations. No phone/Colab session, clean milestone, masking qualification or new performance result is claimed.

All five ordinary solutions complete twice in fresh CPU processes without hunt/capture and with matching complete hashes; the three chapter hashes are unchanged. The bounded contact regression catches 10/10 reckless seeds in each eligible chapter and passes all four thirty-second silent-player challenges, including world-driven hunt/contact with zero player pressure or receipts. One reckless complete hash changes after the rounding fix while its retained trace/capture tick remains identical; a separate fresh-process rerun reproduces the new hash. Nineteen other reckless hashes match the preceding full corpus. This is not a new 100-seed run. Source guards pass; exact evidence is in AMBIENT.md.

Next: measure actual machinery masking with unchanged player footsteps/detector, continue perception qualification and remaining chapters/mechanisms, then complete persistent progression and real-device/audio acceptance. The full PC/phone game and release gates remain unfinished; the standing goal remains active. Sauce reconnect and further 60 fps optimization remain deferred.

## 2026-10-14 — Ordinary footsteps are physically masked by the machine

Continued after `cee322d`. Added a fixed eight-phase CPU experiment with four independent controls per seed: silence, actual ordinary walking footstep, machine only and both together. Every arm executes all original substeps. Commands, geometry, timing, source strength and scoring were fixed before measurement. The perception module receives only total ear samples and its own pose. The footstep uses `PlayerSimulation`, with no duplicate test waveform or direct synthetic replacement.

The initial one-phase trial passed. After strengthening command/source-log validation, all eight phases passed the same physical criteria: six scored detection ticks for the footstep alone, zero with machinery, and zero for both negative controls. Player/world contributions match exactly across paired arms. Machine RMS is about 14.06246 dB above the peak footstep-block RMS in the declared comparison. Every observation and total/class sample is retained. Source and HEAD guards pass.

The independent audit reproduces all 15,360 hearing observations from 32 raw ear recordings, recomputes source hashes/corpus/control criteria and checks total/class reconstruction. Typecheck/lint and all 154 unit tests pass; mutation tests ensure the assessor rejects an always-false detector, machine false alarms, changed inputs, unmatched contributions and broken intervals. No runtime code, acoustic coefficient or hearing threshold changed. MASKING, AMBIENT, MONSTER, PLAN, DECISIONS, VERIFICATION and README record the evidence and limitations.

A3 remains unqualified while A1 is unfinished. The fixture has a stationary scripted listener and does not prove actual body/self-noise interaction, machine-chapter completion, GPU/phone behavior or audible quality. No new browser, full physics, GPU, phone, Colab or clean milestone run was needed or claimed for this diagnostic-only change. The full game is still unfinished; next work is open/echo fixture qualification and remaining authored gameplay. Sauce reconnection and further 60 fps optimization remain deferred.

## 2026-10-14 — Open direction reference passes; echo coverage still fails

Continued after `792c066`. Added a numerical boundary comparison, two large homogeneous references, independent source-translation controls and a frozen full direction runner. The original small room exceeds the fixed 1% discrepancy bound at 1.0115137%; its failed evidence remains. Fresh 512/640 fields produce bit-identical ear traces across all 200 frozen trajectories, with preserved interpolation weights and unchanged physical/perception settings.

The full 356.179-second CPU run resolves 200/200 open directions, median 0.628221 degrees, minimum conservative SNR 57.2202 dB. Silence and all independent translation checks pass. A1's individual fixture criteria pass. The lined echo-hall candidate misses eight of twelve prefix estimates and 148/200 in the full run. Its resolved-only median ratio is diagnostic, not A2 acceptance. The original rigid-hall failure remains preserved too.

Integrated fresh direction, physical masking and hash-bound independent masking audit into the cumulative verifier. It retains a valid A1 result alongside a completed A2 failure, while rejecting partial/cached runs and contradictory exits. Development ingestion of the actual reports produces the expected A1/A2/A3 outcomes; a fresh audit replays all 15,360 saved masking frames. This is not a new clean cumulative milestone or masking simulation. The gate graph continues enforcing all prerequisites.

Strict typecheck/lint and 158 unit tests in 29 files pass. DIRECTION, MASKING, MONSTER, PLAN, DECISIONS, VERIFICATION and README document the new evidence and remaining failures. Source/HEAD guards and the immutable SPEC remain intact. No new browser/GPU/phone/Colab result is claimed for this test-only change. The game remains unfinished; next are echo/lattice/honesty qualification, remaining chapters/mechanisms and saved progression. Sauce reconnect and further 60 fps optimization remain deferred.

## 2026-10-14 — Trace echo failures and verify the brain's information boundary

Continued after `5ba107d`. Independent replay reproduces all 10,800 saved lined-hall observations. Of 148 missing final estimates, 147 never detect the second burst and have expired recent detections; trial 49 detects the second burst and resolves earlier but has no final estimate. No detector change is justified by this timing analysis alone, and A2 remains failed.

Added a standalone A5 fixture through the production `ListeningMonster` adapter. Four fixed seeds each run external and own-second-burst cases, comparing complete brain states and intents over 5,200 paired ticks plus silent-ear controls. Attribution and unselected sensors differ, but brain state/decisions remain identical; the world-owned capture receipts differ as intended. Positive controls exercise routes, hunt and self-sound suppression, including checkpoint restoration. The full permitted six-file dependency graph passes. Fifteen privileged payload channels are rejected without executing accessors, and accepted samples/pose are owned copies.

The first unit fixture failed its hunt-coverage assertion because its own-sound flag suppressed a necessary onset. The revised fixed protocol explicitly retains both external/hunt and own-sound/no-hunt cases. A TypeScript assertion overload was corrected before the complete run. Runtime perception, physics, thresholds and gameplay are unchanged. All eight final scenarios pass with source/HEAD guards, and A5 now enters the cumulative verifier.

Lint, typecheck and 160 unit tests in 30 files pass. HONESTY, DIRECTION, MONSTER, PLAN, DECISIONS, VERIFICATION and README record evidence, failures and limitations. The SPEC checksum is unchanged. No fresh physical solve, browser/GPU/phone/Colab or clean cumulative milestone result is claimed this turn. The game remains unfinished: A2/A4, remaining chapters/mechanisms, saved progression and platform/audio acceptance are outstanding. Sauce reconnect and further performance optimization remain deferred.

## 2026-10-14 — Pipe hearing exposes a point-source limitation

Continued after `b9d4f20`. Extracted P3's unchanged pipe material generator for shared use and compared it byte-for-byte with the previous implementation. Added a full three-component CPU A4 fixture with 13/7.8 Hz finite point sources, five listening positions, both empty controls and explicit common-level calibration followed by fresh physical validation when possible. The correct hearing comparison is 7.8 Hz, distinct from P3's 9.6 Hz reference.

The first four-world point-source run fails: no common amplitude among 81 candidates gives the required distinction across all five positions. Both tones are detected at the probe level; the comparison tone is weaker than the nominal dip tone at several central positions. A matched four-world line-illumination diagnostic finds 27 promising calibration levels, with a best predicted margin of 4.237987 dB. It remains unqualified and does not replace the gameplay-relevant point-source failure. The comparison establishes sensitivity to spatial illumination, while finite-edge bypass versus angular-incidence contributions remain unresolved.

A4 now enters the cumulative verifier with completed failures preserved. Input validation requires the complete 14-frequency P3 sweep, not only its six-point refinement. Assessor controls reject changed strengths, source patterns/positions/waveforms, incorrect frequency pairs, missing listeners and silent positive controls. The full unit suite passes 163 tests in 31 files; follow-up lattice tests, lint and typecheck also pass. The solver, detector and gameplay are unchanged. LATTICE_HEARING, PHYSICS, PLAN, DECISIONS, MONSTER, VERIFICATION and README record the protocol and failures. Full campaign content, A2/A4 qualification, saved progression and platform/audio acceptance remain unfinished; Sauce reconnect and further performance work remain deferred.

The final four-world point-source repeat uses the complete P3 report and stricter source matching. All twenty ear streams, 4,800 observations, source/final-field hashes and calibration results match the original failed run exactly. It still selects no amplitude. Both point runs and the separate line diagnostic pass their source/HEAD guards. The unchanged SPEC hash and preserved raw evidence remain recorded; no clean cumulative, new full P3, browser/GPU/phone or performance result is claimed.

## 2026-10-14 — Corridor transmission and fresh point-source hearing

Continued after `d783a9e`. Added matched corridor walls without changing any pipe cell, solver update or detector threshold. The initial 13/7.8 Hz diagnostic still fails all 81 common levels. A full 14-frequency transmission sweep locates the changed layout's minimum at 16 Hz, with 28.120284 dB depth, passing the numerical P3 criteria. The resulting 16/9.6 Hz hearing experiment finds ten calibrated levels; four fresh full three-component worlds at a shared amplitude of 0.007962143411 pass all five listening positions and both empty controls. Worst measured margin is 1.283035 dB. All source/HEAD guards pass and independent ear replay reproduces the assessment exactly.

The successful corridor is a diagnostic candidate with a modest margin, not an authored chapter or cumulative A4 pass. Its walls extend into the halo, and ordinary footsteps/moving listeners still require testing. The default open-layout fixture remains failed; prior fixed-frequency/open/line evidence is preserved. Shared spectrum validation now rejects mixing an open-layout hearing world with a corridor spectrum, and checks complete sweeps, geometry, finite ratios, numerical criteria and minimum selection. No runtime physics, thresholds, source levels per frequency or gameplay changed.

Lint, strict typecheck and 166 unit tests in 31 files pass. LATTICE_HEARING, PHYSICS, MONSTER, PLAN, DECISIONS, VERIFICATION and README record results and limits; SPEC remains byte-identical. No new browser/GPU/Colab/phone or clean cumulative qualification is claimed. The user deferred Sauce reconnection; real-phone validation and further performance optimization remain pending/deferred respectively. Full campaign content, A2/A4 qualification, saved progression and platform/audio acceptance are still unfinished.

## 2026-10-14 — Save campaign entrances and bound the audio handoff

Continued after `a3d17c2`. Added versioned local progress, automatic entrance/completion saves, Continue and a return-to-title link. Earlier replay/restart cannot erase later progress. Menu metadata avoids importing all authored map arrays. Storage getter/read/write failures leave the game playable; invalid records are reported, and future save versions are preserved. Completion of the last available hall retains the next chapter number while Continue clamps to authored content. Arbitrary-position/intermediate saves, settings and real-phone persistence remain outstanding.

The first full browser run passed desktop and storage cases but exposed a phone test navigation race. Its trace/report are retained; the driver now waits for the destination before reloading. The next run passed the phone campaign but hit a runtime audio error on desktop. The trace's combined error is ambiguous, while code inspection establishes that the sender did not account for in-transit samples against the renderer's fixed 280-sample bound. Added consumer credit before input consumption/physics advancement, preserving field blocks and timestep. Long stalls stop explicitly; diagnostics now distinguish rejection reasons and retain current worklet stats. This is audio scheduling correctness, not a performance pass.

The final full browser suite passes 24 tests, with the existing single software WebGPU canvas skip and no retries. Ordinary keyboard/touch routes complete all three halls, save/reload/Continue and preserve progress on restart. Delayed real MessagePort delivery confirms bounded credit, exactly held physics and preserved input. Typecheck/lint, 174 unit tests in 32 files and the production build pass; seven audio tests also pass after diagnostic refinement. Built text has zero banned matches; the tested build is 502,693 bytes. Portrait/landscape Continue captures were inspected. SAVES, AUDIO_GAMEPLAY, CAMPAIGN, PLAN, DECISIONS, VERIFICATION and README record scope, hashes and both failed runs.

A final targeted extension also confirms that a sustained audio delivery stall stops after five seconds and that visible Restart restores active physics with fresh bounded credit and no failure. The ten-second regression passes; its report checksum is retained in AUDIO_GAMEPLAY. The MessagePort overload in the injected test initially needed a TypeScript signature correction; final strict checks pass.

Physics, hearing thresholds, source strengths and gameplay coefficients are unchanged. Browser output is explicitly fake audio; real phones remain pending the user's deferred Sauce reconnection. Full nine-chapter content, unresolved perception qualification, settings/checkpoints, offline behavior, final presentation and platform/audio acceptance remain unfinished. The goal stays active; no milestone or release completion is claimed.

## 2026-10-14 — Measure chapter 4 before promoting its draft

Continued after 028ac5c. Added matched full-field edge/bend experiments using ordinary player hum and clap commands, plus a validated explicit chapter-4 draft with a safe alcove and constrained final corridor. Quiet controls, identical source logs and source/HEAD guards pass. Bare bends improve normalized deep-tone transmission, but actual claps remain detectable. The authored candidate loses the hum distinction entirely: all seven tested pitches fail at all five listeners, while claps trigger detection at every position. It remains unavailable in the playable campaign.

Independent replay reproduces all 16,200 saved sweep observations and independently recomputes block RMS. Hum levels sometimes cross the absolute threshold but never exceed the required running-background contrast; minimum bearing-window length is not responsible for the missing heard decisions. No detector or source change follows from this evidence alone. DEEP_SHARP retains all measurements, hashes and limitations; PLAN, CAMPAIGN, VERIFICATION and README reflect the unfinished chapter.

The generator reproduces the exact draft bytes. Body-clearance reachability checks pass for the player route, monster corridor and protected alcove. Strict typecheck/lint and 175 unit tests in 33 files pass. The SPEC hash is unchanged. No runtime behavior, browser/GPU/phone/Colab or performance result changed. Next: establish a physically useful deep-hum/clap contrast in the actual enclosure, then ordinary-input gameplay, moving-listener fairness and browser coverage. The full game and release remain unfinished. Sauce reconnect and further 60 fps optimization remain deferred.

## 2026-10-14 — Save comfort preferences and separate the chapter-4 enclosure effects

Continued after 9561079. Compared three explicit geometry controls using fresh full three-component worlds and ordinary player sources. Opening the alcove with physical bars restores several deep-hum detections; removing the corridor alone does not. Claps remain audible in every candidate. Independent replay reproduces 21,600 observations, all candidate bytes reproduce, and source/HEAD/file guards pass. Source-spectrum analysis finds about 0.0200% of the current clap power below 10 Hz; alternate envelopes remain unadopted hypotheses. DEEP_SHARP preserves exact evidence and the chapter remains unshipped.

Implemented the remaining comfort/audio preference persistence in a separate strict versioned record. Brightness, softer flashes, alternate colours, output volume and optional local feedback survive reload, restart and resume. Denied storage permits session use; future records are preserved. Output gain changes never suppress physical sources, ear samples or hearing. Defaults retain prior behavior. SETTINGS documentation, PLAN, DECISIONS D38, SAVES, AUDIO_GAMEPLAY, VERIFICATION and README describe scope and limits.

Typecheck/lint/build and 179 unit tests pass. The full browser suite passes 30 with one known software WebGPU canvas skip. Ordinary desktop/touch playthroughs complete all three shipped chapters. New tests demonstrate a creature response while output is muted and local feedback is disabled, plus actual oscillator activation when feedback returns. Visual review prompted larger touch targets; the six final preference tests pass after that CSS change, including portrait/landscape bounds and storage/lifecycle cases. Both final layouts were inspected. Browser audio is explicit fake output; real phones and perceived sound remain pending.

The immutable SPEC hash is unchanged. Runtime solver/source/hearing coefficients are untouched. The full game remains unfinished: chapter 4's useful deep/clap contrast, chapters 5–9, mechanisms/items, perception/fairness qualification, remaining accessibility and platform release evidence are open. Next work continues the physical chapter lesson and campaign mechanisms; Sauce reconnect and further 60 fps optimization remain deferred.

## 2026-10-14 — Preserve live physics while opening sound-driven glass

Continued after `2c3ff7f`. Added opening-only coefficient transactions to the CPU and both GPU backends, including rebuilt region coverage for optimized WebGL layouts. All five live fields, clocks and GPU state resources remain intact. A strict glass controller uses only sustained local total pressure; it records the triggering sample and commits geometry at the completed tick boundary. Standalone snapshots preserve partial exposure and broken panes. Two independent ordinary-player worlds exercise opening, collision and GPU restoration; a no-hum CPU control stays blocked.

Typecheck/lint, both builds and 186 unit tests in 35 files pass. The complete local GPU corpus passes on both software backends, including the existing Chapter 3 solution. All four WebGPU and twelve WebGL layouts pass the new matrix with zero measured barrier/glass error, matching break step 98 and restoration at 70/700. The first corpus's raw-JSON property-order comparison failed despite equal player states; canonical comparison fixes the harness. The full browser run passed 31 tests, skipped the existing software canvas limitation and exposed a WebGL offscreen harness error. The corrected two-test matrix passes without retries. Both failures are retained in GLASS with fingerprints and report hashes.

GLASS, PHYSICS, PLAN, D39, FULL_SOLVER, VERIFICATION and README now distinguish tested mechanism foundations from unfinished playable integration. No room/campaign glass, creature-routing update, fracture sound or new chapter is claimed. Existing room checkpoints still need a geometry/mechanism version. The immutable SPEC checksum is unchanged. Real-phone testing awaits the deferred Sauce reconnect; further 60 fps optimization remains deferred and timing failures remain visible. The game and goal remain unfinished. Next: coherent shared-world mechanism integration, followed by ordinary room input and restart coverage.

## 2026-10-14 — Make Sauce reconnection a desktop action

The user requested easier Sauce setup. Added a desktop shortcut installer and native connection window with a settings link, masked/cleared access-key field, Europe preselected, asynchronous account check and retryable sanitized errors. The existing terminal path shares the same helper and now also defaults to Europe. The helper validates a read-only inventory response before saving a newly round-tripped DPAPI credential outside the repository; it does not load the old undecryptable key or allocate devices.

Offline synthetic checks pass for validation, request routing/timeout/no redirects, real Windows encryption/decryption, absence of plaintext key in the file, failed-request preservation, save failure and cleanup. The real window's blank/synthetic smoke test passes masked input, cleared key, bounds, asynchronous rejection/recovery and no request on invalid input. Visual inspection caught desktop-width clipping; the final 500-pixel form fits this PC's 540-pixel working area and was inspected again. The runbook and REAL_DEVICE_TESTING document setup and limits. Authenticated reconnection and physical-phone retesting remain pending user entry; no credential or real session was used in testing. The standing game-development goal remains active.

## 2026-10-14 — Integrate glass with the playable room and coherent world restoration

Continued after `2041c49`. The quiet room and listener encounter now contain an authored upper window. Browser play and CPU replays share the same complete tick: real local pressure controls breakage, the backend opens materials without resetting the field, and both geometry-owning actors restore their complete state against the opened map. Creature routing updates with collision geometry. The surface redraw and nearby needle follow the measured mechanism. Version-3 checkpoints bind field, materials, player, optional creature, rattle and pane exposure/breakage to the same content and tick. Non-glass restoration also returns an owned map.

The complete unit run passed 188 tests in 36 files before the final map-ownership fix; the four checkpoint/shared-room tests passed after it. All five shipped-level CPU exit solutions pass in two fresh processes with equal complete-state hashes and no hunt/capture. Two fresh physical walking/hum comparisons are byte-identical; the no-hum world remains blocked and the humming world opens at step 1930, commits at 1932 and crosses. Both software GPU backends independently reproduce the authored room, partial/broken restoration and all total/class sensor samples within the unchanged tolerance. GLASS retains exact measurements, provenance, failed candidates and report hashes.

The first touch demonstration broke the pane during its noisy approach, before humming. Its trace remains retained. An independently measured quiet approach uses the existing Sneak action without changing source gains or mechanism thresholds; corrected desktop and trusted touch demonstrations pass break/cross/restart checks with nonzero audio processing. Inspected captures show the opened passage and fitting portrait controls, while art and first-player comprehension remain unqualified. The earlier full-suite process ended without a final report; its test artifacts are preserved under `artifacts/glass-room-browser-interrupted-20261014`. It is incomplete, not passing evidence.

The immutable SPEC checksum is unchanged. Sauce setup was rechecked offline and the shortcut reopened, but authenticated reconnection and changed-code phone measurements remain pending. Further 60 fps optimization remains deferred; recorded full-solver failures are preserved. Chapters 4–9, bells/doors/items, persistent intermediate checkpoints, remaining accessibility/offline support and full release qualification remain unfinished.

Final integration validation completes successfully: strict typecheck/lint/build, the four focused post-fix unit tests, and the full browser suite with **36 passed / one known software WebGPU canvas skip**, zero unexpected failures/retries in 394.579 seconds. The final run includes all sixteen live-barrier layouts, both authored glass numerical worlds, desktop/touch glass demonstrations and ordinary completion of chapters 1–3. Source/assets still match the manifest after testing. Total static bytes including provenance are 526,365; the 36 non-title catalog strings have zero banned matches. Final report/build hashes and the exact skip are in GLASS. This remains development evidence, with fake audio and software rendering; no clean milestone, phone or performance acceptance is inferred. Next: physical bell-cavity/ringing and field-sensed door integration, alongside the unresolved chapter/perception work.

## 2026-10-14 — Passive Bell Room and pressure-operated door

Continued after `808680e`. Added a safe Bell Room prototype with an externally driven metal-filled cavity, lasting physical ringing, a locally sampled door latch, ordinary exit and restart. The shared world loop composes door and glass openings without closing previous openings; version-4 checkpoints preserve the door latch and its still-updating energy alongside the full field, player and optional creature. The existing source strengths, waveforms, material constants, cell size and update rate are unchanged. This does not implement chapter 7, the placeable hand bell or the finale.

Measured isolated, original-room and separate-chamber candidates before adopting geometry. The original-room placement failed the intended separation under its drip/reflections and remains unshipped. Fresh closed-door chamber controls and an independent sample audit reproduce all 64 RMS measurements: 5.75-times build-up, 34.82-times detuned separation, 51.8% retained RMS three to four seconds after release, a zero silent control and much weaker empty-geometry tail. No internal ringing oscillator or selected-note condition is used.

The full CPU gameplay comparison opens at sample 2480 and commits at 2492. Measured humming completes through ordinary movement/use; silent and detuned worlds stay blocked. Complete restoration at steps 1680 and 5880 reproduces every sensor sample, observation and final field. The initial replay omitted the exit's use action; its failed report is preserved. All 192 unit tests pass and six shipped room/chapter solutions complete twice in fresh processes with matching full-state hashes and no hunt/capture. Earlier five-level hashes are unchanged.

Both software GPU numerical worlds pass 6720 steps, 26880 total and 80640 class comparisons with zero measured normalized field/sensor/class/rattle error, matching door decisions and exit state. The first browser control checks reached the exit but timed out trying to press the already-disabled Pause button. Their reports/traces are preserved; the harness now verifies the automatic pause instead. A missing console import in the new audit tool was caught by lint and fixed. BELLS records the model, supplementary criteria, measurements, hashes, failed experiments and scope. Real phones still await Sauce reconnection; physical audio quality and full campaign/release work remain open.

Final full regression passes 40 browser tests with one retained software WebGPU display skip, no failures/retries, in 453.828 seconds. Two focused Bell Room playthroughs pass again after enlarging room links to 44-pixel targets and replacing the redundant Bell Room self-link. The final entry and completion captures were inspected; the sparse prototype still needs finished art and first-player comprehension testing. Typecheck/lint/build pass, source/assets verify, and the final development build is 538,242 bytes including provenance with zero banned matches in 36 catalog fields. BELLS retains report hashes and the full-suite/presentation-followup boundary. SPEC remains unchanged; no real-phone, physical audio, cumulative milestone or 60 fps claim follows.

The easier Sauce connector was rechecked with offline synthetic account and UI tests, and its desktop shortcut was reopened on request. Authenticated connection is still pending user entry. Next development remains the unresolved deep/sharp chapter lesson, later campaign content and mechanisms/items; the Bell Room is a separate prototype, not a completed chapter 7.

## 2026-10-14 — Test chapter-4 enclosures without changing source or hearing rules

Continued after `2359600`. Added reproducible alternating-aperture chamber fixtures and a maintained saved-ear auditor. Six geometry variants plus a seven-pitch sweep finish 66 fresh full three-component CPU worlds with unchanged source amplitudes, hearing thresholds, material coefficients, grid spacing and update rate. Narrow openings improve relative low/high transmission but still carry the actual clap. Moss faces attenuate both sounds; compact versions also fail the required contrast. All results, including failed positive controls, are retained in DEEP_SHARP. No new chapter is promoted.

Independent audit reproduces all 59,400 hearing observations and block RMS values, validates matched source hashes, and rebuilds recorded chamber geometry. Five corrupted report copies are rejected. The initial generator typecheck needed an explicit numeric loop-variable annotation; final typecheck/lint and all 192 unit tests pass. Production source and SPEC are unchanged. No new browser/GPU, human listening, real-phone or performance claim is made. The current three chapters and Bell Room remain playable; full campaign/release work continues, with Sauce reconnection and further 60 fps optimization still deferred.

The new evidence rules out these specific chamber/lining candidates; it does not prove the chapter impossible or justify loosening its requirement. Next chapter work needs a useful absolute deep-hum/clap response and measured visible reveal in the actual enclosure before an ordinary-input solution can qualify. Remaining campaign mechanics and platform work can continue independently.

## 2026-10-14 — Saved keyboard remapping and cancellation-safe editing

Continued after `41f4046`. Added a native Keyboard controls panel with main/secondary bindings for movement, sneak, run, hum, clap, throw, interact, pitch and pause. Conflicts keep the prior map and identify the existing action. Defaults preserve all old aliases and add C/[ / ]/P for clap/pitch/pause. Opening/editing pauses play and cancels adapter holds; multiple aliases keep a held action active until the last key is released. Ordinary normalized commands and replay schemas remain unchanged.

A separate strict preference record preserves future versions, owns parsed/default arrays and tolerates storage getter/read/write failures. Corrupt records are replaced only after explicit edits. Four new unit cases pass alongside the existing suite, for 196 passing tests. Typecheck/lint/build pass. No solver, source, hearing or world-save coefficient changes were made.

The first six-case browser run passes ordinary remapped gameplay, conflicts/reset and emulated-touch layout/input, but fails the three storage cases because the harness sends its first key before room initialization completes. Those failures and traces are retained; the tests now wait for active play. Inspected 390×844 and 844×390 captures fit without horizontal overflow and with 44-pixel settings targets. A separate real-browser check reproduces an existing active-play Space/disclosure focus bug for correction. KEY_CONTROLS documents behavior, persistence and evidence limits. Final regression results follow after completion; no real-phone or performance acceptance is claimed.

The complete browser run finishes with 42 passed, four movement timeouts and the known software WebGPU display skip. Trace analysis confirms continuing sneak movement rather than lost input. Review identifies roughly 1,400 eagerly created native option nodes in every closed room/trace. The panel now constructs its controls only while open and removes them on close. The separately reproduced focused-disclosure Space interception is also fixed. All eleven targeted follow-up cases pass without increasing any time limit: both three-chapter routes, both glass playthroughs and all seven remapping/focus cases. The full suite was not repeated after these final UI fixes; all failed runs remain retained.

Final typecheck/lint/build pass, source/assets verify after execution, and the 545,424-byte development build has zero banned matches in 60 non-title catalog fields. KEY_CONTROLS records hashes, inspected captures and exact boundaries. The 196-test unit run remains passing; physical sources/solver/hearing and SPEC are unchanged. This is not real-phone, audible-quality, sustained-performance or full-release acceptance. Next: remaining campaign content, perception qualification, items/checkpoints, captions/offline support and eventual real-phone reconnection.


## 2026-10-14 — Playable Pump Hall and measured masking controls

Continued after `4bfdb62`. Added a 128×96 machinery/creature/cloak development room, ordinary keyboard/touch entry/exit/restart and a content-bound solution. Its full three-component field, source timing and blind listening rules are unchanged. The protected alcove admits the player but excludes the larger creature; both can reach the later exit. The machine's phase restores through the common field clock. This remains a prototype separate from the three-chapter campaign.

Six physical controls produce 1,800 frames. With the pump on, later footsteps add no detections or changes to the machine-only creature trajectory. With it off, footsteps cause later detections. However, all four walking controls escape without hunt/capture: neither machine nor cloak is necessary in this draft. This is evidence for masking integration, not a completed chapter-six challenge. Independent ear replay and consistency auditing pass; four deliberately corrupted reports fail. The original four-arm diagnostic and exact hashes remain in MACHINE_ROOM.

All 201 unit tests and sixteen fresh-process ordinary solution replays pass. Eight focused browser cases pass, covering keyboard/touch Pump Hall, Bell Room, cloak rehearsal and all three opening chapters. Both Pump Hall screenshots were inspected; layout fits but art and first-time discovery remain unfinished. Typecheck found a numeric inference issue in the new report auditor; its explicit Frame annotation fixes the error without changing game/build inputs. Final typecheck/lint and source/asset audit pass. The measured development build is 551,082 bytes with zero banned matches in 67 non-title strings. This is software rendering and fake audio; the full browser suite and clean cumulative verifier were not rerun.

The Sauce shortcut and private connection form were reopened after offline synthetic account/UI checks passed. Authenticated reconnection awaits user entry; no real account was read and no phone session was allocated in this work. Performance work remains deferred with failures preserved. Next: meaningful chapter-six route, remaining chapter lessons/items, captions/offline support and real-phone checks after reconnection. Full release remains incomplete.


## 2026-10-14 — Complete-build offline loading and safe updates

Continued after `4919ee7`. The production build now emits a worker with the exact asset hashes and source fingerprint. It caches the complete bundled game plus the build record required by room startup, exposes readiness on the entry/room pages and keeps each installation's cache separate. New releases wait for existing tabs to close; corrupt/mixed installs leave the active release intact. Missing retained files can be refilled from the matching connected build, while denied storage leaves online play available. Diagnostics and development builds do not register the worker.

The first three-case, intermediate five-case and final six-case focused browser runs pass. The final cases cover a cold offline ordinary chapter completion on desktop and emulated touch, offline startup of every other shipped room, Continue persistence, throwing worker access, denied worker CacheStorage, corrupted updates, two-tab waiting/activation, cache-scope isolation and eviction/reconnection. No tests access private credentials or public services. Initial lint caught one unused worker global; typecheck and lint pass after correction.

The full 58-case browser run completes with 54 passed, three ambiguous status-selector failures and the existing software WebGPU canvas skip. The expected capability text is present; selectors now target the original device-status element explicitly. Screenshot inspection also catches dimmed offline text behind the artwork; its stacking is corrected and both final layouts inspected. The 20-case follow-up passes nineteen cases but reveals that a cached build record bypasses the startup-race test's page network interceptor. That test now holds the game's fetch before either cache or network handling, with a ready cache and all original pause/resume assertions. All fourteen corrected foundations cases pass. Every failed report and trace is retained.

Final review includes emitted asset hashes in the cache version, so different outputs from identical source inputs cannot overwrite an active cache. The update fixture now tests that exact case. A fresh full unit run passes all 201 tests; strict typecheck/lint/build pass. All twenty final offline/foundations browser cases pass without skips/retries in 99.076 seconds. Final source/assets verify and the 558,999-byte build has zero banned matches across 71 non-title strings. OFFLINE records precise hashes and the full-run/follow-up boundaries; the complete 58-case suite was not rerun after these focused fixes.

No real-phone, physical-audio, target timing or clean release acceptance is inferred. The original SPEC is unchanged and no simulation/gameplay coefficients changed. Sauce reconnection remains pending user entry. Next: remaining chapter lessons/items, perception qualification, captions and eventual real-device release evidence. Chapters 4–9 and the complete game remain unfinished; further 60 fps optimization is still deferred.

## 2026-10-14 — Compact passive hand-bell candidate

Continued after `30d8453`. Thirty-four fresh CPU worlds compare smaller cavities, empty-space controls and silence using the unchanged finite stone-impact waveform and material coefficients. The initial, compact and three-cell-neck rounds fail the predeclared criteria. A 2×2 interior with a four-cell neck qualifies: 0.546875×0.3125 m overall, about 19% retained far RMS five to six seconds after release, late far RMS above 0.00002 and a 12.3 Hz dominant peak. Independent trace analysis and six deliberately corrupted-report rejections are recorded in HAND_BELL.

Two new software browser cases compare all three sound classes and five fields against uninterrupted CPU execution through 5,292 steps. Each GPU restores its own state at steps 252 and 2,520; fields and every total/class sample match exactly on this host, and the bell retains its tail criteria. The additional finite creature/world sources produce nonzero attributed responses. Typecheck/lint/build pass and tested build provenance verifies, including the new fixture dependency.

The concurrent unit run has 198 passes and three existing physical-test timeouts. The full serial rerun passes all 201 with unchanged assertions/timeouts. All reports are retained; HAND_BELL contains their hashes and reproduction commands. No full browser regression, physical audio, real-device speed or release acceptance follows. The desktop Sauce connector was reopened after synthetic account/UI tests passed; user entry remains pending and no phone was allocated. Next: live bell placement, ownership, collision/navigation and complete-world restoration, then ordinary PC/touch and moving-creature decoy checks. The campaign and full game remain unfinished.

## 2026-10-14 — Bell insertion into a moving field

Continued after `b17f599`. Added a completed-tick acoustic insertion operation and a matching collision planner for the measured 25-cell bell. It retains pressure in metal, projects face velocity to preserve momentum as density rises, absorbs newly rigid state and rejects removal/halo edits. The collision planner rejects terrain, bodies and reserved emitters before preparing an owned field/map pair. Common aim normalization supplies a provisional 0.9 m reach. D45 records this explicit dissipative approximation; it does not simulate mechanical motion during installation.

Four new unit cases cover geometry equality, placement rejection, nonmutation, state restoration, projection/energy, invalid transitions and aim validation. All 205 tests pass in the full serial run. Typecheck/lint/build pass. The four-case browser run passes static and active-field insertion on both backends. After final input guards, both insertion cases pass again; all fields and sensor samples match CPU exactly across insertion and subsequent restores, with the same qualifying late ring. HAND_BELL records hashes and verified source/assets. No full browser suite or physical-phone run was performed.

This prepares the physical installation transaction; the game still needs ordinary command handling, inventory ownership, occluded-reach checks, backend installation, complete-world item saves and moving-creature decoy playthroughs. No player-facing placement control was added yet. Sauce remains pending user entry. Further 60 fps optimization stays deferred; the complete game remains unfinished.

## 2026-10-14 — Playable carried bell and resident GPU insertion

Continued after `fa8a82c`. The new hand-bell rehearsal is available from the room's entry links. Hold the throw key or Place bell, aim nearby and release to place and strike it once. Cancellation or an obstructed placement retains the item. Its physical cavity keeps ringing after the finite strike; collision blocks movement through the placed object. Restart restores the carried bell. The safe rehearsal has no creature and does not complete chapter 7.

The shared tick validates reach, bodies and reserved sources before inserting the projected field into resident CPU/WebGPU/WebGL2 state. It preserves all three sound classes, fourteen substeps and the existing coefficients, ordinary source pulse and presentation resources. Version-6 in-memory world checkpoints bind ownership, placement and material geometry to player pulses, mechanisms and the complete field. Browser Continue remains entrance-based. Pickup of a placed bell is not implemented.

All 209 tests pass in the serial unit suite. Four strengthened world cases pass again, now including actual nonzero rattle continuation. The full browser run completes with 61 passes, two old menu-count assertion failures and the known software WebGPU presentation skip. Both corrected Bell Room playthroughs pass separately, preserving all gameplay/touch/audio checks. Native insertion parity, busy-operation rejection, hand-bell keyboard/touch controls, all earlier rooms, offline startup/update and recovery tests pass. Original failed reports/traces are retained, and both final screenshots were inspected. HAND_BELL records the exact hashes and scope; this is software Chrome with fake audio, not physical-phone or audio-quality acceptance.

Two eighteen-process replay runs pass across six prototypes and chapters 1–3. The final run includes corrected report metadata; every pre-existing room hash matches the prior sixteen-process evidence, and both bell hashes match. Typecheck/lint and verified source/assets pass. The build is 575,306 bytes with zero banned matches in 76 non-title fields. SPEC is unchanged. This is a feature integration check, not clean cumulative milestone/release verification.

The user requested easier Sauce setup. Offline account and native-window checks passed again; the desktop shortcut was refreshed and the private masked-key form opened. Authenticated connection still awaits user entry. No real credential was read and no phone or Colab session was allocated. Next: moving-creature decoy qualification and remaining campaign lessons/chapters, captions, art/audio refinement and platform acceptance. Chapters 4–9 and the complete game remain unfinished; further 60 fps optimization stays deferred.

## 2026-10-14 — Bell distraction with a moving creature

Continued after `f8a0d03`. Added an ordinary-input open-space comparison of cancelled placement, stone and hand bell, standing still or sneaking 3.25 m away. Six fresh CPU worlds run 480 ticks each, with the full three-component field, moving creature, voices, route service and contact. The first run fails in diagnostic hashing of absent bell state for the stone; the explicit null correction leaves production code unchanged, and the failed report remains retained.

The complete run and separate saved-ear audit pass. All 2,880 brain decisions and capture receipts replay from permitted inputs. Source checks verify one identical 252-sample impact per stone/bell, with the ordinary stone flight delay retained. All six player paths match within movement groups. Six corrupted-report cases are rejected. Typecheck/lint pass; no runtime input, physical coefficient or hearing rule changes. HAND_BELL records exact protocol, results and hashes.

The bell draws the creature 1.093 m toward its placement point, while the sneaking player leaves. Yet the last eligible hearing is at sample 196, during the initial strike; sustained attention to free ringing is unproven. The stone also attracts it, and the no-item moving control remains safe. All arms have zero hunts/captures, so this is useful behavior evidence, not a necessary decoy challenge or chapter-7 acceptance. Next: enclosed campaign lesson/challenge and remaining chapters, with no gate weakened. Sauce reconnection remains pending; no phone or Colab allocation. Full completion remains open and further performance optimization stays deferred.


## 2026-10-14 — Authored bell chamber draft

Continued after `251c0bf`. Added validated chapter-data support for existing glass, doors, rattle/feedback positions and carried-bell ownership. The chapter-seven first chamber at `room.html?draft=7` combines an actual enclosing wall, passive moss lining, cavity/door, portable bell and moving listener. It uses the common full physical world and remains outside chapters 1–3 progression and Continue. No coefficients, hearing rules or budgets changed.

The first late-departure route opens the door but is physically blocked by the approaching creature. The early-departure route completes without a hunt/capture, while detuned/silent controls remain blocked by the closed door. The final three-arm run preserves all pressures/poses/commands; an independent saved-pressure auditor reproduces 20,160 door updates. Six corrupted report controls are rejected. Two fresh draft replays match complete state hashes; all eighteen earlier replay hashes remain unchanged. [CHAPTER7](CHAPTER7.md) records protocols, failures, exact identities and limits.

All 211 unit tests and eleven targeted browser checks pass. New coverage restores the live opened-door/placed-bell/creature world and exercises ordinary keyboard/touch completion/restart plus offline draft loading. Failed doorway-alignment and arbitrary-waypoint browser attempts are retained; the final harness uses ordinary Sneak alignment and the actual exit radius without changing game geometry or physical assertions. A test collection JSON-import failure was corrected with Node file loading. Final screenshots were inspected; sparse art, exit readability and duplicate completion copy need polish. Full browser/cumulative release verification was not rerun.

Typecheck/lint and verified source/assets pass. The development build is 632,586 bytes with zero banned matches in 79 non-title strings. This remains a small chamber draft, not full chapter 7: safe discovery, larger challenge, glass integration, bell utility, bots, enclosure-specific GPU numerical checks and physical-phone/audio evidence remain open. The rest of chapters 4–9 and release work continue; performance optimization stays deferred.

The easier Sauce connector was revalidated offline and its desktop window reopened on request. User connection remains pending; no real credentials were read, and no phone or Colab sessions were allocated.


## 2026-10-14 — Combined bell-chamber GPU world

Continued after `dfaccfd`. Added a content-bound comparison for the actual authored chamber on WebGPU and WebGL2. Each GPU world independently advances its own player, listening creature, door, placed bell and rattle. Three complete-world restores exercise closed-door build-up, the placed bell's active strike and subsequent free ringing. All five fields, materials, clocks and subsequent actors/mechanisms are compared against uninterrupted CPU play. No production source/physics or authored map changed.

Both numerical browser cases pass: 40,320 total and 120,960 attributed values per backend, exact complete actor/mechanism/collision agreement, zero hunt/capture and ordinary exit completion. Field/total-sensor/rattle error is zero; attribution differs by approximately 1.340e-37 relative to the reference peak, far below the unchanged 0.001 limit. All three components run; the chapter has no component-2 world emitter. [CHAPTER7](CHAPTER7.md) records checkpoint phases, report hashes and scope.

Five keyboard/touch/offline regression cases also pass on the same build. Typecheck/lint/build and source/asset verification pass; 638,431 development bytes and zero banned matches in 79 non-title strings. The touch capture was inspected; the dark box layout, simple creature and duplicate completion copy still need polish. Full browser/unit/replay/cumulative suites were not rerun for this diagnostic-only change. Prior 211-unit and eighteen existing replay results retain their original scope.

This closes the draft's local combined GPU numerical/restoration gap, not M6.4 or phone acceptance. The larger lesson/challenge, glass integration, useful carried-bell choice, remaining chapters, captions/art/audio and fairness/release checks still need work. Sauce connection remains pending; no credential read, physical phone or Colab allocation. Further frame-rate optimization stays deferred under the user instruction.


## 2026-10-14 — Field-driven sound captions

Continued after `7cf3fe0`. Added an optional Sound captions control to Comfort and sound, a noninteractive high-contrast overlay and saved version-2 preferences. Captions read only the player's total/class ear samples, naming received player, creature and room sounds with an optional louder-ear description. They receive no hidden actor position, intent, mechanism state or input event. A generic mixed cue covers constructive combinations with no distinct class. Pause/failure/restart clear display history; captions remain independent of output volume, physics and complete-world checkpoints.

Version-1 preference records migrate in memory with captions off while preserving all prior values, and are written only after an explicit edit. Future formats are preserved. All 219 unit cases pass, including actual propagation, silent/cancelled/masked/mixed input, ignored remote sensors, expiry/reset, nonmutation and preference migration. Typecheck/lint/build pass.

The initial nine browser cases pass. After adding the mixed-signal fallback, bounded fallback text and landscape/storage coverage, all sixteen final cases pass, including ordinary desktop/touch opening chapters and bell-chamber draft, captions, settings and offline play. A final pump follow-up passes with explicit console/page-error collection. The full browser suite was not rerun. Desktop/portrait/landscape captures were inspected and show readable captions within the stage without covering controls. [CAPTIONS](CAPTIONS.md) records thresholds, hashes and exact evidence scope.

Source/assets verify; the development build is 643,133 bytes with zero banned matches in 87 non-title strings. No physical coefficients, hearing rules, source timing or chapter content changed. This is a sound-group caption layer, not specific key-sound recognition or completed accessibility acceptance. Human/assistive-technology and actual phone checks remain open. Sauce still awaits user connection; no credential read or phone/Colab session. Continue remaining chapters and polish; further 60 fps optimization remains deferred.


## 2026-10-15 — Readable Sauce connection window

The user reported that the native connector's fields were too small to see. Replaced its fixed, DPI-unaware layout with a resizable window, Windows DPI awareness, a scrollable single column, 24-pixel text and full-width inputs at least 52 pixels tall. Connect/Close buttons are large, and status changes scroll the result into view. Username/key input and the asynchronous private helper remain unchanged. The desktop shortcut now opens the replacement.

The blank/synthetic form check passes at 500/740-pixel client widths, including input sizing, nonoverlap, key masking/clearing, blank rejection, asynchronous error recovery and visible status. Both blank captures were visually inspected. The offline account-helper suite passes using synthetic credentials and mocked HTTP. No saved real credential was read, no real input window was captured, and no phone session was allocated. Authenticated connection still awaits user entry.

Chapter-seven extension work remains in progress independently. Its current ignored reports preserve ordinary full-world trials: early departure reaches the new gallery without hunt/capture; a clap breaks its pane but triggers hunting, while the first bell/hum alternatives have not yet broken it. The existing playable draft is unchanged; candidate tools remain unfinished, outside this connector fix.


## 2026-10-15 — Measured continuous bell-and-glass route

Extended the chapter-seven first-chamber geometry into one continuous 144×96 candidate with a glass gallery, the original moving creature and carried bell. The shared room tick runs the complete unchanged solver, actor sources, doors, glass, item placement and collision; no scripted mechanism or hearing shortcut is used. Earlier blocked and insufficient-pressure routes are retained.

The final five-arm CPU comparison finds a useful choice: placing the bell and humming opens the pane after release and reaches the exit without hunt/capture. Same-position hum-only, bell-only and no-gallery-action controls remain blocked. A clap opens the pane and completes but causes 151 hunt ticks. The independent saved-pressure auditor checks 70,000 mechanism sample pairs, exact commands and state consistency; six altered reports are rejected. Typecheck/lint pass. [CHAPTER7](CHAPTER7.md) records geometry, parameters, timings and scope.

This remains a measured candidate outside the playable draft, pending ordinary browser/touch integration, GPU/full-world restore checks, discovery, fairness and full chapter pacing. No full unit/browser/release claim is made for a diagnostic-only change. On the same turn the user reconnected Sauce Labs; authenticated inventory succeeds in Europe, lists iPhone 15 and Galaxy S23 FE, and the latest-100 matching-job audit finds 43 ended jobs with zero active. Fresh physical-phone checks follow on the current game build.

The successful candidate also repeats exactly in a fresh process, including all trace data and its complete final-field/actor/mechanism hash. Its report and source/content identities are retained in the chapter evidence manifest.


## 2026-10-15 — Real-phone control regressions resumed

Sauce connection now works. Built the current runtime and ran the expanded Listening Room suite on both physical phones. The first Android run passed ten checks before detecting Interact below its 755×298 landscape viewport. A four-row CSS layout fixes this without shrinking targets or changing gameplay. A local bounds/nonoverlap regression covers that viewport and three others; it and five caption/chapter-seven regressions pass.

The corrected Galaxy S23 FE run passes all thirteen checks. The first iPhone run passes eight, then observes Hum without any pitch change; its harness pressed the track centre. The corrected harness targets the current native thumb and the iPhone 15 passes all thirteen checks, with pitch changing 0.35 to 0.51 while humming. Android uses WebGL2 and iPhone WebGPU. Both passing runs match the same source/assets. Captures were inspected and show usable primary controls; art remains preliminary.

All four allocations confirm cleanup, and the latest-100 audit shows 47 matching jobs with zero active. Both passing phones report two final audio underruns; these are digital-output/control checks, not listening quality or performance acceptance. Phone campaign, persistence/offline/settings/captions and lock/background recovery remain pending. [AUDIO_GAMEPLAY](AUDIO_GAMEPLAY.md#october-15--reconnected-physical-device-checks) records exact evidence. Typecheck/lint/build and source/asset audit pass. The full unit suite is unchanged from its prior 219-test result and was not repeated for CSS/harness work. Further 60 fps optimization stays deferred.


## 2026-10-15 — Playable bell/gallery integration and fine touch tuning

The current chapter-seven draft now connects the enclosed door chamber to the measured glass gallery in one 144×96 field. It preserves cell size, timestep, three sound classes, all mechanisms and creature rules. Historical first-chamber fixtures and reports stay reproducible. The fixed reference route repeats on CPU and both software GPU backends complete four restores, with numerical error below the unchanged specification bound and exact decision/geometry agreement. Internal floating filter equality is reported separately; its initial strict comparison failures remain documented.

All 219 unit tests pass. The final eight browser regressions cover ordinary desktop/touch gallery completion and restart, fine tuning, short landscape bounds, cold offline loading and denied-worker online play. Two fresh CPU processes per exported browser route reproduce identical final hashes and zero hunts/captures; matched inputs without bell placement leave the pane intact. The chosen gallery tone was found through ordinary pitch adjustment after earlier fixed-tone routes failed. These results do not establish discovery, full chapter pacing or fair challenge across seeds.

The new large fine-pitch buttons work with a second finger while Hum is held. The initial Android click-only failure is fixed by direct pointer handling. Both physical phones pass all fourteen Listening Room checks and both orientations on the updated runtime; their campaign/gallery play remains untested. All three new phone sessions confirm cleanup and the latest-100 audit finds 50 matching ended jobs, zero active. [Chapter evidence](CHAPTER7.md) and [phone evidence](AUDIO_GAMEPLAY.md#october-15--fine-touch-tuning) retain exact artifacts, source fingerprints and failures. Further 60 fps optimization stays deferred; full campaign/release acceptance remains incomplete.


## 2026-10-15 — Sauce connection confirmed on the committed build

Authenticated Sauce access succeeds. A fresh room build of clean commit e7b725a passes all fourteen existing Listening Room checks on physical Galaxy S23 FE / Android Chrome and iPhone 15 / Safari. Both reports match the same source/assets, and all four portrait/landscape captures were inspected. No game or harness code changed.

Android records 10 underruns at the first clap checkpoint and 3 in its final output stream; iPhone records 0 at both. Streams reset around pause/resume. Both produce digital output, but listening quality and sustained audio acceptance remain open. Both sessions confirm cleanup; the final latest-100 audit finds 52 matching jobs and zero active. [Detailed evidence](AUDIO_GAMEPLAY.md#october-15--connection-confirmation-on-the-committed-build) records hashes and scope. Full campaign and 60 fps acceptance remain incomplete; no unit or cumulative suite was repeated.


## 2026-10-15 — Monster footsteps use authored floor surfaces

The monster now uses the same floor-source gains as the player, retaining the original planted surface throughout each pulse and across checkpoint restoration. All construction/geometry-rebuild paths supply validated, owned floor data; the blind brain and physical solver are unchanged. Player gains, monster voices and timing retain their previous values. [Encounter evidence](ENCOUNTER.md#surface-dependent-monster-footsteps--october-15) describes the change and its limits.

All 230 unit tests pass. Eighteen fresh-process prototype/opening-chapter solutions still complete without hunt/capture, with matching paired complete-state hashes. Chapter 7's reference solution also keeps its previous final hash. Both local GPU backends pass the new four-surface/eight-restore diagnostic. The broader browser run passes six checks, including desktop/touch opening routes, both Chapter 7 GPU full-world comparisons and WebGL encounter/respawn behavior; the known Windows SwiftShader WebGPU canvas case remains explicitly skipped. Representative desktop/landscape captures were inspected; visual content remains preliminary.

The same focused physical-source diagnostic passes on Galaxy S23 FE Chrome/WebGL2 and iPhone 15 Safari/WebGPU. Both phone reports match source/assets and confirm cleanup; the final latest-100 audit finds 54 matching jobs and none active. This is correctness evidence, not full-game phone, touch/audio or performance acceptance. Typecheck, lint, build and source/asset validation pass. The full development bundle is 731,319 bytes with zero prohibited matches across 89 non-title text fields.

The unchanged 100-seed reckless corpus passes again: 100/100 caught in each of chapters 2 and 3. All four 30-second silent-player challenges finish without capture, player displacement, player-attributed ear pressure or a capture receipt. These finite diagnostics preserve their existing scope; broader perception/checkpoint/ambient prerequisites remain open. Full campaign, perception prerequisites and release gates remain incomplete; further 60 fps optimization stays deferred under the user instruction.

## 2026-10-15 — A measured stationary deep/clap contrast

Added a short-expansion diagnostic with unchanged production sources, three-class full physics and hearing. Four candidates fail the intended five-receiver contrast. A seventh expansion in the narrow moss-lined variant preserves deep detections at all five while eliminating clap detections there; the matched plain passage detects both. A fresh-process repeat exactly matches all saved arm data and final field hashes. The analytical screen's leading prediction failed and is retained separately from physical evidence.

The maintained auditor reconstructs geometry, replays all 57,600 saved observations, independently checks block RMS and rejects eight corrupted reports. Typecheck/lint pass. [CORNER_FILTER](CORNER_FILTER.md) records the protocol, failures, hashes and scope. No runtime or chapter asset changed; earlier unit and real-phone passes remain their own evidence, with no new browser/phone/performance claim.

Chapter 4 remains unshipped. The stationary probes show faint illumination and only initial deep detections; nearby positions, movement, visual/auditory usefulness, safe discovery and ordinary-input play must be tested before integration. The campaign remains incomplete, and further 60 fps optimization stays deferred.

## 2026-10-15 — Position robustness and visible weak sound

The seven-chamber candidate fails all four 0.3125 m source offsets. Extending to eleven chambers preserves deep detection and suppresses the actual clap at all 25 tested stationary source/listener combinations, with positive matched controls. Ten guarded runs and 96,000 additional audited observations retain both failures and successes. Full-world moving-creature behavior, ordinary input, discovery and the authored chapter remain next; [CORNER_FILTER](CORNER_FILTER.md) records the limits.

Implemented a uniform display-only exposure curve after inspecting faint field maps. Acoustic state, hearing, sources and stored reveal stay unchanged. Eight actual raw/display readbacks pass on each local GPU API, with all final calibration RGB bytes exact. The initial readback-helper overlap error is retained and corrected. Two held-hum desktop/touch checks and both ordinary opening-campaign routes pass. Hum and representative campaign captures were inspected: illumination is clearer and controls fit, but art remains preliminary. Typecheck/lint/build/source-asset audits pass; full bundle 733,483 bytes, 89 text fields, no banned matches. [REVEAL_EXPOSURE](REVEAL_EXPOSURE.md) binds exact evidence; no full unit/physics/timing suite was rerun for presentation-only runtime edits.

The new Android allocation is rejected because Sauce reports zero public-device concurrency. No session identifier returns; a subsequent read-only latest-100 audit finds 54 matching ended jobs and zero active. The account restriction prevents new phone evidence for this display change; no iPhone retry or subscription change was made. Full campaign and release acceptance remain incomplete, with further 60 fps optimization deferred.
