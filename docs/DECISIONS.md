# Standing Wave decision record

Date: 2026-10-11. All implementation choices below are **proposed and unmeasured** unless explicitly described as verified arithmetic or an inspected workspace fact. No physics, gameplay or GPU acceptance test has run.

## D01 — Planning scope and source of truth

The initial user request was a plan. At that time, the workspace was empty, with no Git repository or local AGENTS.md. The supplied attachment was copied byte-for-byte to SPEC.md, including its introductory wrapper. No build or dependency installation was performed. The subsequent repository-setup request is recorded in D15 and PROGRESS.md.

The four requested documents establish a future-session handoff. Checkboxes in PLAN are implementation work, not evidence that preparation itself completes M0.

## D02 — Verification staging requires explicit agreement

The brief simultaneously requires every gate to run in `npm run verify`, a passing clean-checkout verify for every milestone, and later implementation of the features those gates require. Literal interpretation cannot produce a completed M0 before M1–M6.

Proposal: an immutable gate manifest associates each gate with its first applicable milestone, preserving every threshold. The milestone command reports the entire contract but requires all currently applicable gates. A full-release command fails until every required feature and evidence set exists. Future work is `not implemented`, not `skipped` or `passed`.

This proposal needs agreement before M0 is declared done. A missing GPU adapter is the expressly permitted environment skip; it is never evidence of GPU correctness. The milestone interpretation must not become a loophole for disabling a previously required gate.

## D03 — Numerical baseline and performance arithmetic

Proposal: second-order staggered pressure/velocity FDTD in Float32. Pressure is cell-centered, velocities are on faces; use a fixed explicit update and passive materials. Derive the discrete energy and boundary work consistently with this arrangement before writing the optimized kernels.

For a uniform two-dimensional grid, the proposed interior scheme has `dt_CFL = dx / (c * sqrt(2))`. The bound must be re-derived if the stencil or material wave speed changes. The absorbing formulation must be checked for any stricter requirement.

```text
dx                 = 0.078125 m = 5/64 m
c                  = 30 m/s
dt                 = 1/840 s = 0.00119047619 s
c * dt / dx        = 0.457142857
dt / dt_CFL        = 0.646497629 ≈ 64.65% < 70%
steps / 60-Hz tick  = 14
50 m / dx          = 640 cells
40 m / dx          = 512 cells
with 32-cell halo  = (640 + 64) * (512 + 64)
                   = 704 * 576 = 405,504 cells
10-cell wavelength = 0.78125 m
c / wavelength    = 38.4 Hz
36-Hz wavelength  = 0.8333333 m = 10.6666667 cells
cell updates/sec  = 405,504 * 840 = 340,623,360
three components  = 1,021,870,080 scalar-component updates/sec
```

The 32-cell absorbing halo is a starting experiment, not an assertion of reflection performance. A full 50 × 40 m domain is a supported capacity; individual rooms may have smaller authored bounds at the same spacing. Memory budgets will be calculated from actual pressure/velocity/PML/provenance allocations, not just one pressure texture.

Alternate higher-resolution candidate, evaluated before freezing any level:

```text
dx = 0.0625 m, c = 28 m/s, dt = 1/960 s
16 steps/game tick; CFL fraction = 65.9966%
800 * 640 interior; 24-cell halo gives 848 * 688 = 583,424 cells
10-cell ceiling = 44.8 Hz; 40 Hz has 11.2 cells/wavelength
583,424 * 960 = 560,087,040 updates/sec before attribution
```

The first candidate reduces this estimated work by about 39.2%. Prefer that margin initially; choose by measurements rather than aesthetics alone. This is a global authoring decision, never a per-device quality setting.

Second-order numerical dispersion is a risk near the 20-cell speed-test lower edge. Fix packet spectrum, propagation distance, envelope/phase metric and estimator before tests; include the lower edge rather than moving to an easier wavelength after seeing results. A higher-order stencil would change CFL, boundary treatment, cost and parity, and would require a new recorded decision.

For the proposed monster ear baseline `b = 0.75 m`, `b/c = 0.025 s = 21 samples`. This meets the intent of many substeps across the head, but does not prove angular accuracy. Near endfire the geometry is ill-conditioned, and two stationary ears have front/back ambiguity. Head motion, uncertainty and the complete 200-trial corpus must decide whether this spacing is enough.

Reference for an energy-based staggered acoustic discretization: [Gao et al., SBP-SAT finite difference discretization of acoustic wave equations on staggered block-wise uniform grids](https://arxiv.org/abs/1802.06123). This informs the method; it is not a substitute for deriving the actual implementation's invariant.

## D04 — Materials, edge absorption and laboratory fixtures

Use stone as a rigid face where appropriate. For a plane wave at a simple normal impedance boundary, pressure reflection is `(Z2 - Z1)/(Z2 + Z1)`; a passive absorbing material needs a matched impedance/loss treatment, not arbitrary damping applied to pressure alone. Keep material speeds bounded by the speed used in stability calculations.

Moss, curtains and water are effective 2D acoustic materials. Publish their measured response. Metal and bell ringing need modeled passive storage and feedback or real cavity geometry. Do not play an independent remote bell sample after matching the hum's pitch.

Start the pipe search near spacing `a = 1.25 m = 16 cells`, radius around `0.35a`, and 6–10 rows. The initial Bragg reference is `c/(2a) = 12 Hz`; the required comparison frequency is 7.2 Hz. Radius, row count, aperture and finite-width geometry must be swept and then fixed. Measure transmitted power against an empty-domain baseline. A quiet point caused by local cancellation does not establish a band gap. Experimental work supports the plausibility of rigid-cylinder gaps, but not the particular game geometry: [Rubio et al., The existence of full gaps and deaf bands in two-dimensional sonic crystals](https://opg.optica.org/jlt/abstract.cfm?uri=jlt-17-11-2202).

Double-slit fixtures must resolve noncentral orders m=1 and m=2, use coherent equal illumination and sufficiently narrow slits, and measure both sides on the prescribed arc. Finite slit width changes the envelope, so freeze dimensions and the peak estimator before tuning. Tests may use domains larger than a gameplay room where measurement geometry requires it. [UNSW explanation of slit envelopes and interference](https://www.animations.physics.unsw.edu.au/jw/light/single-slit-diffraction.html).

Measure edge return using separated incident/reflected windows, signed energy flux, or a larger-domain reference. Verify both normal and 45° incidence and inspect corner behavior. Disable all absorption in the rigid-box energy fixture. Derive and publish both the discrete conserved quantity and a time-aligned physical-energy diagnostic; do not choose a convenient energy formula after inspecting drift.

The source spectrum cannot be both strictly finite in time and perfectly band-limited. Use tapered sources, report energy above the authored cutoff, and confirm that useful gameplay content is resolved by at least ten cells. Never claim that a shaped finite clap has literally zero high-frequency leakage.

## D05 — One physical field with source attribution

The summed pressure at a cell does not uniquely identify its emitters. Exact player/monster/world colors therefore require additional information.

Proposal: propagate a three-component decomposition with the same linear update and shared material state. Decompose every linear auxiliary state too, including PML memory/split fields and passive resonator state. Total pressure and velocity are sums of the components. All ears, detectors, doors, glass and visibility-energy calculations use these totals. Hue alone uses component attribution. Cancellation in the total field must not reveal bright surfaces through a sum of component energies.

When total-field sensing changes glass or a door, apply the same resulting geometry to every component at the same integer step. This preserves a common operator even when the world changes. Compare the decomposition's sum with a single combined-source solver under nontrivial inputs and identical geometry edits. Include decomposition cost in the benchmark; a scalar-only demo would understate release cost by a large factor.

This is a proposed interpretation of the brief's single-field requirement. If separate attribution state is rejected, exact source colors and one stored scalar cannot both be promised; do not replace them with unexplained cosmetic fronts.

## D06 — Precision and GPU fallback

Store and compute the CPU reference with explicit Float32 rounding at defined arithmetic boundaries. Precompute common source samples and coefficient tables to avoid independent transcendental evaluations on each backend. Keep update order stable and avoid half precision.

This does not guarantee the required parity: WGSL permits floating-point reassociation and fusion. Validate the full 1,000-step error metric before building on either backend. Freeze a nonzero peak normalization and report errors in pressure and relevant auxiliary state. [WGSL floating-point evaluation](https://www.w3.org/TR/WGSL/#floating-point-evaluation).

Probe WebGPU adapter, device, limits and a numerical test. Fallback requires an actual WebGL2 context **and** `EXT_color_buffer_float`, complete float framebuffers and a successful numerical shader/readback test. Use explicit texel access and manual interpolation rather than depending on float linear-filter support. [Khronos EXT_color_buffer_float specification](https://registry.khronos.org/webgl/extensions/EXT_color_buffer_float/).

Force each backend during development. Do not claim all browsers have the same adapter availability. Context/device loss should stop the field and recover from a valid state or checkpoint; it should not fabricate a continuation with a zeroed field and live AI.

## D07 — Fixed ticks and asynchronous sensors

Use integer acoustic step IDs and a 60 Hz world coordinator with 14 substeps per tick. Wall-clock time schedules work but cannot appear in game logic, source phases, RNG, mechanisms or AI timers.

Preserve all player and monster ear samples at each substep. Four pressure values per step are only about 13.4 kB/s at 840 Hz before packet overhead; transfer bandwidth is small, synchronization latency is the risk. Also sample mechanism sensors or reduce their histories on GPU with an equivalent deterministic CPU path.

Use a WebGPU history buffer with a pool of staging buffers. A mapped buffer cannot be used by GPU commands, so avoid reuse until unmapped. [GPUBuffer.mapAsync](https://developer.mozilla.org/en-US/docs/Web/API/GPUBuffer/mapAsync).

For WebGL2, accumulate substep samples in a small float history atlas, issue a once-per-frame pixel-pack-buffer read, poll a fence without blocking, then retrieve signaled data. [WebGL2 specification](https://registry.khronos.org/webgl/specs/latest/2.0/).

Blocks carry `firstStep`, count and sensor ordering. Choose a fixed game-tick delivery latency and model it identically in CPU tests. If a required block is late, pause logical advancement; do not change AI delay by frame rate or silently throw samples away. At low render rates, batch completed blocks while respecting those same dependency boundaries. Benchmark stalls rather than hiding them.

Freeze deterministic mechanics changes at defined tick/substep boundaries. A delayed door opening or glass break must occur at the same logical time across paths; mechanism readback cannot be an exception to the clock contract.

## D08 — Audible mapping is a research task

Proposed pipeline: field ears → timestamped transferable buffers → AudioWorklet MessagePort → preallocated stereo resampling/DSP → output. Recycle buffers, bound queue size, track underruns and use short fades for missing audio. The worklet must inspect output buffer length rather than hardcoding a permanent processing-block size. [AudioWorkletProcessor port](https://developer.mozilla.org/en-US/docs/Web/API/AudioWorkletProcessor/port) and [process callback](https://developer.mozilla.org/en-US/docs/Web/API/AudioWorkletProcessor/process).

Prototype linked stereo pitch processing and field-driven synthesis. A shared-carrier frequency shift is another experiment, but shifting both ears equally does not automatically preserve their original fine-structure time difference. Simply playing the field faster is unacceptable because it changes propagation timing. Independent stereo pitch processors may destabilize direction.

Choose DSP using recordings and tests for onset timing, left/right discrimination, masking, overlap and bell decay. A roughly 2–4 packet queue is a starting point, not a latency guarantee. Document total readback, buffering and DSP latency. Do not hide a failed spatial bed behind source-position panning or remote event-triggered clips.

Local synthesized foley is allowed for the player's own actions to make controls feel immediate; it is not a replacement for field propagation. Start/resume AudioContext in the user gesture. Suspend simulation and audio when hidden, then resume without simulating elapsed hidden time. Web audio provides a separate rendering thread and worklet communication; it does not guarantee our end-to-end latency. [Web Audio specification](https://www.w3.org/TR/webaudio-1.0/).

## D09 — Acoustic honesty and fair failure

The AI boundary receives ear samples, its own pose/state, a deterministic clock/RNG and restricted navigation answers. The world owns entity placement and physical contact. No source tags, event positions, visual detection, player references, global world objects or player-following route helpers reach the AI.

Detection uses a running field-derived noise floor; localization uses arrival information and head motion. Rough distance estimates have uncertain source strength. Self-generated sound remains in the field. Avoid positive feedback where its own steps continually trigger hunt, but solve this through legitimate perception/own-action handling rather than removing inconvenient samples.

Attack requires an acoustic hunt state and ordinary contact. However, hunting a world sound near a silent player can still cause contact. Therefore the frozen-player gate's scope must be settled: a finite set of spawn/checkpoint scenarios is testable, while universal immunity for every silent player position is a stronger rule that cannot be smuggled in as a bot-specific exception. Independently, section 5 says the monster can never catch a player it has not heard. Approving a finite frozen corpus does not resolve that universal fairness rule. The attack model remains unresolved before M4 until both constraints have a compatible definition; do not give the AI source labels or hidden player state to manufacture certainty.

Counterfactual honesty tests keep ear streams, own pose, RNG and navigation answers equal while hidden player state changes. Perception and behavior outputs must remain equal. These complement import tests; import bans alone cannot prove a callback does not reveal coordinates.

## D10 — Product contradictions and teaching sequence

Chapter 2 needs a safe barred introduction followed by a shared reachable space. Otherwise its reckless-bot catch requirement is impossible. Its ordinary solution can provoke listening/investigation without entering hunt.

The finale needs a no-hunt route if the every-level replay gate remains. Propose that the chase is a normal consequence of noisy play rather than a forced scripted state. If an unavoidable chase is required, leave the gate intact and request a specification decision.

Deep-versus-sharp teaching should use physically different transmitted energy and a common perceptual/display threshold. No finite-aperture wave is simply forbidden from going around a corner because the action was a clap.

The full pitch must emerge within a minute, while chapter 1 contains no monster. Propose a 20–40 second first chapter leading directly to the barred response in chapter 2, with quiet movement and an immediately usable stone available. Chapter 3 formally teaches required decoy puzzles. Validate all parts of the pitch with unfamiliar players; a clap/reaction demonstration alone does not prove they understand sneaking and decoys. The timing is a target, never an automatic transition. The main length comes from the other eight chapters, not delaying this introduction.

Ordinary human-like running cannot outrun a field travelling at 25–35 m/s. Keep this tension visible. Do not silently choose extreme movement speed or claim outrunning has been achieved. A precise product decision is needed before making it an acceptance claim.

## D11 — Browser evidence, offline behavior and hosting

Use Playwright for Chromium, Firefox and WebKit, adding installed Chrome/Edge channels. Playwright WebKit is not shipping Safari; real Safari and Apple M1 evidence require appropriate hardware. Software GPU results are functional evidence only, not proof of target performance. [Playwright browser documentation](https://playwright.dev/docs/browsers).

Bundle worklets, shaders, fonts and content. Use relative URLs and test a nested base path. itch.io embeds HTML games in an iframe and expects an index.html plus required assets in the upload; test its embedding behavior when that host is selected. [itch.io HTML5 hosting documentation](https://itch.io/docs/creators/html5).

Cache a complete versioned release where permitted. All storage access and cache operations need graceful failure handling, including property access, open, read, write and quota errors. In a storage-denied environment, preserve active-session play and in-memory progress. Persistent offline reload is not possible if the browser refuses to retain files; report that limitation rather than promising a guarantee. [CacheStorage](https://developer.mozilla.org/en-US/docs/Web/API/CacheStorage).

The size gate should conservatively audit the complete deployable release at ≤15,000,000 bytes, as well as initial compressed transfer. This avoids hiding a large campaign behind lazy loading. Freeze a reproducible broadband profile for the ≤5-second interaction test, and report its conditions. Development tooling downloads are not runtime assets.

No runtime analytics, remote fonts or CDN libraries are needed. No SharedArrayBuffer or cross-origin isolation requirement. Public deployment is separate from creating a ready-to-host build.

## D12 — Verification cost and reproducibility

At the proposed largest grid, 60–90 minutes entails about 1.226–1.839 trillion scalar cell updates for one component, before deterministic repeats or source attribution. Many bots across eight chapters compound this. CPU tests cannot cheaply pretend that every chapter is a tiny lab scene.

Measure throughput in M1 and publish projected full-suite duration. Use actual room bounds, parallel independent fixtures and reuse immutable input preparation. Do not replace required full simulations with cached verdicts, lower resolution, shortened gates or GPU-only runs. If a compiled accelerator is justified, preserve a simple Float32 reference and verify the accelerated implementation independently.

Deterministic snapshots cover all relevant physical and game state, not only player coordinates. Keep seeds, ordering, source tables, timestep and content hashes stable. Full CPU hashes need not equal GPU hashes; GPU parity and gameplay outcomes are separate assertions.

Preserve every failed trial and measured value in the report. Record a clean code revision, execute `npm ci` and verify in a separate checkout, then commit the textual run summary. Generated screenshots/videos remain ignored local artifacts under the user's standing no-generated-media-in-Git instruction.

## D13 — Runtime libraries and project discipline

Use the requested TypeScript/Vite/Vitest/Playwright/ESLint stack, browser GPU APIs and Web Audio directly. No heavyweight engine. Prefer small modules for input, geometry, deterministic state and procedural rendering; add a runtime package only for a demonstrated need with a recorded size/license cost.

Do not choose specific package versions from memory. Resolve a supported toolchain during M0, pin the lockfile and verify it. Build tools and test libraries do not belong in the runtime download.

No Handshake repository or skill work is involved in this plan. The user's general evidence/provenance and Git hygiene agreements still apply. Any future reusable Handshake work would follow that repository's own instructions separately.

## D14 — Five proposed player-facing titles

1. **The Drowned Choir** — ties the monastery, sea and sound together.
2. **Hush Below** — short, readable and focused on player behavior.
3. **Where the Bells Sleep** — emphasizes the melancholy premise.
4. **A Light Made of Sound** — makes the central action approachable.
5. **The Last Toll** — connects the mystery and final bell.

Keep Standing Wave as the working title until the user chooses. The title exemption in the vocabulary gate applies only to the exact title catalog field, not arbitrary matching prose.

## D15 — Private repository initialization

The user requested repository initialization and GitHub creation, then explicitly confirmed private visibility. Initialized `main` locally and created [MichaelAchugwo/standing-wave](https://github.com/MichaelAchugwo/standing-wave) as private, with its HTTPS URL as `origin`.

Use repository-local Git author settings based on the authenticated GitHub profile and its ID-based GitHub noreply email. Do not alter global Git configuration. Ignore dependencies, builds, generated captures, test reports, local environment files and credential files. Preserve SPEC.md's original bytes with a path-specific Git attribute that disables line-ending conversion.

This completes repository setup only. M0's tooling and verification work remain outstanding, and no public game deployment is implied.

## D16 — Development host has no working hardware WebGPU path

On 2026-10-11, live normal/headless Chrome 154.0.8037.99 tests returned no WebGPU adapter despite exposing the API. Chrome reported `webgpu: unavailable_software` and Microsoft Basic Render Driver. WebGL2 and float render-target support were available through the same software renderer. Windows separately identified the host as an OpenStack VM with only basic/remote display adapters.

These are observed capability results, not solver or performance measurements. Treat WebGPU compute/parity as environment-unavailable under the default Chrome configuration. D17 records a subsequently verified software WebGPU option. Use an appropriate GPU-backed machine for hardware correctness and Iris Xe/M1-class performance evidence. A software WebGL2 path can support functional investigation but cannot satisfy target hardware performance claims. See PROGRESS.md for test conditions and ignored local report locations.

## D17 — SwiftShader enables software WebGPU on this VPS

On 2026-10-11, isolated normal and headless Chrome 154.0.8037.99 sessions successfully ran a WebGPU compute/readback diagnostic using `--enable-unsafe-webgpu --use-webgpu-adapter=swiftshader`. Both returned adapter vendor `google`, architecture `swiftshader`, and `isFallbackAdapter: true`. The WGSL operation `x * 3 + 1` returned `[4, 7, 10, 13]` for input `[1, 2, 3, 4]`, with no validation or uncaptured errors.

Use this configuration in isolated local test profiles when software WebGPU execution is useful. It provides a path for developing functional WebGPU tests on this host; solver correctness, CPU/GPU parity, rendering and performance still need their own tests. Chrome's general graphics feature status remained `webgpu: unavailable_software` even though explicit SwiftShader adapter creation and computation succeeded, so capability checks must inspect the requested adapter and actual execution as well as the feature summary.

This is CPU execution, not hardware acceleration, and does not satisfy the target frame-rate or hardware coverage gates. No persistent browser configuration or driver changes were made. The probe and raw reports remain local ignored artifacts; the test configuration and findings are recorded here for reproducibility.
