# Standing Wave implementation plan

Planning date: 2026-10-11. Status: **M1 CPU physics and foundations verified from a clean checkout; M2 full GPU integration underway and full release incomplete. Both full GPU solvers pass current numerical comparisons on the tested real phones, but full-workload timing misses the unchanged phone budget. Earlier sustained bare-fixture passes do not carry into full physics. Fixed-tick source/sensor handoff is implemented; performance, recovery and representative-device coverage remain open.**

This plan was prepared in response to the user's planning request, followed by authorization to initialize the private repository and start implementation using SwiftShader for testing. The user subsequently required the full game on both PC and phone; phone support is now part of the baseline. [SPEC.md](SPEC.md) remains an exact copy of the original attachment. [REQUIREMENTS.md](REQUIREMENTS.md) records authoritative user amendments, including those that supersede the original desktop-first and M8 phone scope. Proposed interpretations below do not independently amend either source. [DECISIONS.md](DECISIONS.md) contains reasoning, calculations, sources, and unresolved questions. [PROGRESS.md](PROGRESS.md) records what has actually been done.

## 1. Approach and critical path

Latest large-hall integration (October 15): the separate [echo-hall draft](CHAPTER5.md), `?draft=5`, now demonstrates an ordinary escape while reflections misdirect the freely moving creature. Twelve stationary physical worlds and 7,200 saved-ear decisions establish material-dependent routes; the southwest pair separates by 5.245 m. A four-arm ordinary crossing repeats exactly: stone/claps exits, moss/claps is blocked, both no-clap routes exit. Two fresh production draft solutions agree without hunt/capture. All 236 units, typecheck/lint, build audit and four focused browser checks pass, including ordinary desktop/touch completion and independent full-world/four-restore comparisons on both GPU APIs. This advances M6.2 without checking it off: fuller architecture, readable teaching, pacing, danger/fairness and real-phone acceptance remain required. [Vercel setup](VERCEL.md) provides an additional route for the user's own phone testing; the observed older-commit engine failure is fixed in deployment configuration, but a successful hosted build is not yet verified.

Latest ordinary listening correction (October 15): the creature holds its initial head axis for 0.2 seconds, turns once and holds the second axis until investigation at 1.2 seconds. Rapid repeated onsets still trigger hunt. The new [physical comparison](MONSTER_LISTENING.md) resolves the second clap at all seven tested positions, with 15,120 independently replayed decisions across 42 worlds. All 235 units, 22 paired CPU level replays, the complete 100-seed reckless tests for chapters two/three, four frozen controls and both standard software GPU comparisons pass. Chapter three's decoy replay now waits 0.8 seconds longer. The small echo fixture still offers no useful escape advantage, continuous hum remains unresolved, and larger chapter-five authoring is next. Physical-phone verification remains blocked by the last zero-concurrency allocation failure despite working credentials. Longer browser/draft restore evidence is tracked in MONSTER_LISTENING.md; none of these individual results closes a cumulative milestone.

Latest direction qualification (October 15): the [north-reflector fixture](ECHO_LAYOUTS.md) passes fresh A1/A2 individual measurements over the unchanged 200-case corpus, with 0.628221° open and 1.658204° echo medians, no missing bearings, and a 2.639523× ratio. Fresh open references/observations and independent echo runs repeat exactly. The verifier now requires a matching saved-ear audit and derives reported statistics from complete trial rows. Gameplay physics and hearing are unchanged. This removes the scripted A2 failure for the new default layout; M4.5 remains open because A4 and cumulative qualification are unfinished. Chapter five still needs full-world gameplay and human/phone acceptance.

Latest chapter-four integration (October 15): the measured eleven-expansion geometry is now the separate [folded-passage draft](CHAPTER4.md), with matched moving-creature controls and completed deep/no-hum CPU routes. Two fresh production solution replays agree without hunts/captures. The full unit suite passes 231 tests. Ordinary desktop/touch routes and independent full-world comparisons on both local GPU backends now pass, including four GPU-world restores each. The touch route uses two short detours around the creature; failed fixed-side and long-detour approaches remain recorded. Both exported browser routes also repeat exactly in fresh paired CPU processes with no hunts/captures. M6.1 remains unchecked: this short demonstration does not establish discovery, a required bend-routing challenge, full chapter pacing, danger/fairness or phone acceptance. The earlier failed geometry and experiments below remain historical evidence.

Build a small, delightful acoustic toy on a proven simulation, then a fair opponent, then the campaign. Do not create nine chapters before finding out whether the required solver, fallback, audio, and acceptance suite are viable.

Critical path:

**Contract definitions → M0 tooling → early solver performance preflight → M1 CPU physics → M2 complete GPU backends and performance → M3 Listening Room/review bundle → M4 monster → M5 chapters 1–3/review bundle → M6 chapters 4–9 → M7 release → optional M8.**

Earlier October 15 [chapter-five transfer tests](CHAPTER5.md): 42 full CPU worlds and 15,120 independently replayed brain decisions show that the passing scripted small reflector did not supply an ordinary escape mechanic. Paired paths differ by at most 0.103627 m and closest approach is unchanged. The subsequent listening correction and larger hall are recorded above; these earlier failures remain evidence, and M6.2 remains open.

October 14 amendment: continue development with performance failures explicitly retained; further 60 fps optimization is deferred for now. The user authorized continuation across the earlier review stops. Deliver review bundles without inventing review approval. The user reconnected Sauce on October 15; authenticated inventory succeeds and current-build phone retesting has resumed alongside local development.

Chapter 4 investigation: [matched full-field experiments](DEEP_SHARP.md) retain a failed authored candidate. All seven tested hum pitches fail to trigger hearing there while actual claps are detected. The draft remains outside the campaign; its useful physical contrast and ordinary-input solution must be established before promotion. Existing hearing thresholds and source strengths remain unchanged.

Later enclosure controls add six alternating-aperture layouts and a pitch sweep, with 66 fresh worlds and 59,400 independently reproduced hearing observations. Narrower openings still carry the clap; moss-lined versions also lose the required deep response. Compact geometry does not resolve the contrast. These failed diagnostics remain outside the campaign; no source, detector or release criterion was weakened.

Short-expansion follow-up (October 15): a seven-chamber geometry now carries the ordinary deep hum to all five stationary receivers while the actual clap remains undetected; the matched plain passage carries both. Saved arm data repeats exactly, and 57,600 observations across successful and failed candidates are audited. Probe illumination is faint; robustness, visible usefulness and ordinary gameplay remain required before chapter 4 promotion. See [CORNER_FILTER](CORNER_FILTER.md).

The seven-chamber result subsequently fails four nearby source-position checks. An eleven-chamber extension passes all 25 tested stationary combinations, with 96,000 additional audited observations across both candidates. The [uniform display exposure curve](REVEAL_EXPOSURE.md) improves weak received-light visibility without changing physical state or hearing. Local GPU readback and ordinary desktop/touch opening routes pass. Moving-creature response and Chapter 4 gameplay remain next. A fresh Sauce allocation is rejected for zero public-device concurrency; current display verification on real phones remains open, with no active jobs in the subsequent audit.

Presentation preferences: [comfort and sound settings](SETTINGS.md) now persist brightness, softer flashes, alternate colours, output volume and local feedback. These are independent of physics and campaign saves, with storage-denied session behavior and newer-record preservation. Saved remapping is implemented. [Sound-group captions](CAPTIONS.md) now describe actual player-ear samples and preserve version-1 preferences through an explicit version-2 migration. Specific key-sound recognition, accessibility review, real-phone acceptance and the rest of M7 remain unfinished.

Mechanisms: [pressure-driven glass and live barrier geometry](GLASS.md) preserve the active field across CPU/GPU material edits. The quiet room and listener encounter now use a shared actor/mechanism tick, an authored upper window, surface redraw and version-3 world checkpoints. Ordinary CPU routes distinguish sustained humming from the matched no-hum control, and existing exit solutions still complete. Browser/GPU evidence is recorded with its exact scope in GLASS. Campaign glass, bells, doors and additional chapters remain unfinished.

Bell development: the separate [Bell Room](BELLS.md) adds a passive externally driven cavity and a total-pressure-operated latched door. The ordinary CPU solution opens/crosses/exits; silent and detuned controls remain blocked, and version-4 restoration reproduces all samples/state. Door/glass geometry composition preserves both openings. This prototype does not finish chapter 7, the placeable hand bell, or the remaining campaign. Current validation and prior failed placements are recorded in BELLS.

Portable bell: the [hand-bell rehearsal](HAND_BELL.md) now exposes ordinary hold/release placement of the measured 0.546875×0.3125 m passive cavity. It retains about 19% of its initial free-ring RMS after five seconds in the isolated fixture with the ordinary finite stone strike. Runtime placement preserves the resident field, rejects blocked reach and consumes ownership only on successful installation. Version-6 world checkpoints include held/placed state and the active strike. Creature-decoy qualification and chapter-seven integration remain open under M6.4.

The first six-world open-space comparison now confirms ordinary bell placement draws the moving creature 1.093 m toward it while the player sneaks away. Hearing ends during the strike; sustained attention to free ringing is unproven. Stone and no-item walking controls also remain safe. The saved-ear decision/capture audit passes, but the enclosed lesson/challenge and item utility need authoring and testing before chapter-7 qualification.

The [chapter-seven first-chamber draft](CHAPTER7.md) now combines an enclosed cavity, sound-operated door, placed hand bell and moving creature in authored chapter data. Its ordinary early-departure CPU route completes without hunt/capture; detuned and silent controls stay blocked. The draft is accessed separately with `?draft=7` and does not alter Continue or claim full chapter completion. Both software GPU backends now reproduce the full creature/door/bell route and three complete-world restores against the CPU. Broader lesson/challenge, fairness and physical-phone qualification remain open. A continuous glass-gallery candidate now has a full CPU route in which bell plus hum breaks the pane without hunting; matched hum-only, bell-only and silent gallery controls remain blocked, while a clap completes with hunting. The gallery is now in the playable draft. Both software GPU backends complete its fixed route and four restores under the existing numerical/decision criteria, and ordinary desktop/touch routes open the gallery and exit. Full chapter pacing, first-player discovery, fair challenge and real-phone gallery play remain open. See CHAPTER7 for integration failures, exact floating-state differences and the distinct route settings.

The insertion layer prepares matching field/collision snapshots at a completed tick, preserving face momentum as metal mass is added. Resident CPU/WebGPU/WebGL2 operations apply it while retaining clocks and display objects. Mixed-field insertion is checked against CPU on both GPU APIs. The safe item rehearsal is separate from the three opening campaign chapters and does not qualify a moving-creature distraction challenge.

The first technical stop conditions are:

1. Before freezing the M1 state layout, measure the proposed maximum-grid bare solver with one and three source components on both GPU paths. Separate SwiftShader diagnostics, Colab hardware coverage, and representative PC/phone measurements. Investigate an over-budget bare solver immediately; a missing target leaves feasibility unresolved. See [PERFORMANCE_PREFLIGHT.md](PERFORMANCE_PREFLIGHT.md).
2. Every M1 physics gate must pass before gameplay work begins. The exploratory preflight's short CPU comparison does not satisfy those gates.
3. Both complete GPU solvers must be numerically faithful, and the maximum-size pipeline must be measured before the toy is polished. Include phone GPU, memory and sustained-performance feasibility in M2. Rendering quality cannot fix an over-budget solver, and a bare-kernel pass cannot establish complete-game performance.
4. The field-derived sound must be useful and directionally intelligible before the Listening Room is called ready for review.

There is no reliable delivery estimate yet. M1 must measure CPU verification throughput; M2 must measure GPU throughput and readback latency. Use those results to estimate later work. A full CPU campaign replay and hundreds of seeded trials may dominate verification time.

## 2. Contract questions to resolve without weakening gates

These are proposed resolutions, not accepted changes. Work that does not depend on them can proceed when implementation is requested. Do not declare the affected milestone complete while its contract is unresolved.

| Question | Proposed resolution | Needed before |
| --- | --- | --- |
| Every gate must run in `verify`, but M0 must pass before later features exist. | Implemented scoped command `npm run verify -- --milestone=M0` reports all gates, with future work visibly `not implemented`. Default `npm run verify` still fails until the full release passes. Always name the scope; never report it as a full-release pass. See D02 and VERIFICATION.md. | Clean-checkout scoped evidence before reporting M0 foundations complete |
| One shared field must also show three source colors. | Evolve three linear source-class components with common geometry; their sum is the only physical field. Hue uses attribution, while ears, mechanisms and illumination use the summed field. Measure the extra cost. | Freezing M1 state layout |
| The finale is described as happening during a hunt, but every level needs a no-hunt solution. | Include a normal chase route and a legitimate stealth solution. Never force hunt on entering the finale. | Finale design in M6 |
| A frozen player must never be caught; the monster must never catch a player it has not heard, yet it can approach environmental sounds. | D09 now defines an isolated world-only veto based on actual player-attribution audibility at the ears. Integrate and test it at every contact, with no source identity exposed to AI and no idle-bot exemption. Reproducible frozen trials remain required. | M4 damage/perception integration |
| The monster has no privileged state but must pathfind. | Allow its own pose and a restricted route service toward its acoustic belief, with no player/source identities or shared world object. | M4 module interfaces |
| Offline after first load and play with all storage denied. | Cache the release when the browser permits it; guarantee active-session play with memory-only state when storage fails. Offline reload cannot be promised if the browser refuses persistent storage. | Platform acceptance definition |
| Slowed sound is described as something players can outrun. | Keep comfortable movement speeds provisionally. If literal wavefront outrunning is required, reconcile it with the proposed 30 m/s field before movement is frozen. | M3 movement tuning |
| The user selected current midrange phones with Android Chrome and iPhone Safari; exact representative devices remain unspecified. | Select actual devices with a dated current-midrange rationale. Begin bare-solver measurements in the pre-M1 preflight and measure the complete pipeline in M2. The phone target is already 60 fps with p95 ≤16.7 ms; preserve it alongside the independent desktop 1080p requirement. | Early feasibility investigation before M1 layout decisions, complete pipeline in M2, full release evidence in M7 |

Measurement ambiguities also need written definitions before tuning: pulse speed, the energy invariant and numerical trend criterion, double-slit peak error, parity normalization, trial duration, and the broadband loading profile. Preserve every numerical threshold in the brief.

## 3. Proposed product shape

Use a top-down 2D view with a modest camera follow, readable silhouettes, procedural wet stone and metal detail, and darkness that reveals surfaces only after acoustic energy arrives. Keep the simulation in world metres and the renderer independent of it. Rendering quality may change internal pixel count, glow and decorative detail; never physics, perception, source rate, geometry or input timing.

First-minute prototype: a compact chapter 1 introduces one clap and an obvious exit in roughly 20–40 seconds. Immediately beyond it, chapter 2's safe barred alcove lets a second sound elicit an actual listening response. Quiet movement and an immediately usable stone must already work there, so the full clap/sneak/decoy pitch can be discovered; chapter 3 is the first puzzle that requires deliberate decoy use. This is an ambitious target for fresh-player testing, not something automation can establish or an automatic chapter timeout. It preserves chapter 1's lack of a monster. Defer hum instruction, and do not claim the full first-minute promise from clap/reaction alone.

Controls follow the same seven input groups on PC and phone. Keyboard/mouse and touch adapters both emit the same normalized world-space commands and integer-tick replay stream; neither simulation nor content may branch on the input device. Touch must cover movement, sneak, run, clap, holding a hum while adjusting pitch, aiming/holding/releasing a throw, and pickup/hide/interact without a keyboard or mouse. Design movement and action controls for simultaneous use, with unambiguous control ownership for each active touch. Define deterministic cancellation of held actions, especially throws, on pointer cancellation, lost capture, focus loss, rotation and suspension. Pause/settings navigation must not add an eighth gameplay verb; gamepad remains optional.

Support portrait and landscape from the start. Keep controls, status and menus reachable within safe areas and away from browser chrome, provide comfortably sized and separated touch targets, and preserve useful room visibility around thumbs. Use the current visual viewport and device pixel ratio for presentation without changing the physical domain. Suppress context menus, scrolling and browser gestures only in the active game control surface; keep normal page and settings navigation usable. The full Listening Room and campaign must work by touch, rather than treating a responsive menu as phone support.

The selected phone baseline is current midrange hardware using Android Chrome and iPhone Safari. Select and document representative devices within that class for validation; do not substitute a flagship-only matrix or emulated desktop browsers. Exact model names remain to be chosen; the required target remains 60 fps with p95 frame time ≤16.7 ms on both phone classes.

Every new mechanic receives a safe room, then a room combining it with already learned actions. Checkpoints reset acoustics, mechanisms, inventory and AI coherently; load/reset must take at most two seconds. Author routes with no more than 90 seconds of play between checkpoints and validate that with replay timing and human playtests.

## 4. Architecture and ownership boundaries

```mermaid
flowchart TD
  Input[Input and recorded commands] --> World[Deterministic world coordinator]
  World -->|Sources, material changes, sensor positions| Solver[CPU / WebGPU / WebGL2 solver]
  Solver -->|Total energy and source attribution| Render[Procedural renderer]
  Solver -->|Step-stamped monster ears| Perception[Perception and uncertain beliefs]
  Perception --> Behavior[Behavior and intent]
  Behavior --> Navigation[Restricted route service]
  Navigation -->|Movement intent| World
  Solver -->|Step-stamped player ears| Queue[MessagePort audio queue]
  Queue --> Worklet[AudioWorklet stereo DSP]
  Solver -->|Total-field measurements| Mechanisms[Doors, glass and bells]
  Mechanisms --> World
```

The world coordinator knows entity positions to place ears, inject sources and resolve physical contact. The monster's perception and behavior modules do not receive that world. They receive acoustic samples, their own state and narrowly typed navigation results. Sound-triggered mechanisms consume measurements of the total field; input events never directly open a sound-triggered door or break glass.

Proposed layout:

```text
src/core/          integer clock, seeded RNG, commands, replay and snapshots
src/acoustics/     solver interfaces, coefficients, sources, materials, sensors
  cpu/            readable Float32 oracle
  webgpu/         compute kernels and asynchronous readback
  webgl2/         float texture passes and asynchronous readback
src/world/        entities, movement, collision, inventory, mechanisms
src/monster/      isolated perception, beliefs and behavior
src/navigation/   path requests using static walkability and local blockage
src/render/       procedural materials, field visualization, camera, quality
src/audio/        ear queue, resampling/DSP, worklet, local player foley
src/platform/     capabilities, keyboard/mouse and touch adapters, lifecycle, storage, offline cache
src/ui/           menus, settings, string catalog and accessibility
src/content/      level schemas, chapters, material maps and note text
tests/physics/    analytical and conservation fixtures
tests/perception/ acoustic scenario corpus and honesty checks
tests/gameplay/   solution, reckless, frozen and determinism tests
tests/browser/    real build, touch/desktop inputs, responsive layouts, capabilities, audio, lifecycle and campaign
tools/            level compilation, gate reports, bundle and text audits
public/replays/   versioned input logs if required at runtime
docs/             specification, plan, decisions, progress and local captures
```

Do not expose test-only win commands or source identity to production AI. Browser replay input uses the ordinary command queue. Fixture emitters use the same source and material contracts as game content.

## 5. Initial numerical proposal

Start with a second-order staggered pressure/velocity solver. Derive its update, boundaries and discrete energy before optimizing it. All backends use the same pre-rounded coefficients, source samples, indexing, face materials and update order. Full details and an alternate grid are in DECISIONS.md.

| Quantity | Proposed starting value |
| --- | --- |
| Cell size | 0.078125 m, or 7.8125 cm |
| Sound speed | 30 m/s |
| Simulation rate | 840 steps/s |
| Game tick | 60/s; exactly 14 acoustic substeps/tick |
| CFL fraction | approximately 64.65% of the second-order 2D limit |
| Maximum playable domain | 640 × 512 cells = 50 × 40 m |
| Initial absorbing halo | 32 cells per side; subject to the unchanged reflection gate |
| Total maximum grid | 704 × 576 = 405,504 cells |
| Shortest permitted gameplay wavelength | 0.78125 m = 10 cells |
| Frequency ceiling implied by that wavelength | 38.4 Hz; initial authored useful band approximately 3–36 Hz |
| Initial monster ear spacing | 0.75 m; maximum delay 25 ms = 21 simulation samples |
| Scalar cell updates, before source attribution | 340,623,360/s |
| Three source-class components | approximately 1.022 billion scalar-component updates/s |

These are arithmetic estimates, not benchmark results. Choose and freeze the common authoring parameters only after M1/M2 evidence. Any global change requires rerunning gates and regenerating affected content. Smaller levels may have smaller bounds at the same cell size; no device may receive a coarser copy of a given level.

Use rigid faces for stone and passive, measured impedance/loss for moss and curtains. Represent water as an effective 2D material rather than claiming full fluid dynamics. Metal ringing, bells and pipe behavior must arise from passive modeled structures. Source waveforms need smoothly tapered spectra; finite impulses have spectral tails, which must be measured and documented.

Mechanism sensing and ear sampling occur at acoustic-substep resolution. Read back compact, timestamped batches once per rendered frame. Advance world decisions on fixed ticks with a fixed sensor-delivery delay shared by CPU and GPU. If required samples are late, wait; never discard samples, reorder them, or let rendering timing change behavior. Benchmark that wait cost.

## 6. Implementation tasks by milestone

Checkboxes indicate implementation completion, not planning completion. Each completed task should be a cohesive tested commit once Git exists. Keep commits explicit; do not include credentials, task dumps or generated media. Captures may be saved under `docs/shots/` locally while ignored by Git, with small textual evidence summaries committed.

### M0 — Foundations

- [x] M0.1 Implement the explicit scoped-verification interpretation; define gate IDs, prerequisites, exact thresholds, fixture metadata and evidence statuses. Default full-release verification remains incomplete until every gate passes.
- [x] M0.2 Initialize Git locally; inspect any remote before configuring it. Add ignores for dependencies, builds, test output and generated captures. Created the user-requested private repository at `MichaelAchugwo/standing-wave`.
- [x] M0.3 Pin a tested Node/toolchain combination; create strict TypeScript, Vite, Vitest, ESLint and Playwright setup with a lockfile and reproducible `npm ci`.
- [x] M0.4 Build a real static start/capability screen with same-origin relative assets, nested-path support and a friendly unsupported message. Cover PC plus portrait/landscape phone layouts, safe areas, touch targets, text scaling and activation by touch or keyboard/mouse. No fake gameplay.
- [x] M0.5 Implement WebGPU adapter/device and numerical read/write probes plus WebGL2 float render-target draw/readback. Forced-backend, fallback and neither-supported tests pass locally. The capability matrix explicitly records real iOS Safari/Android Chrome execution as unverified; physical-device evidence remains required in M2/M3 and T2 before release, with no backend assumed from browser identity.
- [x] M0.6 Create integer clock, seeded RNG, normalized input/replay schemas and level/material schema validation. Define all seven groups independently of keyboard/mouse or touch, including deterministic hold/cancel semantics and simultaneous input ordering. Store all player-facing text in an auditable catalog.
- [x] M0.7 Wire build, lint, typecheck, unit and browser smoke checks into the verifier. Add console, network, size and player-text audits from the start. Automated portrait/landscape, touch activation, viewport-change, 200% text and screen-reentry checks pass; full simulation/audio lifecycle checks remain in M3. Desktop emulation is labeled separately from actual phone evidence.
- [x] M0.8 Document run/deploy workflow, initial credits/provenance policy, clean-checkout procedure and PC/phone test matrix. Verified revision `0132c71` with `npm ci` and scoped M0 verification in a separate clean checkout. Default release verification correctly remains incomplete; actual phone and target GPU access are still missing.

Exit: a responsive static build that starts with desktop or touch input and accurately reports capability; no playable game or full phone-support claim. Full future gates remain outstanding under the agreed reporting policy, and emulation is not recorded as real phone evidence.

### Before M1 — Early performance preflight

The standalone fixture exists under `tools/perf-preflight/`. Local diagnostics and the sustained G4 matrix are complete; real-phone measurements and their limits are recorded in [PERFORMANCE_RESULTS.md](PERFORMANCE_RESULTS.md). Target coverage and the layout decision remain open. This investigation introduces no weaker release gate and does not mark M1 physics or M2 GPU implementation complete.

- [x] PF.1 Validate the standalone rigid-boundary 704 × 576 solver's actual compute/draw/readback on both WebGPU and WebGL2, comparing one active component with three components stored in four lanes. Preserve the proposal's 14 substeps per batch and report the storage/traffic cost of padding.
- [x] PF.2 Run local SwiftShader diagnostics and an independently identified Colab hardware run. Save raw reports, source/build identity, failures, submission/completion/GPU timing distinctions, and the omitted-work list. Neither environment is representative phone performance evidence.
- [ ] PF.3 Run the same built page on actual current-midrange Android Chrome and iPhone Safari, and seek the required representative PC hardware. Use trusted origins, verify the actual backend and adapter, and record missing or unavailable paths explicitly. Cloud trial access and owned-device routes are documented in [REAL_DEVICE_TESTING.md](REAL_DEVICE_TESTING.md).
- [ ] PF.4 Review standard-duration results before committing to the M1 layout. If the bare solver is over budget, investigate layout, pass count, memory traffic and synchronization overhead while retaining identical physics, precision, timestep and full phone scope. Keep the 60 fps / p95 ≤16.7 ms target. Any contract change requires a separate explicit decision.

Exit: a documented early feasibility decision with reproducible measurements and unresolved target access stated explicitly. No full-game or T2 pass is possible here. Independent derivation/oracle work can proceed while hardware access is pending, but an unmeasured layout must not be described as target-feasible. M2 still implements and measures materials, absorption, sources, sensors, rendering and the full pipeline.

### M1 — Physics core

- [x] M1.1 Write the mathematical/update-order note and analytical dispersion/CFL checks; freeze fixture measurement definitions before tuning.
- [x] M1.2 Implement the readable Float32 CPU pressure/velocity solver, rigid boundaries, deterministic source injection, non-finite assertions and snapshots.
- [x] M1.3 Derive and test discrete energy with nonzero states for 100,000 steps. Publish synchronized physical-energy diagnostics alongside the invariant and trend analysis.
- [x] M1.4 Pass axis/diagonal wave-speed and double-slit gates with documented wavelengths, slits, arc and peak fitting. Include an exactly-20-cell packet so the lower edge is not silently avoided.
- [x] M1.5 Implement passive materials and absorbing edges; pass measured reflection for stone/moss and returned-energy gates at both required angles.
- [x] M1.6 Build and sweep the rigid pipe lattice; freeze a geometry that passes both center and depth gates using transmitted power over an aperture, not one lucky sensor node.
- [x] M1.7 Implement substep sensors, resonant-cavity fixtures and total-field mechanism measurements. If attribution is accepted, decompose all pressure, velocity, PML and passive-resonator state; compare summed components against a combined-source solver under nontrivial sources and identical geometry edits.
- [x] M1.8 Benchmark CPU fixture throughput and project full verification cost. Optimize layout without changing arithmetic; investigate a compiled Float32 accelerator only if justified, preserving the readable oracle and cross-checks.
- [x] M1.9 Run every CPU physics gate on a clean checkout; save numeric results and locally generated diagnostic plots. Document all material measurements and unresolved research issues.

Exit: every section 9.1 gate passes. No gameplay until this is true.

### M2 — GPU and platform feasibility

- [x] M2.1 Implement WebGPU pressure/velocity, materials, sources and absorbing halo using the same solver contract.
- [ ] M2.2 Pass the unchanged 1,000-step WebGPU parity gate on available PC and real phone WebGPU paths; investigate spatial error, coefficient order and arithmetic differences instead of relaxing tolerance. Record missing hardware/backend evidence explicitly.
- [ ] M2.3 Implement WebGL2 float ping-pong passes and pass its independent parity gate on available PC and real phone fallback paths. Cover material edits, cavities and absorption in supplementary cases.
- [x] M2.4 Add all attribution channels and substep probe history. Implement pooled asynchronous staging/PBO readback and fixed-tick consumption; test late, reordered and missing packets. The full-size lab exercises the bounded tick coordinator; audio and playable-room consumers remain M3 work.
- [ ] M2.5 Build `/bench.html` with full-size fields, attribution, sources, sensor work, material changes and the required desktop 1080p rendering profile. Extend the early preflight's evidence workflow to this complete workload. Add exportable portrait/landscape measurements on the selected current-midrange phone class with declared viewport, pixel ratio, render resolution, device/browser/backend and memory limits. Record actual representative devices and enforce the unchanged phone 60 fps / p95 ≤16.7 ms requirement.
- [ ] M2.6 Add rendering-only quality tiers for PC and phone. Profile buffer/texture layouts, pass count, solid interiors, source injection, allocation pressure and sustained device behavior; retain field dimensions, timestep and precision. A phone must run the same level and physical simulation.
- M2.5/M2.6 update (2026-10-12): `/bench.html`, nested hosting, JSON export, full fixed fields/sources/sensors and rendering tiers are implemented. Timed material changes, accepted performance and representative-device coverage remain open. [Controlled phone experiments](FULL_SOLVER_OPTIMIZATION.md) preserve physics; none qualifies as an accepted default replacement.
- [ ] M2.7 Run local SwiftShader functional tests and benchmarks, identifying software execution explicitly. Collect separate hardware parity and sustained-performance evidence on real iOS Safari and Android Chrome, plus the required Iris Xe/M1 desktop class. Emulators do not establish mobile GPU capability, thermal behavior or playable performance; never convert unavailable hardware into a pass.
- [ ] M2.8 Test GPU/context loss, backend initialization failure and recovery to a valid checkpoint, including mobile background/foreground transitions, screen lock, page suspension and orientation/viewport changes. Re-run clean-checkout verification and freeze numerical defaults only with evidence.

Exit: honest parity evidence for each available backend and measured PC/phone feasibility decisions. A measured failure is a failure; a missing adapter is an explicitly permitted environment skip, not evidence of backend correctness. Do not progress as if desktop or phone target performance were proven when it is not; record unresolved real-device access and failures against the fixed 60 fps / p95 ≤16.7 ms phone requirement.

### M3 — Listening Room toy; first mandatory user checkpoint

- [ ] M3.1 Build movement/collision and the same seven input groups on PC and phone; add walking, sneaking, running and material-dependent footsteps through physical sources. Touch movement and sneak/run controls must work together without a mouse or keyboard, with normalized vectors and a documented conflict policy.
- [ ] M3.2 Build clap, hum pitch control, throw/pickup, hiding and the rattle needle. Touch must allow clap, holding a hum while changing pitch, aimed hold/release throwing and pickup/hide/interact, including concurrent movement. Verify intentional release versus cancellation and prevent stuck controls or accidental throws. The needle reads a nearby mechanism's field-driven response, not matching source pitch against an answer table.
- Partial M3.1–M3.6 update (2026-10-12): `/room.html` now connects all seven command groups, a throwable/recoverable stone, hiding, a field-driven cavity needle, initial persistent dark reveal, moving ears, two audio DSP prototypes and an ordinary exit/solution replay. Both phones pass ten bounded audio/interaction checks after a resume-handshake correction. [Audio/gameplay evidence](AUDIO_GAMEPLAY.md) retains underruns and the failed iPhone overflow attempt. Complete phone input/lifecycle coverage, subjective audio/overlap review, art/camera validation and the full toy acceptance remain unfinished, so these checkboxes stay open. This parallel prototype work does not waive M2's failed full-size performance gate.
- [ ] M3.3 Build dark surface reveal, 1–2 second energy persistence, material appearance and attributable thin fronts. Add palette/reduced-flash/brightness foundations before art tuning. Validate portrait/landscape camera framing, safe areas, readable controls, touch target separation and thumb occlusion without altering level geometry or physics.
- [ ] M3.4 Build gesture-started audio, timestamped transferable buffers, AudioWorklet resampling and two or more field-to-audible prototypes. Validate starting and resuming through real touch gestures on iOS Safari and Android Chrome. Measure onset, decay, stereo direction and overlapping sounds before choosing DSP.
- [ ] M3.5 Add crisp synthesized foley for the player's own actions only; remote sounds remain field-derived. Add queue/underrun diagnostics and coherent pause/resume on visibility change, phone screen lock, interruption and suspension. Cancel or reset held actions deterministically, require a resume gesture when necessary, and prevent background catch-up.
- [ ] M3.6 Make the Listening Room a complete toy on both PC and phone with a normal exit endpoint and a solution replay; implement a hidden, text-audited lab view with a touch-accessible development entry. Run equivalent normalized commands from both input adapters through the ordinary replay path.
- [ ] M3.7 Play in real desktop browsers, iOS Safari and Android Chrome; inspect portrait/landscape screenshots, listen to captures, test multi-touch, rotation, focus and storage failures, and run verification. Finish the room using touch alone. Record representative PC and phone screen/audio captures under ignored `docs/shots/`; report missing real-device evidence separately from emulation.
- [ ] M3.8 Deliver the playable PC/phone static build, launch instructions, captures, gate report and a candid assessment against all six section 5 rules. Report touch completeness, real-device evidence and unresolved phone performance limits explicitly. Mark monster-related judgments as not yet demonstrable.
- [x] M3.9 Continuation authorized by the October 14 instruction; the M3 review bundle and unfinished checks remain required. No human playtest approval is inferred.

Exit: clapping in an empty room is already satisfying, the full toy is playable with PC controls and touch alone, and the review bundle is honest about desktop and phone evidence. Reviewer approval is distinct from automated success.

### M4 — Monster

October 14 development: [the playable listener encounter](ENCOUNTER.md) now integrates collision clearance, per-substep movement/ears, state-change sounds, own-action self-noise handling, fair contact, respawn and the full current-world checkpoint. Both prototype rooms have ordinary deterministic solution replays. A frozen 200-trial CPU diagnostic remains separate from A1–A4 qualification; full perception/self-noise, A5/campaign bot evidence and real-device verification are unfinished. No M4 acceptance box is promoted. See [MONSTER.md](MONSTER.md).

- [ ] M4.1 Resolve the frozen-player/attack and allowed-navigation contracts; enforce module imports, runtime input schemas and object boundaries.
- [ ] M4.2 Build noise-floor adaptation, detection, binaural arrival-delay estimation, head-turn disambiguation and uncertainty-bearing sound memories from total-field ear samples.
- [ ] M4.3 Add rough loudness-based distance estimates without source-strength knowledge. Treat them as uncertain; do not look up emitter positions. Investigate self-noise without deleting it from the field.
- [ ] M4.4 Build sleep/listen/investigate/hunt/search/return behaviors, restricted path requests and acoustic/visual tells. Hunt requires acoustic evidence, and attack requires an authorized hunt state.
- [ ] M4.5 Pass 200-trial direction and echo confusion gates with a frozen matched corpus; pass masking and both pipe-frequency scenarios.

October 14 [lattice hearing investigation](LATTICE_HEARING.md): the byte-identical P3 geometry fails the finite point-source hearing distinction across five fixed positions. No shared source level among 81 calibrated candidates passes all required detections/negative controls. Matched finite line illumination has a promising calibration range but cannot qualify point-source gameplay. A4 is now implemented in the verifier and remains failed; physical shelter design and ordinary gameplay integration remain required.

Later October 14: a matched corridor changes the measured transmission minimum to 16 Hz. The full sweep passes P3's numerical criteria, and four fresh three-component point-source worlds confirm the 16/9.6 Hz hearing distinction at all five positions and both empty controls, with a 1.283 dB worst margin. This remains a diagnostic candidate: default open-layout A4 is still failed, cumulative qualification is pending, and halo-compatible authored geometry, ordinary footsteps and moving listeners need proof. No milestone or chapter box is promoted.

October 14 source foundation: [physical drips and machinery](AMBIENT.md) now share the solver clock, content validation and checkpoint phase. A pipe is present in the Listening Room; the machine source is exercised numerically but not yet a chapter mechanic. This source foundation alone does not qualify A3; it needs physical masking evidence with unchanged hearing thresholds and the existing perception prerequisites.

Subsequent [physical masking measurements](MASKING.md) pass all eight fixed machine phases with identical ordinary footsteps and unchanged hearing: six detection ticks alone, zero beside the machine, zero machine-only detections during the fixed scoring interval. All saved ears/decisions pass independent replay. The fresh [200-case direction fixture](DIRECTION.md) passes A1's individual criteria with a 0.628221-degree median and no missing estimates. A2 fails with 148 missing lined-hall estimates. Direction and audited masking now enter the cumulative verifier; clean cumulative qualification, full M4.5, body/self-noise integration and campaign coverage remain open.
- [ ] M4.6 Prove honesty through dependency/schema tests and counterfactual tests: identical ears, own state and navigation replies must produce identical decisions despite hidden player changes.

October 14 [honesty fixture](HONESTY.md): the complete permitted dependency graph passes, fifteen privileged payloads are rejected without accessor execution, and all eight fixed production-adapter scenarios preserve identical brain states/decisions under changed sound ownership and unselected sensors. Silent selected-ear controls stay asleep; audible controls exercise investigation, hunt and self-sound suppression. A5's standalone criteria pass and enter the verifier. Keep M4.6 open pending clean cumulative qualification; this is not universal fairness or physical-sound evidence.
- [ ] M4.7 Integrate into a test room, run normal input replays, inspect fairness/tells and verify cleanly before content production.

October 15: [monster surface integration](ENCOUNTER.md#surface-dependent-monster-footsteps--october-15) shares the existing player floor gains, preserves the planted-foot surface through complete-world restoration and supplies floors through every geometry rebuild. Focused source and replay checks do not complete M4 or replace the outstanding perception/fairness/campaign gates.

Exit: a blind acoustic opponent with measured limitations and no privileged tracking.

### M5 — Chapters 1–3; second mandatory user checkpoint

October 14 development: [the three opening halls](CAMPAIGN.md) are playable drafts using explicit cell maps and the common game/CPU loader. Normal exits connect them; each has an ordinary no-hunt solution. [Fallen stones](DECOYS.md) adds physical actor separation and a measured decoy/no-throw counterfactual, plus independent CPU/GPU full-encounter comparisons. [Generic bot testing](BOT_TESTING.md) found and repaired Chapter 2's bypass: the final fixed corpus catches 100/100 reckless runs in each of chapters 2–3, with four finite silent-player challenges and a positive-control test. Full perception prerequisites, frozen/checkpoint/ambient coverage, first-time comprehension, final presentation and real-phone completion remain pending. These results do not complete M5 or resolve unfinished M4 gates.

- [ ] M5.1 Author compact chapter 1 and the immediate safe barred introduction to chapter 2, with quiet movement and an optional usable stone already available; test the full first-minute pitch with a new player.
- [ ] M5.2 Give chapter 2 a later reachable shared space so reckless play can actually be caught. Teach listening/investigation without forcing hunt in the solution route.
- [ ] M5.3 Author chapter 3's safe stone lesson and a meaningful decoy encounter; no scripted monster attraction.
- [ ] M5.4 Add concise environmental story, checkpoint routes, ordinary exits and actual recorded solution inputs for all three chapters.
- [x] M5.5 Freeze generic reckless navigation, the 100-seed corpus and trial durations. Require at least 90 catches in each eligible chapter, with chapter 1 explicitly excluded. (Current chapters 2–3: 100/100 each; G2 acceptance still depends on the unfinished M4 prerequisites.)
- [ ] M5.6 Pass solution/no-hunt, frozen, full-state CPU determinism and zero-console-error campaign runs. Run outcome checks on both GPU paths where available, and complete all three chapters with touch alone on the selected phone platforms.
- [ ] M5.7 Inspect representative PC and portrait/landscape phone screenshots and capture the opening and a decoy encounter. Verify respawn and checkpoint timing; document first-time comprehension evidence separately from bots, including usability with touch controls.
- [ ] M5.8 Deliver the PC/phone build, replays, evidence and self-review, with missing real-device checks explicit. Continue under the October 14 authorization while retaining the review bundle and all outstanding checks.

Exit: the complete loop is convincing and fair across three real chapters, with no replay-only privileges.

### M6 — Campaign content

- [ ] M6.1 Chapter 4: safe deep/sharp comparison, then a bend-routing puzzle. Relative audibility follows the field and common thresholds, not action-specific range cutoffs.
- [ ] M6.2 Chapter 5: echoing chapel, head-turn tells and escape through physically confusing reflections.
- [ ] M6.3 Chapter 6: machine masking lesson and route; machine ambience must enter the shared field. The [temporary cloak](CLOAK.md) now works through source gain, ordinary interaction and complete checkpoints in a safe rehearsal. Full-creature comparisons show that a wrapped ordinary footstep still causes investigation at all four tested open-floor distances; reduced amplitude alone is not a qualified stealth route. The playable [Pump Hall prototype](MACHINE_ROOM.md) now combines movement, cover, cloak and the physical machine. Six matched controls show masked later footsteps and identical machine-driven creature behavior, but every walking arm escapes even without masking. Author a route that teaches a useful choice before qualifying chapter 6. This is its proposed introduction chapter; placement may change while preserving one new item per chapter.
- [ ] M6.4 Chapter 7: measurable bell cavity, rattle feedback, persistent ringing, field-sensed door and cumulative glass threshold. The [hand-bell rehearsal](HAND_BELL.md) now implements ordinary placement, lasting simulated ringing and complete-world ownership. Qualify its moving-creature decoy behavior and combine it with the chapter lesson/challenge. This is its proposed introduction chapter; placement may change while preserving one new item per chapter.
- [ ] M6.5 Chapter 8: use the measured lattice geometry; maintain the low-sound/shriek contrast in actual rooms and perception, not just the laboratory fixture.
- [ ] M6.6 Chapter 9: compose earlier ideas around the great bell; preserve an ordinary no-hunt solution alongside the intended chase experience, subject to the contract decision.
- [ ] M6.7 For each chapter: safe lesson, combined challenge, checkpoint review, original/provenanced content, solution input log, 100 reckless seeds, frozen runs, deterministic replay and console checks.
- [ ] M6.8 Extend browser campaign runs to chapters 1–9 on PC and phone. Validate every chapter's interactions with touch alone, in portrait and landscape. Make the Listening Room unlockable through normal progression and include it in content validation.
- [ ] M6.9 Review pacing across a first-time 60–90 minute campaign. Adjust spaces and encounter complexity without adding unexplained waiting or changing fixed physics.

Exit: all nine chapters are playable end to end and all campaign gates apply to the full content set.

### M7 — Polish and release

- [ ] M7.1 Finish menus, remapping/settings, versioned save/continue and tested storage-denied play on PC and phone. All menus and controls must remain touch-operable in portrait/landscape and within safe areas. Never let failed persistence prevent starting.

October 14 save foundation: [versioned campaign progress](SAVES.md) records reached/completed halls and offers Continue at a coherent entrance checkpoint. Denied storage, quota errors, damaged data and newer-version preservation have dedicated tests. [Comfort settings](SETTINGS.md) and [keyboard remapping](KEY_CONTROLS.md) now persist separately, with conflict/reset and storage-failure handling. Intermediate checkpoints, complete menu/accessibility review and real-phone persistence remain outstanding; M7.1 is not complete.
- [ ] M7.2 Finish colorblind palettes, reduced flashing, brightness, focus behavior and captions for key sounds. Review touch target sizes, contrast, text scaling and gesture conflicts on real phones. Captions must not disclose unheard or unobserved threats.
- [ ] M7.3 Add versioned complete-release precaching, offline readiness and safe cache updates. Test reload offline, nested paths, cache failure and lifecycle restoration on PC and phone; document restrictions in embedded hosts and mobile storage eviction.

October 14 offline implementation: the full static build now precaches verified assets and the room's build record, reports readiness, preserves running tabs across updates and repairs evicted cache entries on reconnection. Six focused software-browser cases cover root/nested offline play, denied storage, corrupted updates, multiple tabs and cache-scope isolation. [OFFLINE](OFFLINE.md) records implementation, evidence and host restrictions. Real Android/iPhone and embedded-host checks remain open; local emulation does not complete M7.3.
- [ ] M7.4 Run cold-load measurements using a declared broadband profile; enforce first interaction ≤5 seconds and verify the ≤10-second start experience. Audit the entire release against 15 MB.
- [ ] M7.5 Run the full performance matrix, minimum rendering tier and real supported desktop browsers. Real iOS Safari and Android Chrome evidence is required for the complete PC/phone release, covering GPU correctness, sustained performance against the agreed phone baseline, audio, lifecycle and touch-only campaign play. Publish unavailable checks separately; desktop emulation cannot satisfy this requirement.
- [ ] M7.6 Run all gates from a clean checkout. Resolve all failures; do not release with a full-green claim based on partial or skipped evidence.
- [ ] M7.7 Complete README, CREDITS and the project documents, including user amendments in REQUIREMENTS. Document PC and phone controls, supported tested devices/browsers and limits. Package `dist/` and an itch.io-compatible ZIP; verify static serving without runtime third-party requests.
- [ ] M7.8 Deliver release artifacts and a report. Public hosting/account actions require a concrete chosen destination; a deployable build does not imply it was published.

Exit: the full definition of done with all required evidence. Missing required correctness or target-performance evidence leaves M7 incomplete and M8 locked. A provisional artifact may still be delivered with those limits stated explicitly.

### M8 — Optional microphone and editor; only after M7 is green

- [ ] M8.1 Add optional, explicitly permissioned, local-only microphone input; synthesize its effects into the field. Refusal must preserve the complete PC/phone game.
- [ ] M8.2 Add a bounded level editor and validated/versioned URL encoding. Treat imported levels as data, constrain dimensions and decompression size, and require no server. Keep the editor operable with desktop and touch controls.
- [ ] M8.3 Extend capability, accessibility, privacy, determinism and release tests for enabled stretch features. Phone support is already required before this milestone.

## 7. Gate ledger and evidence

The cumulative activation below is implemented through explicit scoped verification (D02). Default `npm run verify` is the release check and fails while required gates are unimplemented, failed or unsupported by evidence. `npm run verify -- --milestone=M0` may pass only its named scope while still reporting the full incomplete contract. No scoped result may be described as a full-release pass.

| Gate | First applicable | Preserved assertion and evidence |
| --- | --- | --- |
| P1 Speed | M1 | Pulse peak wavelength ≥20 cells; axis and diagonal within 1% of configured speed. Record transport metric and fit uncertainty. |
| P2 Double slit | M1 | First two noncentral orders, m=1 and m=2 on both sides; error in predicted `sin(theta)` ≤3%; measurement arc ≥10 slit spacings. |
| P3 Pipe forest | M1 | Square rigid-pipe lattice ≥6 rows; dip center within ±20% of `c/(2a)` and ≥10 dB below transmission at 0.6× that reference frequency. Record baseline normalization. |
| P4 Edges | M1 | Reflected energy <1% of incident energy at normal and 45° incidence. Separate incident/reflected windows or use flux/reference-domain measurements. |
| P5 Stability | M1 | Nonzero rigid closed box, no absorption, 100,000 steps; energy drift <1%, no upward trend and no non-finite state. Freeze invariant/trend procedure before tuning. |
| P6 Materials | M1 | Normal pressure-amplitude reflection: stone ≥0.9 and moss ≤0.3. Publish measured values. |
| R1/R2 GPU parity | M2 | Independently for WebGPU and WebGL2: 1,000 steps, maximum error ≤0.1% of a fixed nonzero CPU reference peak. Exercise available real desktop and phone paths. Missing adapter gets an explicit reason, never a pass. |
| R3 Performance | M2 onward | Preserve the desktop 1080p gate with representative full simulation and p95 total frame time ≤16.7 ms; report simulation/render timing and timing-method limits. Record real-phone measurements on the user-selected current-midrange class separately at the same 60 fps / p95 ≤16.7 ms target. The pre-M1 bare-solver preflight cannot pass R3 or T2; SwiftShader/emulation cannot count as phone hardware evidence. |
| A1 Direction | M4 | Open room, source ≥10 dB over measured noise floor, 200 trials, median angular error ≤10°. |
| A2 Echoes | M4 | Matched echo hall median direction error ≥2× open-room median. Publish both medians; do not worsen the open-room method artificially. |
| A3 Masking | M4 | Same footstep detected alone and undetected with the loud physical machine. |
| A4 Lattice hearing | M4 | Same source strength behind lattice: dip frequency undetected; 0.6× that frequency detected. |
| A5 Honesty | M4 | Import, schema and counterfactual tests prove no player position or privileged source/world state reaches perception/behavior. |
| G1 Solution | M3 sandbox; M5/M6 chapters | Every shipped level completes through recorded ordinary inputs without entering hunt. |
| G2 Reckless | M5/M6 | Chapters 2–9, 100 seeded runs per chapter, at least 90 catches per chapter. Frozen corpus and generic navigation policy. |
| G3 Frozen | M5/M6 | Zero catches in the agreed frozen corpus, including starts/checkpoints and full relevant ambient cycles. Never special-case bot identity. |
| G4 Determinism | M3 onward | Same CPU seed and inputs produce the same full relevant final state hash across fresh processes. |
| U1 Language | M0 onward | Built UI and level text have none of the listed banned words. Include captions, accessibility and lab labels; exempt only the exact title field. |
| U2 Size/network | M0 onward | Release ≤15 MB and no runtime cross-origin asset/service requests; every runtime dependency bundled. |
| U3 Console | M0 smoke; M5/M6 campaign | Zero console errors in full browser runs, initially chapters 1–3 and then all chapters. |

Additional acceptance checks cover storage denial, offline cache failures, gesture-started audio, visibility pause, no uncontrolled catch-up, device loss, first interaction, start time, respawn, checkpoint spacing and the user's two review stops. The user amendment adds complete touch access to all seven input groups and every level, portrait/landscape and safe-area usability, input cancellation, mobile lifecycle recovery, and real iOS Safari/Android Chrome release evidence. These supplement rather than replace section 9. Responsive emulation can detect layout and input regressions but does not prove real mobile GPU, audio or sustained-performance behavior.

Each result includes commit/build ID, fixture and seed corpus hash, machine/browser/backend, measured value, threshold, duration, and artifact locations. Report `passed`, `failed`, `not implemented`, and `environment unavailable` separately. Missing tests are never passes. Invalid timing data is not a performance pass. Do not hide failing seeds through retries.

### Replay and bot protocol

Record seed, content/solver version hashes, integer tick, input changes and quantized world-space aim. Hash field buffers and solver auxiliary state as well as materials, entities, AI memories, inventory, timers, mechanisms, RNG and replay position. GPU outcomes are checked with tolerance and gameplay assertions; do not promise bit-identical GPU hashes.

Keyboard/mouse and touch input share this protocol. Convert screen coordinates through the same camera transform before recording world aim, and resolve multi-touch event order at the adapter boundary. Equivalent normalized commands must produce the same CPU result regardless of their originating device. Record intentional releases and cancellations distinctly when their consequences differ; pointer loss must not accidentally become a throw. Touch-only browser playthroughs also validate the adapter and control layout, which replay injection alone cannot prove.

The reckless policy must actually progress through walkable routes while continuously running and clapping every second. It must not spend trials trapped against its spawn wall. Freeze policy and timeouts before encounter tuning. The test runner can know navigation data; the monster cannot learn the bot's route from it.

Frozen tests issue no movement or source actions, use normal gameplay state, and run for declared meaningful durations. Do not add a damage exemption for idle input. Report the exact scope rather than using finite tests to assert a universal property.

### Benchmark protocol

Before M1 layout decisions, use the isolated bare-solver protocol in [PERFORMANCE_PREFLIGHT.md](PERFORMANCE_PREFLIGHT.md) to expose throughput and storage risks early. Its uncapped, fenced batches and omitted game features make its results exploratory. The following protocol still applies to the complete pipeline and release acceptance.

Start with 10 seconds of warm-up followed by 60 seconds of measured steady play, with three recorded runs per backend/tier. Fix scene, source schedule, canvas size, domain, sensor count and browser visibility. Record p50/p95/p99 frame time, missed tick deadlines, readback latency, audio underruns, CPU submission and GPU timings when available. Threshold remains p95 ≤16.7 ms, not average FPS. A run also fails if smooth rendering is obtained by slowing simulation, dropping steps, accumulating backlog or increasing sensor latency. Verify 60 world ticks and 840 acoustic steps per real second over the measurement window, accounting for fixed pipeline latency and window boundaries rather than excusing sustained lost time.

Optional GPU timing facilities may be absent. Report that explicitly and use clearly labeled end-to-end/fenced measurements for phase estimates; never present CPU submission duration as GPU execution duration. The benchmark page should export a report the user can run on target hardware.

For phone runs, record the actual device, OS/browser version, backend, orientation, viewport, device pixel ratio, render resolution, memory limits and sustained behavior. Keep physical grid, source schedule, substeps and sensor latency identical to the corresponding desktop scene. Measure after warm-up and during sustained play so startup speed cannot hide thermal slowdown. Use representative current-midrange phones as selected by the user and publish actual results against 60 fps / p95 ≤16.7 ms. Do not invent tested device models or lower the target. Release validation requires actual iOS Safari and Android Chrome hardware.

## 8. Campaign outline and playtest questions

| Chapter | Safe discovery | Later challenge | Question to validate |
| --- | --- | --- | --- |
| 1: Arrival | Clap reveals a tiny vestibule and exit. | Reach the exit; no monster. | Can a stranger leave within the opening 20–40 second target? |
| 2: Bars | Claps, quiet footsteps and an optional early stone demonstrate the restrained creature's listening. | Shared-space quiet route. | Does the reaction teach cause and danger without forcing hunt? |
| 3: Fallen stones | A thrown stone lights its landing place. | Lure the creature away from a route. | Does the player understand the destination sound? |
| 4: Bent corridor | Deep hum remains useful beyond a bend. | Choose information versus exposure. | Is the difference legible without technical vocabulary? |
| 5: Chapel | Repeated echoes cause uncertainty. | Escape while it investigates a mistaken direction. | Can the player read the creature's uncertainty? |
| 6: Works | A machine masks quiet movement. | Cross noisy and quiet areas. | Can the player hear when cover is effective? |
| 7: Bell chamber | Hum builds a visible rattle and lasting ring. | Operate a door/glass/distraction through measured response. | Can the needle guide discovery without a number or note chart? |
| 8: Pipe forest | Compare the muted thud and piercing shriek. | Move through measured acoustic shelter. | Is the same behavior present outside the lab fixture? |
| 9: Great bell | Familiar motifs recall earlier lessons. | Bring the great bell into sustained response. | Are the chase and legitimate stealth routes both satisfying? |

Use chapters 2–9 for most of the 60–90 minute length; the brief's first-minute promise takes priority over giving chapter 1 an arbitrary long duration. At most one new item per chapter. Notes should reward observation, not carry required tutorial instructions.

## 9. Session and handoff procedure

At session start or after a context reset, read SPEC, REQUIREMENTS, PLAN, DECISIONS and PROGRESS. Inspect Git status before edits. Apply the recorded user amendments when they supersede the preserved original brief. Resume the next unchecked task whose prerequisites are met; apply the October 14 continuation authorization without bypassing unresolved technical contracts or fabricating human review.

For each task: implement a vertical slice, run relevant checks, record limitations, stage explicit paths and commit. Before a milestone report, run the full applicable verifier from a clean checkout with `npm ci`, record the exact revision and results, then commit the evidence update. Run any required follow-up validation if the report edit changes executable inputs.

At each milestone report state what the player can do, the measured gate results and environment gaps, local capture paths, known issues and next work. Inspect captures rather than merely producing them. Automated replays prove repeatability; only fresh-player testing can support the claims about comprehension and campaign length.

Preserve source provenance in CREDITS. Keep generated media and large test output out of Git under the user's standing agreement. The requested captures remain local under `docs/shots/`, or in explicitly authorized artifact storage. The private GitHub remote is [MichaelAchugwo/standing-wave](https://github.com/MichaelAchugwo/standing-wave). No game hosting destination is configured.

## Current M3 work — 2026-10-14

Total-field reveal cancellation is corrected on both GPU APIs and tested by actual render-target readback. Startup/resume now respects suspension while asynchronous graphics/audio work is pending. Compact portrait/landscape controls and 44 px targets pass local viewport checks. The actual CPU Listening Room replay completes in 91 ticks and matches full-state hashes across fresh processes; G1/G4 now enter the cumulative ledger for this sandbox only. A silent local gameplay capture reaches the normal exit. Full M3 checkboxes remain open for audio quality, complete adapter replay equivalence, recovery and real-phone lifecycle/layout evidence. The expanded phone pickup/pitch/orientation/capture harness subsequently passed all thirteen checks on both reconnected phones on October 15, after a short-landscape CSS fix and iPhone thumb-targeting correction. These Listening Room results do not qualify the campaign or the remaining phone lifecycle/performance work.

Clean cumulative M3 verification at `8d5783d` passes all 18 implemented gates (117 unit / 13 browser tests), including sandbox G1/G4, but returns exit 1 for missing R3/T1. The [development review](LISTENING_ROOM_REVIEW.md) covers all six design rules and links the playable room/captures; it is not human acceptance or M3 completion.

Restart/checkpoint follow-up (October 14): the room now has a visible in-page restart with coherent entry-state recovery, actual WebGL context-loss coverage and exact nonzero CPU checkpoint continuation. Campaign checkpoint placement/persistence, WebGPU device-loss execution, phone recovery and complete adapter replay equivalence remain open. A delayed audio resume must not overwrite a newer room. Local default audio stalled even on unchanged source; explicit fake-output browser evidence is labeled and cannot substitute for physical audio acceptance.
