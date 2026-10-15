# Standing Wave decision record

Date: 2026-10-11. Early planning choices remain proposed unless a later entry records implementation or measurement. M0 capability/foundation checks now run; physics, solver parity and gameplay acceptance remain unimplemented. Read REQUIREMENTS.md for later user instructions that override the original brief.

## D01 — Planning scope and source of truth

The initial user request was a plan. At that time, the workspace was empty, with no Git repository or local AGENTS.md. The supplied attachment was copied byte-for-byte to SPEC.md, including its introductory wrapper. No build or dependency installation was performed. The subsequent repository-setup request is recorded in D15 and PROGRESS.md.

The four requested documents establish a future-session handoff. Checkboxes in PLAN are implementation work, not evidence that preparation itself completes M0.

## D02 — Scoped verification preserves the full release contract

The brief simultaneously requires every gate to run in `npm run verify`, a passing clean-checkout verify for every milestone, and later implementation of the features those gates require. Literal interpretation cannot produce a completed M0 before M1–M6.

Implementation: an explicit gate manifest associates each gate with its first applicable milestone, preserving every threshold. `npm run verify -- --milestone=M0` reports the entire contract but checks the cumulative scope. Default `npm run verify` remains the full-release command and fails until every required feature and evidence set exists. Future work is `not implemented`, not `skipped` or `passed`.

The user's instruction to implement the plan authorizes this incremental workflow. Reports name scoped completion explicitly and never claim the default command passed while future work is missing. The original wording conflict remains visible rather than weakening any release criterion. A missing GPU adapter is the expressly permitted environment skip; it is never evidence of GPU correctness. Scope cannot disable a previously required gate, promote software to hardware evidence, or declare all nine chapters covered because every currently shipped chapter passes. See VERIFICATION.md.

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

October 14 implementation resolution: attack requires acoustic hunt, a 0.35-second tell, ordinary contact and a separate world-side audibility receipt. A receipt requires both detected total sound and player-attribution pressure above the same absolute/background-relative threshold at the actual monster ears. It expires after eight physical seconds. Only the world uses this veto; no identity, receipt or source label enters the AI or navigation. Player-thrown items retain the player attribution class. Thus world-sound investigation can approach a silent player without authorizing capture. This applies to every contact, with no frozen-bot or idle-input exemption.

The isolated policy, strict ear/route schemas, pure dependency guard and counterfactual behavior tests are implemented; physical single-class CPU waves also test the receipt distinction without changing AI decisions. Actual CPU/WebGPU/WebGL2 component-ear delivery and listener checkpoint continuation pass local comparisons. The playable encounter now integrates body clearance/motion, ordinary contact, propagated tells and complete world checkpoint restoration. A provisional own-action boolean suppresses escalation during emission and its 210-step tail, while retaining every sample and noise-floor update. It can mask coincident external sounds and still needs qualification. Finite frozen/reckless corpora remain required; this does not pass G3 or complete M4. See [MONSTER.md](MONSTER.md) and [ENCOUNTER.md](ENCOUNTER.md) for parameters, failures and evidence limits.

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

## D18 — Implemented M0 toolchain and real capability boundary

Pinned Node 24.19.0/npm 11.17.0, TypeScript 6.0.3, Vite 8.3.4, Vitest 5.0.3, ESLint 10.12.0, typescript-eslint 8.71.1, Playwright 1.64.0 and associated development-only dependencies. Registry metadata was checked rather than assuming compatibility: the then-latest TypeScript 7.0.2 exceeded typescript-eslint's supported `<6.1.0` peer range, so the compatible 6.0.3 release was selected. A lockfile and exact package versions make installation reproducible. No runtime package was added.

WebGPU capability now requires a real Float32 compute/readback; WebGL2 requires `EXT_color_buffer_float`, a complete RGBA32F framebuffer, actual shader drawing, completion fence and numerical readback. Both compute `x * 0.5 + 0.125` on `[-1.5, 0.25, 2, 4.5]` and check `[-0.625, 0.25, 1.125, 2.375]`. Failures release resources and report the attempted path. Forced backends do not silently fall back; automatic selection does. Adapter metadata distinguishes software, hardware and unknown without inferring performance from API availability.

Playwright 1.64.0 adds `--enable-unsafe-swiftshader` automatically. On this Windows/Chrome 154 installation, that ANGLE flag made the WebGPU adapter unavailable even with the explicit WebGPU SwiftShader flags. Excluding only that automatic argument restores WebGPU; the Chrome sandbox remains enabled. The WebGL2 probe then runs through Microsoft Basic Render Driver/D3D11 software. An actual failed browser run preceded this correction and is recorded in PROGRESS. No normal browser profile or driver was changed.

Production assets use Vite `base: './'`; browser tests serve actual built files from both root and a nested path. Player copy comes from a catalog emitted into the build and audited alongside rendered/accessibility text. Size checks count every deployed file. A static atmospheric entry screen honestly says that the Listening Room is still being built.

## D19 — Device-independent foundations and full phone support

The user now requires complete PC and phone gameplay, using current midrange Android Chrome and iPhone Safari as the mobile baseline. REQUIREMENTS.md supersedes the original desktop-first/M8 touch clauses; SPEC bytes remain unchanged. Mobile layout checks start in M0, complete touch gameplay is required in M3, mobile feasibility is part of M2, and actual phone evidence is required before release. No smaller phone simulation or shortened campaign is allowed. Specific test phone models remain to be selected; the existing 60 fps goal is not relaxed.

The integer clock counts completed acoustic substeps (840/s, 14 per 60 Hz tick). Versioned clock/RNG snapshots, strict seven-group command/replay schemas and canonical JSON/SHA-256 fingerprints form the deterministic boundary. xoshiro128** uses a checked reference vector and unbiased bounded-integer sampling. Geometry/material IDs and walkability are separate; no material coefficients or placeholder chapters are invented in M0. Unsupported state must be explicitly serialized before hashing.

Touch and mouse inputs will produce identical commands. A throw records `hold`, `release` or `cancel`; cancellation has no stale aim and cannot become an intentional launch. Pointer ownership, simultaneous holds and lifecycle release are required adapter tests in M3. Current phone tests cover touch on the entry button, both orientations, safe-area layout and target size; they are emulation evidence only.

## D20 — Colab as an additional GPU testing option

The user asked whether Google AI Ultra Colab compute could help. Google's September 22, 2026 announcement adds Colab benefits to Google AI subscriptions; the Ultra help page lists 1,000 or 2,000 Colab compute units depending on the plan, premium GPUs and longer background execution. Account allocation and available hardware were not inspected. Chrome's official Colab guide demonstrates real hardware WebGPU in headless Chrome. This is a plausible later environment for solver correctness and server-GPU measurements, not proof of Iris Xe/M1 or phone performance. No runtime was started or credits consumed.

Sources: [Google announcement](https://developers.googleblog.com/colab-is-now-part-of-your-google-ai-plan/), [Ultra benefits](https://support.google.com/googleone/answer/16286513?hl=en), [Chrome Colab WebGPU guide](https://developer.chrome.com/docs/web-platform/webgpu/colab-headless), [Colab availability limits](https://research.google.com/colaboratory/faq.html).

## D21 — Colab hardware verification uses an authenticated virtual display

Following explicit authorization, installed the official CLI in Ubuntu WSL and tested remote GPU access. Always request H100 first, per the user's preference. Both H100 allocation attempts returned HTTP 503; G4 provided an NVIDIA RTX PRO 6000 Blackwell Server Edition with driver 580.82.07. No purchase or subscription change was made.

Match NVIDIA userspace to the existing kernel driver using verified extract-only archives and private library/ICD paths. Do not run the driver installer or copy an older Colab tutorial's driver version. Provision Node/npm, Google Chrome, Vulkan utilities, Xvfb and xauth in the disposable VM. Upload a Git bundle instead of transferring GitHub credentials.

Displayless Chrome could enumerate NVIDIA yet intermittently return no WebGPU adapter or lose its first WebGL2 context. CDP feature-information readiness alone did not resolve this. Authenticated Xvfb passed 30 independent browser/HOME trials on the same allocated VM; the subsequent clean checkout passed both invocations' implemented checks. The hardware runner therefore wraps each verifier in `xvfb-run -a -s '-screen 0 1440x1000x24'`, while Chrome remains headless. Authentication is created after environment filtering. No application warm-up, sleep, test retry or weakened assertion was introduced. This is a tested environment correction, not a proof of the browser's underlying defect or every future Colab image's reliability.

Hardware acceptance still requires real numerical readback, NVIDIA/non-fallback WebGPU identity, hardware WebGL2 identity and zero observed GPU crashes. Retain failed runs, exact source identity, both verifier outcomes, version metadata and checksums. CLI shell exit 0 is insufficient: version 0.7.4 can report it after a remote Python exception. The full-release ledger and physical-phone requirements stay unchanged. See [COLAB_TESTING](COLAB_TESTING.md), [the runbook](../tools/colab/README.md) and PROGRESS for reproduction and evidence.

## D22 — Keep the source-colour layout provisional after the early phone measurement

The user requested the maximum-grid performance investigation before M1. The isolated benchmark preserves 704 × 576 cells, Float32 state, 14 substeps and 28 passes per batch. The three-source-component implementation uses four storage lanes, making state storage four times the scalar baseline. Its short oracle checks do not satisfy the production physics gates.

All 12 sustained G4 trials met the bare budget. On the physical Galaxy S23 FE, the three-component WebGL2 case completed only 27.6–28.7 batches/s with p95 completion time 38.2–38.8 ms across three sustained trials. WebGPU adapter requests were unavailable. iPhone 15 also missed the budget on both APIs: three-component WebGPU completed 46.5–47.8 batches/s, WebGL2 about 33; WebGPU GPU-only p95 was already 19.6–21.5 ms. The Android scalar comparison met the bare budget, but this does not authorize removing source attribution. Exact methods, device metadata, caveats and evidence hashes are in [PERFORMANCE_RESULTS.md](PERFORMANCE_RESULTS.md).

Do not freeze D05's packed layout as phone-feasible. First distinguish representation cost, GPU work and completion/scheduling overhead, then compare alternatives with the same grid, precision, timestep, sources and numerical contract. Possible investigations include state packing without an unused lane, pass fusion with a correctly derived dependency stencil, and less intrusive completion measurement. These are hypotheses, not implemented or validated optimizations. A faster scheduling strategy must still prove completed work and include latency relevant to sensors/audio; queuing indefinitely cannot count as 60 fps.

The 60 fps / p95 ≤16.7 ms requirement, complete phone gameplay and PC target remain unchanged. Representative midrange device selection and Iris Xe/M1 coverage are still unresolved. Independent analytical derivation and oracle work may proceed, but PF.3/PF.4 and the layout decision remain open. Full-pipeline and sustained play-session tests remain necessary even if every bare-kernel trial eventually passes.


## D23 — Optimize the unchanged update separately for each GPU API

**Status:** bare-solver optimization passed three sustained trials each on the tested Android and iPhone; production state layout remains provisional. User authorization explicitly prohibits reducing physics or gameplay to obtain 60 fps.

Keep 704 x 576 physical cells, all three sound components, Float32 p/v state and all fourteen 840 Hz acoustic substeps per 60 Hz batch. Fuse a substep by recomputing the four updated face velocities from the immutable old state; pressure uses the same updated divergence. Scalar component planes remove the unused fourth colour lane. The two-substep variant explicitly computes the intermediate state and retains the original timestep.

Different API layouts are permitted when they preserve this contract. On iPhone 15 the barrier-free 64 x 4 one-step WebGPU kernel (`packed`) passed three sustained trials; larger shared-memory tiles regressed. Android favors scalar two-substep WebGL (`temporal`) over p/v vector textures. With destination invalidation and delayed scheduler polling, it passed all three sustained Android trials at 73.2–74.7 batches/s and p95 14.4–15.4 ms. Complete candidate derivations, failed measurements, exact revisions and evidence hashes are in [SOLVER_OPTIMIZATION.md](SOLVER_OPTIMIZATION.md).

Optimized WebGL discards only fully overwritten destination attachments and uses delayed scheduler tasks for fence polling where supported. It still awaits an actual completed fence before submitting the next batch; no latency is subtracted from measured completion and no simulation work is dropped. The original baseline stays selectable. These API optimizations do not prove full-game responsiveness or power behavior.

Before production adoption, derive and independently validate the complete update with material faces, absorption/PML auxiliary state, ongoing sources and sensor output **at every original substep**, including intermediate substeps in fused passes. Add and measure rendering, audio delivery and gameplay. Retain the same three-component decomposition and mandatory phone features. Neither a quick pass nor a bare-kernel sustained pass completes PF.3/PF.4, R1/R2/R3 or T2, or qualifies unmeasured midrange devices and Iris Xe/M1 hardware.

## D24 — Provisional field audio and bounded room scheduling

The Listening Room uses actual total-field pressure at two moving ears, sampled at all fourteen substeps. Fixed horizontal separation is provisional until listener orientation is implemented. The local worklet resamples 840 Hz samples and offers signed-pressure and rectified-pressure carrier mappings; signed pressure is the current room default, pending subjective onset/decay/stereo/overlap review. No remote sound clip, emitter identity or position enters the DSP. Synthesized foley is limited to the player's own actions.

One completed tick is submitted at a time, paced against a 60 Hz wall-clock schedule independently of display callbacks. Short foreground lateness may recover one tick; hidden-time catch-up is forbidden. This scheduler does not make an over-budget solver real-time. Audio startup waits for three packets; missing audio fades and rebuffers without dropping/reordering samples, while overflow fails visibly. The iPhone resume overflow observed on 2026-10-12 led to a fresh processor plus first-render acknowledgment before simulation resumes. Both physical phones subsequently passed the functional sequence, with underruns still present. Neither DSP nor scheduling is frozen as accepted production audio. [Evidence and limits](AUDIO_GAMEPLAY.md).

## D25 — Total-field light and interrupted initialization

A visual correctness audit found that the reveal shader summed absolute attribution components. That could illuminate a location where opposite signed pressures cancel. Both GLSL and WGSL now compute light from the absolute summed pressure at each sampled point; absolute component magnitudes weight hue only. The existing brightest-neighbor and visual persistence rules remain. Actual GPU render-target checks include cancellation, single-class controls, addition, partial cancellation and decay, avoiding a false pass from a blank shader. Physics and solver storage are unchanged.

A lifecycle epoch invalidates pending graphics/audio startup when blur, hiding or orientation suspension occurs. Resolving a pending promise cannot reactivate a paused room. This is locally tested with a delayed build manifest and synthetic blur; actual phone background/lock/audio interruption still requires hardware coverage. Performance work is deferred under REQUIREMENTS; no threshold or tested failure is erased.

## D26 — Coherent room restart and checkpoint state

An in-memory checkpoint binds the current room's content hash, all five three-class acoustic fields/materials/clock, full player state (including held controls, source-envelope cursors, hum phase and item flight) and rattle energy. Restoration validates content, configuration, collision/acoustic geometry, finite fields, tick alignment and player/item state before returning new owned objects. It does not mutate a running world or the retained checkpoint. Version 1 covers the quiet player/item/rattle world. Version 2 adds the encounter's body, pending sources and route reply, complete listener/RNG state and world-only fairness receipt. Campaign mechanisms and saved progression still need schema extensions before use.

The room entry is the current restart checkpoint. Restart pauses inputs/audio, awaits the outstanding old tick, recreates graphics/reveal state and a fresh audio processor, then atomically installs the restored world and clears the old replay. Normal held-input cancellation happens through the ordinary command path. Lost WebGL context is recoverable through the same visible Restart action. This is not automatic arbitrary-position recovery or persistent campaign saving.

A delayed-resume regression test exposed an old promise suspending a newly restarted room. Stale completion/error/finally handlers now leave the current lifecycle epoch alone; worklet callbacks also check processor ownership. CPU split-run restoration is compared with uninterrupted play at a nonzero field state with active hum, source envelopes and a flying stone.

Local Windows audio later stalled at `AudioContext.state=running` with `currentTime=0`, including on unchanged source `8d5783d`. The only observed endpoint was Remote Audio; audio services reported running. This supports a host-output-path problem, not proof of its exact cause. The original failed runs remain evidence. `SW_AUDIO_OUTPUT=fake` is an explicit optional Playwright environment: Chromium's `--disable-audio-output` selects its fake output stream while the actual AudioWorklet and digital-output checks still execute. The normal browser/app/phone path is unchanged. Every browser audit records the selection; fake-output tests cannot validate speakers, audible quality, latency or mobile lifecycle. Default output remains the default.

Source: [Chromium AudioManagerBase output selection](https://chromium.googlesource.com/chromium/src/+/HEAD/media/audio/audio_manager_base.cc). No OS audio service or user browser setting was changed.

## D27 — One authored campaign map for gameplay and replay

The opening chapters use the existing versioned level schema with explicit per-cell material and walkability arrays, plus separate floors, halo, carried-item state and a nullable monster definition. One loader validates this data and supplies both the browser world and ordinary CPU replay runner. Hash the complete authored content, including geometry and actors; do not bind a replay only to its display name or spawn/exit. Cell-center conversion happens in that loader, with body-clearance checks at starts, exits and checkpoints.

Chapter 1 has no monster. Chapter 2 introduces one behind physical bars, with an alcove exit narrower than the monster body and later shared walkable space. The actual field must carry the clap through the air gaps. Sound-trigger scripts or scenario-specific perception are not acceptable substitutes. Topology and a propagated-clap test establish the initial safe lesson; they do not establish the later reckless/frozen corpus outcomes or sufficient challenge.

Ordinary completion reveals a link to the next authored hall. The graphics selection follows the link; a new user gesture starts that document's audio. For now entry checkpoints restart each hall, and unavailable later content is described honestly. Persistent saves, intermediate checkpoints and the Listening Room unlock remain required. [Opening implementation and evidence](CAMPAIGN.md).

## D28 — Physical actor separation within the acoustic transaction

An initial decoy experiment exposed that the player could pass through the monster. Both actors now clamp each original physical substep against the other's circle and static geometry. Deterministic monster-first, then player x/y sliding prevents crossing without pushing, teleporting or changing speed, radii, timestep or acoustic coefficients. Sources and moving ears follow each accepted pose. Neither actor commits before the acoustic block succeeds. Authored starts and restored checkpoints reject overlap; capture retains the hearing receipt and hunt tell, with only a 1e-9 m geometric rounding tolerance at tangency.

World collision may use player geometry; the brain remains limited to its own state, total ears and restricted routing. No contact grants an acoustic receipt. Chapter 3's physical side chamber and thrown stone now create a meaningful ordinary-input route: the same commands without the throw leave the player blocked. Independent CPU and GPU worlds complete the stone solution with matching decisions and body positions. This single-route result does not qualify all strategies, perception or frozen/reckless corpora. [Implementation, failures and exact evidence](DECOYS.md).

## D29 — Freeze generic danger tests before revising the route

The reckless controller runs toward the exit using only static geometry and its own pose, claps every second and never deliberately chases the creature or waits for hunt. Freeze 100 route/monster seed pairs and the 30-second timeout before testing content. Preserve every escape, capture and timeout. A separate navigation-only check proves all routes can finish without a monster. Do not turn a controller defect or a seed-selected path into a danger pass.

The original Chapter 2 failed 100/100 trials because noisy play could take its short bypass without capture. The revised physical corridor makes the player pass through the shared hall while preserving an ordinary no-hunt sneaking route. Browser overshoot exposed an exact-position turn in the first candidate; extending the wall provides an alignment guide. This is a content/layout change, with no hearing threshold, sound coefficient, timestep, speed or bot-policy adjustment. The preserved baseline remains a failure. Current metrics and incomplete perception/campaign prerequisites are in [BOT_TESTING.md](BOT_TESTING.md).

World-sound hunt/contact tests also retain a physical player-attribution positive control. Identical total samples must produce identical brain/body state; only the world-owned capture receipt differs. Idle input never grants immunity, and world-driven hunt never grants permission to capture a player whose sound has not reached the ears. Finite corpus evidence still does not establish universal fairness or all ambient/checkpoint cases.

## D30 — Fixed ambience uses the acoustic clock

Compile authored drips and machinery into bounded deterministic source tables. Inject them into world component 2 before every original physical update on CPU/WebGPU/WebGL2. Derive phase from the restored backend step; do not add a wall-clock timer, independent audio playback or privileged emitter signal to the brain. Content hashes include source definitions. A checkpoint version change is unnecessary while schedules have no mutable state; future interactive source controls require explicit saved state. Tone-bank machinery is provisional and must pass a physical footstep/masking comparison before it can support that lesson. [Implementation and evidence](AMBIENT.md).

## D31 — Masking requires matched physical controls

Measure silence, one ordinary walking footstep, machine alone and the same footstep plus machine in independent full CPU worlds. Fix geometry, movement, source strength, warm-up/scoring times and phase corpus before measurement. Retain every raw total/class sample and detector observation, including startup. Require identical player source increments, commands and physical contributions, plus a positive footstep control and no machine-only detections in the scored window. Do not weaken the player source or silence it through attribution. Audit stored ears by replaying unchanged hearing. The eight-phase result meets the physical candidate criteria; cumulative A1 prerequisites and campaign/phone coverage remain independently required. [Protocol and measurements](MASKING.md).

## D32 — Establish the direction reference before interpreting echo errors

Use two larger homogeneous fields to test whether boundaries contaminate the frozen open-room ear recordings. Preserve source-relative geometry and Float32 interpolation weights under integer translation, and independently check nonzero translated signals against short original-position solves. Require fresh references, every declared trial, complete resolved coverage, measured silence/SNR controls and unchanged hearing for a qualifying direction run. Keep the original small-room discrepancy and failed echo candidates.

Missing bearings are not angular errors. Report their count and keep A2 failed when coverage is incomplete, regardless of the resolved subset's median ratio. A completed process containing both a valid A1 and failed A2 may contribute both outcomes to the cumulative ledger; interrupted execution, cached/prefix measurements or contradictory process status cannot. A3 additionally requires a hash-bound independent replay audit. [Protocol, results and limits](DIRECTION.md).

## D33 — Test information flow through the production adapter

Audit the complete owned brain dependency graph and reject privileged channels at the data boundary. Pair the actual listener adapters with equal selected ears, own pose and navigation replies, while changing source attribution and unselected sensors. Compare all decisions and complete brain states, including restored states. Require an independently silent-ear control to remain asleep and the audible control to investigate/hunt; an always-inert listener cannot pass. Exercise self-sound suppression as a separate explicit scenario with its expected absence of hunt.

Keep the world-owned capture receipt outside the brain comparison: it must differ when player attribution changes. Synthetic ears are appropriate for this information-flow test but cannot qualify acoustic propagation, masking, echo accuracy or universal gameplay fairness. Architecture checks are regression guards over trusted code, not a hostile-JavaScript sandbox. [Protocol and measured results](HONESTY.md).

## D34 — Qualify lattice hearing with a finite point source and shared level

Share P3's actual material map with the hearing fixture and bind the comparison to the measured dip. A4 uses 0.6 times that measured frequency; it must not reuse P3's separate Bragg-reference frequency. Run both empty controls and five predetermined listener positions over the complete finite-sound interval. Record any common-level calibration explicitly, then require fresh physical solves at one shared amplitude before accepting detection criteria. Preserve all failed candidates and every scored position.

Keep line illumination as a separate diagnostic when it differs from a gameplay point source. A promising plane-source calibration cannot replace failed point-source evidence. Spatial illumination, finite-array bypass and transients must be investigated through controlled physical comparisons, without weakening hearing thresholds or changing levels separately. [Protocol and retained failures](LATTICE_HEARING.md).

## D35 — Re-measure transmission when the enclosure changes

Adding corridor walls changes supported modes and reflections as well as routes around a finite lattice. Keep both empty controls in the same enclosure, repeat the complete transmission sweep, and derive the hearing pair from that enclosure's measured minimum. Reject crossed-layout spectrum inputs even if the pipe spacing/radius are unchanged. Preserve the earlier fixed-frequency result as its own experiment.

The corridor candidate passes the 16/9.6 Hz point-source hearing distinction after fresh physical validation, while the original open layout remains failed. Do not promote a diagnostic enclosure into authored gameplay or default qualification solely because its tone experiment passes. Its halo geometry, short ordinary footsteps, moving listener behavior and cumulative prerequisites remain to be established. [Measured candidate and provenance](LATTICE_HEARING.md).

## D36 — Persist reached hall entrances without weakening world restoration

Save versioned campaign progress after successful initialization and ordinary completion. Continue uses the existing coherent entry checkpoint; do not reconstruct a partial field/player/monster state from a lightweight progress record. Preserve the furthest entrance on replay, clamp links to available content and retain the next chapter number for future builds. Keep title metadata independent of authored map arrays.

Guard storage lookup/read/write and allow play without persistence. Preserve newer save versions instead of replacing them, and report malformed records without silently treating them as completed progress. This is local entrance-based saving; arbitrary-position saves, intermediate checkpoint placement, settings and real-phone acceptance remain separate work. [Implementation and evidence](SAVES.md).

## D37 — Backpressure the producer before consuming a physics tick

Bound the audio handoff with consumer credit that includes both queued and in-transit samples. Derive the acknowledged read position from the worklet's expected next step minus its remaining queue; do not treat a stale queue-length report as free space. Wait before advancing a whole tick or consuming player input when insufficient credit remains. Keep the existing 280-sample cap and reject invalid order/overflow rather than dropping field data or increasing latency without limit.

Credit is presentation scheduling state, reset with the processor, outside deterministic gameplay logic. A stalled consumer can slow wall-clock play and eventually requires restart; this does not satisfy the performance target. Preserve the ambiguous original campaign error, add precise failure diagnostics, and verify delayed delivery against the real worklet. [Failure and regression evidence](AUDIO_GAMEPLAY.md).

## D38 — Keep comfort and output preferences outside the physical world

Persist presentation preferences in a separate strict versioned record. Guard denied storage and retain newer versions; explicit changes remain usable in memory. Preserve existing defaults and apply the current output gain when rebuilding the audio graph. Ramp active volume changes over 20 ms, and make the existing extra local clap/step overlay optional.

Muted playback must still consume every field block and preserve physical sources, ears and monster decisions. Brightness and palette remain display filters. Verify this boundary with an ordinary clap that wakes the actual creature while output gain is zero and local feedback is disabled. Remapping, captions and real-phone accessibility acceptance remain separate unfinished work. [Implementation and evidence](SETTINGS.md).

## D39 — Commit pressure-driven barrier openings between completed field batches

Use a representative total-pressure sensor on each connected pane, an exponential mean of squared pressure and consecutive above-threshold exposure. Keep all fourteen original samples; record the physical trigger step and commit geometry at the tick boundary, at most thirteen substeps later. No input verb, pitch label or source class drives failure. These authored parameters are provisional local-level behavior, not a distributed fracture model.

Replace material coefficients without resetting any of the five field arrays, sensor clock or reveal resources. Validate opening-only transactions before mutation and refuse snapshots during pending/failed mechanism commits. Keep partial exposure and broken state in strict snapshots bound to the authored map. GPU worlds must make their own break decisions from their own ears, and every optimized representation must be checked after coefficient edits. Room/campaign integration and physical fracture sound remain unfinished. [Model, failures and evidence](GLASS.md).

## D40 — Restore geometry and all room actors as one world

Append mechanism sensors after the existing player/rattle and optional creature ears, preserving the blind listener's indices and information boundary. Share the tick/geometry transaction between browser and CPU replay. Rebuild player and creature geometry from complete state only after the backend commits an opening; route geometry changes with the body. Version-3 checkpoints bind detector exposure/break times, effective collision geometry, acoustic materials, both actors and rattle to the authored content and exact tick. Never restore an opened field against intact collision cells.

Author the upper Listening Room pane from measured ordinary movement/hum controls. Keep the 84-sample averaging and sustained-exposure periods, and choose its provisional threshold from the local field. Sharper hum settings and loud claps can break it; no note selector or player action is inspected by the mechanism. Repaint the actual surface and drive the nearby needle from measured energy. This extends D39 into the two prototypes, not campaign bell/door completion. [Measurements and limitations](GLASS.md).

## D41 — Let the passive cavity ring and keep the door sensor honest

Build a bell from existing metal/stone/air cells with an acoustically open neck. Drive it only with the ordinary player's external hum and measure both build-up and free ringing against detuned, silent and empty controls. Keep an enclosure-specific failed placement rather than importing an isolated resonance result into a different room. The separate safe chamber is a prototype for the campaign lesson, not chapter-7 completion.

A pressure-operated door reads total cavity samples, latches after sustained exposure, and keeps measuring energy after release. Its threshold never reads pitch, input action or attribution. Compose door/glass openings into one collision map and bind all mechanism state to version-4 world checkpoints. Preserve the live field and actor states across every edit. [Model, measurements and limits](BELLS.md).

## D42 — Keep remapping outside the physical command stream

Store one main and optional second physical key per action in a separate strict preference record. Reject conflicts without silently stealing another action's binding, preserve native form/browser navigation, and keep all actions assigned. Existing mouse and touch paths remain available. Add keyboard clap, pitch and pause alongside the existing defaults.

Pause and cancel held input when opening/editing the map; a stale keyup must not release a pre-edit throw. Multiple aliases coalesce until the last key is released. Record normalized gameplay commands rather than physical keys so deterministic replays and complete-world saves are independent of remapping. Preserve newer records and allow session use when storage is unavailable. [Implementation and evidence](KEY_CONTROLS.md).

Construct native option controls only while the editor is open, retaining binding state independently. Remove the option subtree on close so normal play and trace inspection do not carry roughly 1,400 unused option nodes. Preserve native Space activation on focused disclosures, buttons and links; gameplay owns Space only outside those UI contexts.

## D43 — Muffle newly emitted player sounds with a temporary item

Use the existing interact command to wrap in an in-reach cloak once. Give it a provisional ten simulation seconds, quarter-amplitude source gain and 28-step onset/release fades. Apply it to player footsteps, claps and hums before injection; leave distant stone impacts, world/creature sources and already propagating fields untouched. It reduces the player's own illumination as well as audibility. Do not change hearing thresholds or grant an AI invisibility flag.

Keep item timing and use in the complete player state and version-5 room checkpoint. Pause/backpressure does not consume time. The safe rehearsal shares the quiet-room map and supplies an ordinary content-bound exit replay. This establishes the item for future chapter-six integration without claiming a finished chapter. [Behavior and evidence](CLOAK.md).

## D44 — Retain a verified complete build for offline play

Generate one stable-URL service worker from the built asset hashes and source fingerprint. Include the build record needed by room startup. Verify responses before installation completes, namespace caches by installation origin/path, and use the normal waiting lifecycle so a release cannot replace a running game's assets. The version digest includes emitted asset hashes as well as source identity, so different outputs from identical source files cannot overwrite an active cache. Keep old caches through failed updates; delete only that installation's superseded versions after activation.

Display readiness based on complete retained entries, not on registration alone. Missing entries may be refilled only from the same verified build; unavailable storage must leave online play functional. Enable this in the complete production build, excluding development and standalone diagnostics. Root/nested offline play, update failures, storage denial, eviction and multi-tab transitions run in real local Chromium with synthetic deployment faults. [Implementation and scope](OFFLINE.md). Physical phone and hosting-embed verification remain required.

## D45 — Insert a stationary passive bell without multiplying field energy

Use the measured 2×2 metal cavity with a four-cell neck for the portable bell candidate. Keep its existing material coefficients and ordinary finite impact waveform. Do not replenish the free ring with repeated sources. Treat installation as an explicit instantaneous material change at a completed simulation tick: preserve pressure in metal, preserve face momentum as density rises, and absorb the former field in newly rigid cells/faces. Apply the same linear projection to every sound component and retain the remaining field and clock.

Restrict insertion to air outside the halo. Validate collision and reserved source cells before installing the matching acoustic snapshot/map. This is a dissipative insertion approximation, not simulated mechanical motion; its instantaneous quadratic energy bound does not assert the lossy solver has a conserved invariant. Removal needs a separate model and is not an inverse insertion. Inventory consumption must follow successful installation. [Physical model, tests and outstanding gameplay work](HAND_BELL.md).

Use the existing hold/release command for the carried bell, with cancellation leaving it carried and blocked reach causing no placement. The first placement emits one ordinary stone-impact burst. The object remains placed until restart; pickup is not implemented by reversing its dissipative insertion. Version 6 records held/placed ownership and the placement step alongside the active ordinary pulse. Install projected state into resident GPU resources, retaining display objects and the sample clock. The safe rehearsal precedes a moving-creature decoy challenge and the campaign introduction.

## D46 — Author campaign mechanisms as validated data

Allow chapters to declare the existing glass/door definitions, a physical rattle sensor, carried-bell ownership and optional positions for displaying door feedback. Validate materials, IDs, actor clearance, halo boundaries and the sixteen-sensor limit before exposing the world. A feedback position changes where the existing needle is visible; it does not change the actual pressure sensor or decision rule. Continue using the shared room transaction and complete-world checkpoint for actors, fields, mechanisms and items.

Keep unfinished authored chapters behind an explicit draft loader, separate from the progression index and persistent Continue record. Measure a changed enclosure using ordinary sources before borrowing a successful prototype's claim. The first chapter-seven chamber preserves failed late departure and detuned/silent controls, and its early departure remains a draft solution rather than full chapter acceptance. [Layout, evidence and outstanding work](CHAPTER7.md).


## D47 — Caption received sound without exposing hidden events

Use the existing source-class pressure at the player's two ears to describe sound groups. Accept no creature position, mode, emitter location or mechanism state. Require nonzero total energy and a sufficient class contribution before naming it; retain a mixed description when constructive combination is audible to the display but no individual class qualifies. Describe unequal ear energy as louder left/right rather than claiming a geometric bearing. Keep display thresholds separate from physics/hearing and document their provisional nature.

Make captions optional and independent of output volume, with bounded text and simulation-time persistence. Clear presentation history on suspension/reset and keep it outside physical saves. Upgrade the comfort record to version 2 with strict, nonwriting version-1 migration and preservation of future versions. Specific sound/tell naming and human accessibility verification remain open; a source event alone is insufficient evidence that the player has heard it. [Behavior and limits](CAPTIONS.md).

## D48 — Expose faint received light at presentation time

Use one bounded, monotonic exposure curve after the existing linear reveal history. For total stored light `s`, map `t=min(s,1)` to `sqrt(16*t/(1+15*t))` and scale the palette mixture uniformly. This keeps zero black, preserves class proportions and leaves cancellation, acoustic state, source amplitudes, hearing and mechanism thresholds unchanged. Existing comfort settings apply afterward. The constants are a visual authoring choice, not a physical model or changed detector threshold.

The corner-filter measurements put useful deep-hum reveal near 0.0035, almost invisible under direct display and surface multiplication. Actual GPU output checks cover weak signals, cancellation, mixing and persistence on both APIs; ordinary game captures and opening routes are reviewed separately. The visual curve changes apparent fading, while stored decay stays unchanged. Finished art, fresh-player comprehension and current real-phone validation remain open. [Mapping and evidence](REVEAL_EXPOSURE.md).
