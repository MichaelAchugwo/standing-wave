# Standing Wave implementation plan

Planning date: 2026-10-11. Status: **repository initialized; no implementation milestone is complete**.

This plan was prepared in response to the user's planning request. A subsequent request authorized local repository initialization and a private GitHub repository; application implementation has not started. [SPEC.md](SPEC.md) is an exact copy of the supplied attachment, including its introductory instructions. Proposed interpretations below do not amend it. [DECISIONS.md](DECISIONS.md) contains reasoning, calculations, sources, and unresolved questions. [PROGRESS.md](PROGRESS.md) records what has actually been done.

## 1. Approach and critical path

Build a small, delightful acoustic toy on a proven simulation, then a fair opponent, then the campaign. Do not create nine chapters before finding out whether the required solver, fallback, audio, and acceptance suite are viable.

Critical path:

**Contract definitions → M0 tooling → M1 CPU physics → M2 both GPU backends and performance → M3 Listening Room → user review → M4 monster → M5 chapters 1–3 → user review → M6 chapters 4–9 → M7 release → optional M8.**

The first three technical stop conditions are:

1. Every M1 physics gate must pass before gameplay work begins.
2. Both GPU solvers must be numerically faithful, and the complete maximum-size pipeline must be measured before the toy is polished. Rendering quality cannot fix an over-budget solver.
3. The field-derived sound must be useful and directionally intelligible before the Listening Room is called ready for review.

There is no reliable delivery estimate yet. M1 must measure CPU verification throughput; M2 must measure GPU throughput and readback latency. Use those results to estimate later work. A full CPU campaign replay and hundreds of seeded trials may dominate verification time.

## 2. Contract questions to resolve without weakening gates

These are proposed resolutions, not accepted changes. Work that does not depend on them can proceed when implementation is requested. Do not declare the affected milestone complete while its contract is unresolved.

| Question | Proposed resolution | Needed before |
| --- | --- | --- |
| Every gate must run in `verify`, but M0 must pass before later features exist. | Approve a cumulative milestone gate manifest. Future gates remain visibly `not implemented`; full-release verification remains incomplete until all exist and pass. Never use test skips or fake assertions to hide missing work. | Claiming M0 complete |
| One shared field must also show three source colors. | Evolve three linear source-class components with common geometry; their sum is the only physical field. Hue uses attribution, while ears, mechanisms and illumination use the summed field. Measure the extra cost. | Freezing M1 state layout |
| The finale is described as happening during a hunt, but every level needs a no-hunt solution. | Include a normal chase route and a legitimate stealth solution. Never force hunt on entering the finale. | Finale design in M6 |
| A frozen player must never be caught; the monster must never catch a player it has not heard, yet it can approach environmental sounds. | Define reproducible frozen trials at starts/checkpoints, but also resolve the universal unheard-player fairness rule. A finite corpus cannot settle incidental contact during a world-sound hunt. No source identity or idle-bot exemption may silently solve this. | M4 damage/perception contract |
| The monster has no privileged state but must pathfind. | Allow its own pose and a restricted route service toward its acoustic belief, with no player/source identities or shared world object. | M4 module interfaces |
| Offline after first load and play with all storage denied. | Cache the release when the browser permits it; guarantee active-session play with memory-only state when storage fails. Offline reload cannot be promised if the browser refuses persistent storage. | Platform acceptance definition |
| Slowed sound is described as something players can outrun. | Keep comfortable movement speeds provisionally. If literal wavefront outrunning is required, reconcile it with the proposed 30 m/s field before movement is frozen. | M3 movement tuning |

Measurement ambiguities also need written definitions before tuning: pulse speed, the energy invariant and numerical trend criterion, double-slit peak error, parity normalization, trial duration, and the broadband loading profile. Preserve every numerical threshold in the brief.

## 3. Proposed product shape

Use a top-down 2D view with a modest camera follow, readable silhouettes, procedural wet stone and metal detail, and darkness that reveals surfaces only after acoustic energy arrives. Keep the simulation in world metres and the renderer independent of it. Rendering quality may change internal pixel count, glow and decorative detail; never physics, perception, source rate, geometry or input timing.

First-minute prototype: a compact chapter 1 introduces one clap and an obvious exit in roughly 20–40 seconds. Immediately beyond it, chapter 2's safe barred alcove lets a second sound elicit an actual listening response. Quiet movement and an immediately usable stone must already work there, so the full clap/sneak/decoy pitch can be discovered; chapter 3 is the first puzzle that requires deliberate decoy use. This is an ambitious target for fresh-player testing, not something automation can establish or an automatic chapter timeout. It preserves chapter 1's lack of a monster. Defer hum instruction, and do not claim the full first-minute promise from clap/reaction alone.

Controls follow the seven input groups in the brief. Mouse position becomes a normalized world-space aim command. Suppress the browser context menu and wheel scrolling only while the game has focus. Pause/settings navigation must not add an eighth gameplay verb. Build an action layer now so later gamepad/touch support does not reach into simulation code.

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
src/platform/     capabilities, lifecycle, storage, offline cache
src/ui/           menus, settings, string catalog and accessibility
src/content/      level schemas, chapters, material maps and note text
tests/physics/    analytical and conservation fixtures
tests/perception/ acoustic scenario corpus and honesty checks
tests/gameplay/   solution, reckless, frozen and determinism tests
tests/browser/    real build, capabilities, audio, lifecycle and campaign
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

- [ ] M0.1 Resolve the milestone-verification interpretation; define gate IDs, prerequisites, exact thresholds, fixture metadata and evidence statuses. Preserve the full release contract.
- [x] M0.2 Initialize Git locally; inspect any remote before configuring it. Add ignores for dependencies, builds, test output and generated captures. Created the user-requested private repository at `MichaelAchugwo/standing-wave`.
- [ ] M0.3 Pin a tested Node/toolchain combination; create strict TypeScript, Vite, Vitest, ESLint and Playwright setup with a lockfile and reproducible `npm ci`.
- [ ] M0.4 Build a real static start/capability screen with same-origin relative assets, nested-path support and a friendly unsupported message. No fake gameplay.
- [ ] M0.5 Probe WebGPU adapter/device and numerical read/write; probe WebGL2, float render targets and actual draw/readback. Add forced-backend and neither-supported tests.
- [ ] M0.6 Create integer clock, seeded RNG, normalized input/replay schemas and level/material schema validation. Store all player-facing text in an auditable catalog.
- [ ] M0.7 Wire build, lint, typecheck, unit and browser smoke checks into the verifier. Add console, network, size and player-text audits from the start.
- [ ] M0.8 Document run/deploy workflow, initial credits/provenance policy and clean-checkout procedure. Verify in a separate clean checkout; record actual output.

Exit: a static build that starts and accurately reports capability; no playable game claim. Full future gates remain outstanding under the agreed reporting policy.

### M1 — Physics core

- [ ] M1.1 Write the mathematical/update-order note and analytical dispersion/CFL checks; freeze fixture measurement definitions before tuning.
- [ ] M1.2 Implement the readable Float32 CPU pressure/velocity solver, rigid boundaries, deterministic source injection, non-finite assertions and snapshots.
- [ ] M1.3 Derive and test discrete energy with nonzero states for 100,000 steps. Publish synchronized physical-energy diagnostics alongside the invariant and trend analysis.
- [ ] M1.4 Pass axis/diagonal wave-speed and double-slit gates with documented wavelengths, slits, arc and peak fitting. Include an exactly-20-cell packet so the lower edge is not silently avoided.
- [ ] M1.5 Implement passive materials and absorbing edges; pass measured reflection for stone/moss and returned-energy gates at both required angles.
- [ ] M1.6 Build and sweep the rigid pipe lattice; freeze a geometry that passes both center and depth gates using transmitted power over an aperture, not one lucky sensor node.
- [ ] M1.7 Implement substep sensors, resonant-cavity fixtures and total-field mechanism measurements. If attribution is accepted, decompose all pressure, velocity, PML and passive-resonator state; compare summed components against a combined-source solver under nontrivial sources and identical geometry edits.
- [ ] M1.8 Benchmark CPU fixture throughput and project full verification cost. Optimize layout without changing arithmetic; investigate a compiled Float32 accelerator only if justified, preserving the readable oracle and cross-checks.
- [ ] M1.9 Run every CPU physics gate on a clean checkout; save numeric results and locally generated diagnostic plots. Document all material measurements and unresolved research issues.

Exit: every section 9.1 gate passes. No gameplay until this is true.

### M2 — GPU and platform feasibility

- [ ] M2.1 Implement WebGPU pressure/velocity, materials, sources and absorbing halo using the same solver contract.
- [ ] M2.2 Pass the unchanged 1,000-step WebGPU parity gate; investigate spatial error, coefficient order and arithmetic differences instead of relaxing tolerance.
- [ ] M2.3 Implement WebGL2 float ping-pong passes and pass its independent parity gate. Cover material edits, cavities and absorption in supplementary cases.
- [ ] M2.4 Add all attribution channels and substep probe history. Implement pooled asynchronous staging/PBO readback and fixed-tick consumption; test late, reordered and missing packets.
- [ ] M2.5 Build `/bench.html` with full-size fields, attribution, sources, sensor work, material changes and 1080p rendering. Expose exportable measurements for each backend.
- [ ] M2.6 Add rendering-only quality tiers. Profile buffer/texture layouts, pass count, solid interiors and source injection; retain field dimensions, timestep and precision.
- [ ] M2.7 Run local browser benchmarks and identify software rendering explicitly. Record separate target-hardware evidence still needed for Iris Xe/M1; never convert unavailable hardware into a pass.
- [ ] M2.8 Test GPU/context loss, backend initialization failure and recovery to a valid checkpoint. Re-run clean-checkout verification and freeze numerical defaults only with evidence.

Exit: honest parity evidence for each available backend and a measured performance decision. A measured failure is a failure; a missing adapter is an explicitly permitted environment skip, not evidence of backend correctness. Do not progress as if target performance were proven when it is not.

### M3 — Listening Room toy; first mandatory user checkpoint

- [ ] M3.1 Build movement/collision and the seven input groups; add walking, sneaking, running and material-dependent footsteps through physical sources.
- [ ] M3.2 Build clap, hum pitch control, throw/pickup, hiding and the rattle needle. The needle reads a nearby mechanism's field-driven response, not matching source pitch against an answer table.
- [ ] M3.3 Build dark surface reveal, 1–2 second energy persistence, material appearance and attributable thin fronts. Add palette/reduced-flash/brightness foundations before art tuning.
- [ ] M3.4 Build gesture-started audio, timestamped transferable buffers, AudioWorklet resampling and two or more field-to-audible prototypes. Measure onset, decay, stereo direction and overlapping sounds before choosing DSP.
- [ ] M3.5 Add crisp synthesized foley for the player's own actions only; remote sounds remain field-derived. Add queue/underrun diagnostics and coherent pause/resume on visibility change.
- [ ] M3.6 Make the Listening Room a complete toy with a normal exit endpoint and a solution replay; implement a hidden, text-audited lab view.
- [ ] M3.7 Play in real browsers, inspect screenshots, listen to captures, test focus and storage failures, and run verification. Record a short representative screen/audio capture under ignored `docs/shots/`.
- [ ] M3.8 Deliver the playable static build, launch instructions, capture, gate report and a candid assessment against all six section 5 rules. Mark monster-related judgments as not yet demonstrable.
- [ ] M3.9 **STOP. Wait for the user's go-ahead or notes. Do not begin M4.**

Exit: clapping in an empty room is already satisfying, the full toy is playable, and the review bundle is honest. Reviewer approval is distinct from automated success.

### M4 — Monster

- [ ] M4.1 Resolve the frozen-player/attack and allowed-navigation contracts; enforce module imports, runtime input schemas and object boundaries.
- [ ] M4.2 Build noise-floor adaptation, detection, binaural arrival-delay estimation, head-turn disambiguation and uncertainty-bearing sound memories from total-field ear samples.
- [ ] M4.3 Add rough loudness-based distance estimates without source-strength knowledge. Treat them as uncertain; do not look up emitter positions. Investigate self-noise without deleting it from the field.
- [ ] M4.4 Build sleep/listen/investigate/hunt/search/return behaviors, restricted path requests and acoustic/visual tells. Hunt requires acoustic evidence, and attack requires an authorized hunt state.
- [ ] M4.5 Pass 200-trial direction and echo confusion gates with a frozen matched corpus; pass masking and both pipe-frequency scenarios.
- [ ] M4.6 Prove honesty through dependency/schema tests and counterfactual tests: identical ears, own state and navigation replies must produce identical decisions despite hidden player changes.
- [ ] M4.7 Integrate into a test room, run normal input replays, inspect fairness/tells and verify cleanly before content production.

Exit: a blind acoustic opponent with measured limitations and no privileged tracking.

### M5 — Chapters 1–3; second mandatory user checkpoint

- [ ] M5.1 Author compact chapter 1 and the immediate safe barred introduction to chapter 2, with quiet movement and an optional usable stone already available; test the full first-minute pitch with a new player.
- [ ] M5.2 Give chapter 2 a later reachable shared space so reckless play can actually be caught. Teach listening/investigation without forcing hunt in the solution route.
- [ ] M5.3 Author chapter 3's safe stone lesson and a meaningful decoy encounter; no scripted monster attraction.
- [ ] M5.4 Add concise environmental story, checkpoint routes, ordinary exits and actual recorded solution inputs for all three chapters.
- [ ] M5.5 Freeze generic reckless navigation, the 100-seed corpus and trial durations. Require at least 90 catches in each eligible chapter, with chapter 1 explicitly excluded.
- [ ] M5.6 Pass solution/no-hunt, frozen, full-state CPU determinism and zero-console-error campaign runs. Run outcome checks on both GPU paths where available.
- [ ] M5.7 Inspect representative screenshots and capture the opening and a decoy encounter. Verify respawn and checkpoint timing; document first-time comprehension evidence separately from bots.
- [ ] M5.8 Deliver the build, replays, evidence and self-review. **STOP for the user's review before M6.**

Exit: the complete loop is convincing and fair across three real chapters, with no replay-only privileges.

### M6 — Campaign content

- [ ] M6.1 Chapter 4: safe deep/sharp comparison, then a bend-routing puzzle. Relative audibility follows the field and common thresholds, not action-specific range cutoffs.
- [ ] M6.2 Chapter 5: echoing chapel, head-turn tells and escape through physically confusing reflections.
- [ ] M6.3 Chapter 6: machine masking lesson and route; machine ambience must enter the shared field. Implement the required temporary muffling cloak through source/material behavior. This is its proposed introduction chapter; placement may change while preserving one new item per chapter.
- [ ] M6.4 Chapter 7: measurable bell cavity, rattle feedback, persistent ringing, field-sensed door and cumulative glass threshold. Implement the required placeable hand bell with lasting simulated ringing. This is its proposed introduction chapter; placement may change while preserving one new item per chapter.
- [ ] M6.5 Chapter 8: use the measured lattice geometry; maintain the low-sound/shriek contrast in actual rooms and perception, not just the laboratory fixture.
- [ ] M6.6 Chapter 9: compose earlier ideas around the great bell; preserve an ordinary no-hunt solution alongside the intended chase experience, subject to the contract decision.
- [ ] M6.7 For each chapter: safe lesson, combined challenge, checkpoint review, original/provenanced content, solution input log, 100 reckless seeds, frozen runs, deterministic replay and console checks.
- [ ] M6.8 Extend browser campaign runs to chapters 1–9. Make the Listening Room unlockable through normal progression and include it in content validation.
- [ ] M6.9 Review pacing across a first-time 60–90 minute campaign. Adjust spaces and encounter complexity without adding unexplained waiting or changing fixed physics.

Exit: all nine chapters are playable end to end and all campaign gates apply to the full content set.

### M7 — Polish and release

- [ ] M7.1 Finish menus, remapping/settings, versioned save/continue and tested storage-denied play. Never let failed persistence prevent starting.
- [ ] M7.2 Finish colorblind palettes, reduced flashing, brightness, focus behavior and captions for key sounds. Captions must not disclose unheard or unobserved threats.
- [ ] M7.3 Add versioned complete-release precaching, offline readiness and safe cache updates. Test reload offline, nested paths and cache failure; document restrictions in embedded hosts.
- [ ] M7.4 Run cold-load measurements using a declared broadband profile; enforce first interaction ≤5 seconds and verify the ≤10-second start experience. Audit the entire release against 15 MB.
- [ ] M7.5 Run the full performance matrix, minimum rendering tier, real supported browsers and target hardware where available. Publish unavailable checks separately.
- [ ] M7.6 Run all gates from a clean checkout. Resolve all failures; do not release with a full-green claim based on partial or skipped evidence.
- [ ] M7.7 Complete README, CREDITS and the four project documents. Package `dist/` and an itch.io-compatible ZIP; verify static serving without runtime third-party requests.
- [ ] M7.8 Deliver release artifacts and a report. Public hosting/account actions require a concrete chosen destination; a deployable build does not imply it was published.

Exit: the full definition of done with all required evidence. Missing required correctness or target-performance evidence leaves M7 incomplete and M8 locked. A provisional artifact may still be delivered with those limits stated explicitly.

### M8 — Optional; only after M7 is green

- [ ] M8.1 Add touch controls and test real phones; keep each level's simulation identical across devices.
- [ ] M8.2 Add optional, explicitly permissioned, local-only microphone input; synthesize its effects into the field. Refusal must preserve the complete game.
- [ ] M8.3 Add a bounded level editor and validated/versioned URL encoding. Treat imported levels as data, constrain dimensions and decompression size, and require no server.
- [ ] M8.4 Extend capability, accessibility, privacy, determinism and release tests for enabled stretch features.

## 7. Gate ledger and evidence

The proposed cumulative activation below requires resolution of the M0 conflict. It is not permission to skip existing gates. `npm run verify` must always report the full contract status, even when a milestone run passes its implemented subset. A separate release check must fail while required gates are unimplemented, failed or unsupported by evidence.

| Gate | First applicable | Preserved assertion and evidence |
| --- | --- | --- |
| P1 Speed | M1 | Pulse peak wavelength ≥20 cells; axis and diagonal within 1% of configured speed. Record transport metric and fit uncertainty. |
| P2 Double slit | M1 | First two noncentral orders, m=1 and m=2 on both sides; error in predicted `sin(theta)` ≤3%; measurement arc ≥10 slit spacings. |
| P3 Pipe forest | M1 | Square rigid-pipe lattice ≥6 rows; dip center within ±20% of `c/(2a)` and ≥10 dB below transmission at 0.6× that reference frequency. Record baseline normalization. |
| P4 Edges | M1 | Reflected energy <1% of incident energy at normal and 45° incidence. Separate incident/reflected windows or use flux/reference-domain measurements. |
| P5 Stability | M1 | Nonzero rigid closed box, no absorption, 100,000 steps; energy drift <1%, no upward trend and no non-finite state. Freeze invariant/trend procedure before tuning. |
| P6 Materials | M1 | Normal pressure-amplitude reflection: stone ≥0.9 and moss ≤0.3. Publish measured values. |
| R1/R2 GPU parity | M2 | Independently for WebGPU and WebGL2: 1,000 steps, maximum error ≤0.1% of a fixed nonzero CPU reference peak. Missing adapter gets an explicit reason, never a pass. |
| R3 Performance | M2 onward | 1080p, representative full simulation, p95 total frame time ≤16.7 ms; report simulation/render timing and timing-method limits. |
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

Additional acceptance checks cover storage denial, offline cache failures, gesture-started audio, visibility pause, no uncontrolled catch-up, device loss, first interaction, start time, respawn, checkpoint spacing and the user's two review stops. These supplement rather than replace section 9.

Each result includes commit/build ID, fixture and seed corpus hash, machine/browser/backend, measured value, threshold, duration, and artifact locations. Report `passed`, `failed`, `not implemented`, and `environment unavailable` separately. Missing tests are never passes. Invalid timing data is not a performance pass. Do not hide failing seeds through retries.

### Replay and bot protocol

Record seed, content/solver version hashes, integer tick, input changes and quantized world-space aim. Hash field buffers and solver auxiliary state as well as materials, entities, AI memories, inventory, timers, mechanisms, RNG and replay position. GPU outcomes are checked with tolerance and gameplay assertions; do not promise bit-identical GPU hashes.

The reckless policy must actually progress through walkable routes while continuously running and clapping every second. It must not spend trials trapped against its spawn wall. Freeze policy and timeouts before encounter tuning. The test runner can know navigation data; the monster cannot learn the bot's route from it.

Frozen tests issue no movement or source actions, use normal gameplay state, and run for declared meaningful durations. Do not add a damage exemption for idle input. Report the exact scope rather than using finite tests to assert a universal property.

### Benchmark protocol

Start with 10 seconds of warm-up followed by 60 seconds of measured steady play, with three recorded runs per backend/tier. Fix scene, source schedule, canvas size, domain, sensor count and browser visibility. Record p50/p95/p99 frame time, missed tick deadlines, readback latency, audio underruns, CPU submission and GPU timings when available. Threshold remains p95 ≤16.7 ms, not average FPS. A run also fails if smooth rendering is obtained by slowing simulation, dropping steps, accumulating backlog or increasing sensor latency. Verify 60 world ticks and 840 acoustic steps per real second over the measurement window, accounting for fixed pipeline latency and window boundaries rather than excusing sustained lost time.

Optional GPU timing facilities may be absent. Report that explicitly and use clearly labeled end-to-end/fenced measurements for phase estimates; never present CPU submission duration as GPU execution duration. The benchmark page should export a report the user can run on target hardware.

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

At session start or after a context reset, read SPEC, PLAN, DECISIONS and PROGRESS. Inspect Git status before edits. Resume the next unchecked task whose prerequisites are met; do not bypass review stops or unresolved contracts.

For each task: implement a vertical slice, run relevant checks, record limitations, stage explicit paths and commit. Before a milestone report, run the full applicable verifier from a clean checkout with `npm ci`, record the exact revision and results, then commit the evidence update. Run any required follow-up validation if the report edit changes executable inputs.

At each milestone report state what the player can do, the measured gate results and environment gaps, local capture paths, known issues and next work. Inspect captures rather than merely producing them. Automated replays prove repeatability; only fresh-player testing can support the claims about comprehension and campaign length.

Preserve source provenance in CREDITS. Keep generated media and large test output out of Git under the user's standing agreement. The requested captures remain local under `docs/shots/`, or in explicitly authorized artifact storage. The private GitHub remote is [MichaelAchugwo/standing-wave](https://github.com/MichaelAchugwo/standing-wave). No game hosting destination is configured.
