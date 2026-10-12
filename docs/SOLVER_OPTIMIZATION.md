# Solver optimization investigation — 2026-10-11


**Measured outcome:** all six standard trials passed the unchanged bare-solver budget. The physical Galaxy S23 FE uses `temporal` WebGL2 (73.2–74.7 batches/s, p95 14.4–15.4 ms); iPhone 15 uses `packed` WebGPU (72.5–72.8 batches/s, p95 16 ms). Full-game 60 fps and the complete representative-device class remain unverified. Detailed candidate failures and audited sustained results follow.

The user authorized optimization to meet the unchanged phone target, without reducing physics or gameplay. The [baseline results](PERFORMANCE_RESULTS.md) remain preserved. This work changes only the isolated preflight solver; the full materials/PML/source/sensor/render/audio/game pipeline is still required before game-performance acceptance.

## Candidate 1: fused update with scalar component planes

The `fused` kernel retains the 704 × 576 physical grid, three independent sound components, Float32 state, Courant number, fourteen acoustic substeps per batch, rigid boundaries, and all pressure/x-velocity/y-velocity outputs. No step or component is dropped. The CPU oracle and its tolerance remain unchanged.

For each physical cell, let `right`, `down`, `left`, and `up` be the four **updated** face velocities. Each can be recomputed from the old pressure and the corresponding old face velocity. The pressure update remains `p' = p - lambda * ((right - left) + (down - up))`, with zero exterior faces. Writing `right`, `down`, and `p'` together removes the global velocity/pressure pass boundary. All reads come from the old ping-pong state; no invocation reads another invocation's output. The next acoustic substep still starts in a new pass.

Storage uses three scalar planes placed side by side, with independent boundary checks within each physical width. It removes the unused fourth colour lane. Packing/unpacking occurs only at initial upload and final readback, outside measured batches. This is a storage transformation, not a wider physical room or merged source colours.

| Three-component quantity | Original | Fused candidate |
| --- | ---: | ---: |
| Acoustic steps per batch | 14 | 14 |
| GPU passes per batch | 28 | 14 |
| Persistent field storage | 38,928,384 B | 29,196,288 B |
| Nominal logical bytes per physical cell-step | 208 | 144 |

Traffic counts nine scalar reads and three writes per component for the fused interior. It is not measured DRAM bandwidth. Extra recomputation and different GPU scheduling can offset savings; only device measurements decide whether the candidate helps. WebGL2 uses three R32F render targets; WebGPU uses six scalar storage-buffer bindings. Shader floating-point contraction may differ across devices, so equivalence must be measured rather than assumed bit-for-bit universally.

## Validation and reproduction

The selectable original `baseline` remains the default. Choose `--kernel=fused` in either the local/Colab runner or Sauce phone runner, or use the developer page's Kernel selector. Reports record the kernel, physical dimensions, actual storage layout and pass count. The fixture now checks **1,008 acoustic steps on an odd 19 × 13 grid** against the independent Float32 oracle before any timed case, retaining the `1e-4` tolerance. This is stronger exploratory coverage, not the complete R1/physics suite.

```powershell
npm run bench:build
node tools/perf-preflight/run.mjs --quick --kernel=fused --out=artifacts/perf-preflight/fused-local.json
pwsh -NoProfile -File tools/sauce/run-phone.ps1 --device=Samsung_Galaxy_S23_FE_free --quick --kernel=fused --backends=webgl2 --components=3 --out=artifacts/perf-preflight/fused-android-quick.json
pwsh -NoProfile -File tools/sauce/run-phone.ps1 --device=iPhone_15_free --quick --kernel=fused --components=3 --out=artifacts/perf-preflight/fused-iphone-quick.json
```

Use `--standard` in place of `--quick` for the unchanged three 10-second warm-ups and 60-second measured trials. Run one phone session at a time. Preserve failures and cleanup, and compare completion p95 and completed batch throughput, not streamed video. A quick improvement is not sustained acceptance.

Local first-candidate software checks (SwiftShader WebGPU and Microsoft Basic Render Driver WebGL2) completed all four API/component cases with **zero oracle error after 1,008 steps**, finite/nonzero full-grid states, and empty browser console/page/network audits. Report: ignored `artifacts/perf-preflight/fused-first-local.json`, built from the development working tree. This proves local execution only.

The Samsung Xclipse renderer is now recognized by the hardware classifier. Earlier `software: null` reports are preserved unchanged. The original two-pass implementation remains available for comparisons with the longer validation sequence.

### Candidate 1 phone diagnostics

Clean source `8507ceb` was tested on the same trial phone models. Numerical checks passed and owned-session cleanup was confirmed. These are **quick diagnostics only**, not sustained acceptance:

| Phone / API | Batches/s | Completion p95 | GPU p95 |
| --- | ---: | ---: | ---: |
| Galaxy S23 FE / WebGL2 | 56.2 | 21 ms | Unavailable |
| iPhone 15 / WebGPU | 72.6 | 18 ms | 15.136 ms |
| iPhone 15 / WebGL2 | 59.8 | 23 ms | Unavailable |

All three missed at least one part of the unchanged bare-budget criterion. Reports are retained under ignored `artifacts/perf-preflight/fused-android-quick.json` and `fused-iphone-quick.json`. The improvement warrants further work, not a 60 fps claim.

## Candidate 2: two-substep temporal blocking

The `temporal` selection performs **two consecutive original staggered updates per pass**, seven passes per batch. It keeps the candidate-1 scalar planes and all fourteen substeps; this does not double the timestep. State at the first substep is explicitly computed and used to compute the second.

WebGPU uses an 8 × 8 output tile with a two-cell halo: load a 12 × 12 tile of old p/v into workgroup memory, synchronize, compute the inner 10 × 10 first-step state, synchronize, then compute the central 8 × 8 second-step state. Invalid physical cells are zero-filled, exterior face velocities remain zero, and halos never cross component boundaries. All invocations reach both barriers, including partial workgroups on odd grid sizes. Two `array<vec3f, 144>` workgroup arrays occupy 4,608 bytes. The nominal interior global-buffer traffic is 19.5 bytes per component/cell/substep; this excludes workgroup memory traffic and differs from counting shader arithmetic.

WebGL2 has no workgroup memory. Its fragment program recomputes the first-step center and neighbor states from float textures, then produces the second-step p/v in three R32F outputs. This trades extra arithmetic and cached texture fetches for fewer framebuffer transitions and full-field writes. A conservative source-level count is 45 scalar fetches plus three writes per two-step component update, before compiler common-expression elimination and caches. It must be measured independently from WebGPU.

The second candidate passed local software execution with zero error on both smooth and fixed broadband 1,008-step fixtures across both APIs and component counts. The current validation uses broadband initial pressure/velocity at 19 × 13 cells and the same `1e-4` tolerance. Full-grid finite/nonzero readbacks and browser audits passed. Reports: ignored `temporal-first-local.json` and `temporal-broadband-local.json` under `artifacts/perf-preflight/`.

Future production integration must evaluate sources, material/PML terms and sensors at **each** original substep, including the intermediate state inside a temporally blocked pass. Batching is not permission to halve source/sensor frequency or alter gameplay timing. Those features remain unimplemented in this bare preflight and are still mandatory before release.

### Candidate 2 phone diagnostics

Clean source `211b220` passed broadband numerical validation and cleanup on both phones. Android WebGL2 reached **63.6 batches/s, p95 16.5 ms** in quick mode. iPhone regressed: WebGPU **50.9 batches/s, p95 20 ms** (GPU p95 18.290 ms), WebGL2 **41.0 batches/s, p95 27 ms**. These results are retained as `temporal-android-quick.json` and `temporal-iphone-quick.json`. A quick Android pass does not compensate for iPhone failure or establish sustained phone acceptance.

## Candidate 3: larger compute tile and packed WebGL state

The `temporal-packed` selection still performs two original substeps per pass. WebGPU increases the output tile to **16 × 16**, loading a 20 × 20 halo tile and computing an 18 × 18 intermediate region. This reduces redundant halo computation and workgroup count; shared storage is 12,800 bytes. Scalar persistent state is unchanged. Interior global-buffer traffic is 15.375 bytes per component/cell/substep, excluding shared-memory accesses.

WebGL2 instead packs each component's **p, vx, vy, zero** into one RGBA32F texel, with a single render target. It still retains three distinct component planes. Two textures replace the six scalar textures, with 38,928,384 bytes of persistent state: more than candidate 2, equal to the original three-colour baseline. The two-substep stencil recomputes intermediate neighbors from those vectors. Its upper source-level traffic count is 25 RGBA fetches plus one RGBA write per two-step component update, before compiler elimination and caching. The purpose is fewer texture instructions and render-target transitions, not an assumed reduction in DRAM traffic.

Both candidate-3 APIs and component counts passed the local broadband 1,008-step comparison with **zero error**, finite/nonzero full-grid state and empty browser audits (`temporal-packed-local.json`). A field-vector packing round-trip check supplements the scalar-plane layout test.

### Candidate 3 phone diagnostics

At clean source `0ca16ad`, Android WebGL2 reached **61.2 batches/s but p95 17.7 ms**, so it failed the combined criterion. iPhone WebGPU reached **41.9 batches/s, p95 25 ms** (GPU p95 22.388 ms); WebGL2 reached **41.7 batches/s, p95 25 ms**. Numerical checks and cleanup passed. The larger shared-memory tile was not beneficial on this iPhone. These failed diagnostics remain in `temporal-packed-android-quick.json` and `temporal-packed-iphone-quick.json`; no sustained pass is claimed.

## Candidate 4: one-step packing and shader specialization

The `packed` selection returns to one full original substep per pass (fourteen passes). WebGPU retains scalar planes and fused p/v updates, using **64 × 4 invocations per workgroup**, contiguous along each component row, with no workgroup-memory barriers. WebGL2 uses the candidate-3 p/vx/vy/zero texture layout but computes one step per fragment instead of recomputing a two-step neighborhood.

Optimized WebGL shaders now specialize the fixed physical grid and Float32 Courant number at compilation. Component-plane coordinates use at most two integer comparisons/subtractions instead of integer modulo by a uniform width. The baseline retains its original uniforms. These changes preserve the grid, boundary conditions and arithmetic update; earlier candidate timings refer to their older source revisions, before this specialization.

The packed one-step WebGL source performs five vector texture fetches and one vector write per component/substep before cache/compiler effects. WebGPU's nominal global traffic remains the fused candidate's 48 bytes per component/substep. All four packed local cases passed the broadband 1,008-step oracle with zero error and empty browser audits (`packed-local.json`).


### Candidate 4 phone diagnostics

At clean source `fc5cb29`, iPhone 15 WebGPU reached **88.6 batches/s, completion p95 13 ms, GPU p95 11.425 ms** in quick mode. Its WebGL2 path reached **55.8 batches/s, p95 24 ms**. Android WebGL2 reached **37.9 batches/s, p95 33.2 ms**. All numerical checks and session cleanup passed. Reports: `packed-iphone-quick.json` and `packed-android-quick.json` under ignored `artifacts/perf-preflight/`.

The 64-by-4 WebGPU workgroup is the strongest iPhone candidate so far. Android favors the scalar two-substep WebGL layout instead. These are backend-specific scheduling/storage choices with the same physical update, not different phone gameplay or physics targets. Sustained results are recorded below; quick results alone do not qualify either phone.


### iPhone sustained result

The `packed` WebGPU kernel at clean source `fc5cb29ecaa6841effd421eaca92874b72a28c45` passed **all three standard trials** on the physical iPhone 15: each has a 10-second warm-up and at least 60 measured seconds. The original full-grid, three-component, fourteen-substep workload and unchanged acceptance limits apply.

| Run | Completed batches/s | Completion p95 | GPU timestamp p95 | Bare budget |
| --- | ---: | ---: | ---: | --- |
| 1 | 72.530 | 16 ms | 14.193 ms | Pass |
| 2 | 72.583 | 16 ms | 14.147 ms | Pass |
| 3 | 72.833 | 16 ms | 14.120 ms | Pass |

Retained report: `artifacts/perf-preflight/packed-iphone-webgpu-standard.json`; SHA-256 `7f810281c3276b95ef37a8095705a77afbde37e09c8f8a292d445d85707adb0c`. The independent read-only audit recomputed throughput and nearest-rank completion p95 from every raw sample, checked 14 steps per batch, clean build provenance, numerical validation, finite/nonzero final states, visible secure context and confirmed owned-session cleanup.

This is the first sustained phone **bare-solver** pass. It does not include production PML, materials, live sources, sensor delivery, rendering, audio or gameplay. The small completion-latency margin is not a reservation of enough time for those features, and this one model does not qualify all current midrange iPhones.


## Candidate 5: discard overwritten WebGL destinations

The next optimized WebGL revision calls `invalidateFramebuffer` on destination color attachments immediately before a full-field draw. All destination texels are overwritten, blending/depth/stencil/scissor are disabled, and the ping-pong source is distinct. No input or newly computed output is discarded. The original baseline is unchanged. Reports explicitly record `discardOverwrittenDestination`.

This tests whether avoiding preservation of dead attachment contents helps the mobile driver. It is motivated by [MDN's WebGL framebuffer advice](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices#use_invalidateframebuffer); a speedup is an experiment, not guaranteed by the API.

The preceding Android temporal quick test with shader specialization at `fc5cb29` reached only **52.7 batches/s, p95 20.6 ms** (`temporal-specialized-android-quick.json`), despite passing numerical checks and cleanup. Specialization did not establish an improvement over the earlier temporal result; device/session variation is also uncontrolled. It remains a failed measurement, not a sustained pass.

Candidate 5 local WebGL checks passed for both scalar and three-component states on `temporal` and `packed`: zero broadband oracle error after 1,008 steps, finite/nonzero full-grid state and empty browser audits. These ran on Microsoft Basic Render Driver (software), not phone hardware. Reports: `temporal-discard-local.json` and `packed-discard-local.json`. Lint, strict TypeScript and all 77 unit tests passed.


## Candidate 6: bounded asynchronous completion polling

Optimized WebGL kernels use `scheduler.postTask` with a **minimum 1 ms delay** and `user-visible` priority when available. Unsupported browsers and the original baseline retain the previous timer path. This avoids the [HTML nested-timer 4 ms minimum](https://html.spec.whatwg.org/multipage/timers-and-user-prompts.html#timers) without busy-waiting, blocking the main thread or accumulating unbounded GPU work. [The scheduling specification](https://wicg.github.io/scheduling-apis/#dom-schedulerposttaskoptions-delay) defines the delayed task; actual execution can still be later.

The same `fenceSync`/`clientWaitSync` success condition proves completion, one batch remains in flight, and completion time still includes submission, GPU execution and scheduling. No estimated or subtracted overhead is used in acceptance. This is host synchronization optimization, not evidence of faster GPU arithmetic. Metadata distinguishes the polling method, so these results cannot be attributed solely to shader changes. Full-game input/audio responsiveness and power consumption remain to be measured.


The discard-only Android diagnostic at clean source `01429cf` reached **63.0 batches/s, p95 16.9 ms**: throughput passed but the unchanged latency limit failed (`temporal-discard-android-quick.json`). Broadband relative error was approximately `2.0e-6`, below the unchanged `1e-4` threshold; cleanup was confirmed. This single quick run does not isolate a causal speedup from session/device variation.

The scheduler revision passed strict TypeScript/lint and both local WebGL component cases with zero broadband oracle error and empty browser audits (`temporal-scheduled-local.json`, software renderer). Its subsequent sustained phone result is recorded below; no pass is inferred merely from the new polling API.


The first candidate-6 Android standard allocation failed **before any benchmark ran**: Sauce selected Chrome 156.0.8078 but its Appium image had no compatible ChromeDriver. The retained failure is `temporal-scheduled-android-standard.json`; it contains no case measurements. The runner received no session identifier, so it could not target deletion. A read-only provider job reconciliation confirmed that exact attempt ended with status `error` and that inspected recent jobs were all ended before retrying. No device/browser settings, account waiver or subscription were changed. A fresh attempt uses a distinct output filename. This infrastructure failure is not a solver performance failure or pass.


### Android sustained result

The `temporal` WebGL2 kernel at clean source `44795ca61f8fab35e4276eebd78a0f78272c15c1` passed **all three standard trials** on the physical Galaxy S23 FE (SM-S711B, Android 16, Chrome 155, Samsung Xclipse 920 through ANGLE/Vulkan). Each trial has a 10-second warm-up and at least 60 measured seconds. Shader specialization, destination invalidation and minimum-1-ms scheduler polling are explicitly reported. GPU timer queries were unavailable, so GPU-only timing remains null.

| Run | Completed batches/s | Completion p95 | Bare budget |
| --- | ---: | ---: | --- |
| 1 | 74.723 | 15.4 ms | Pass |
| 2 | 73.420 | 14.4 ms | Pass |
| 3 | 73.220 | 14.6 ms | Pass |

Retained report: `artifacts/perf-preflight/temporal-scheduled-android-standard-retry.json`; SHA-256 `fae6413c66aca861f97b369382450abd7d0ebea76fca6160ba19565067dba9ed`. The independent read-only audit recomputed every raw-sample completion p95 and trial throughput, checked standard durations, dimensions, step counts, clean build provenance, visibility, finite/nonzero state and confirmed session cleanup. Broadband numerical relative error was `1.996620977816284e-6`, within the unchanged `1e-4` tolerance.

### Outcome and reproduction

Both tested phones now meet the unchanged **bare-solver** 60-batch/s and p95 <=16.7-ms criterion in three sustained trials each. Baseline Android was 27.6–28.7 batches/s and baseline iPhone WebGPU 46.5–47.8; the optimized measured ranges are 73.2–74.7 and 72.5–72.8 respectively. These are completed simulation batches, not displayed game FPS. No result qualifies the iPhone WebGL fallback, an untested Android WebGPU path, all current midrange phones, or representative PCs.

The iPhone source remains `fc5cb29` for its measured report; later changes are Android/WebGL-only. Current WebGPU implementation, shared shader, model and packing source hashes match that report exactly. The Android report is from `44795ca`. Keep those provenance distinctions when reproducing or comparing. Default `baseline` remains an experimental control; no unmeasured production solver selection is introduced.

```powershell
npm run bench:build
pwsh -NoProfile -File tools/sauce/run-phone.ps1 --device=iPhone_15_free --standard --kernel=packed --backends=webgpu --components=3 --out=artifacts/perf-preflight/iphone-reproduction.json
# Wait for the preceding session to finish and confirm cleanup before starting the next.
pwsh -NoProfile -File tools/sauce/run-phone.ps1 --device=Samsung_Galaxy_S23_FE_free --standard --kernel=temporal --backends=webgl2 --components=3 --out=artifacts/perf-preflight/android-reproduction.json
```

Reproduction measures the current clean committed build; check out the cited revision to reproduce exact historical bytes. Archive the raw report locally, keep distinct filenames, audit all trials and preserve failures. Source/build fingerprints and hardware identity are mandatory; the provider's device label alone is insufficient.

The complete physics/gameplay workload still needs implementation and measurements. Specifically, preserve material interfaces, absorption/PML, live source injection and per-substep sensor delivery when integrating these kernels; add renderer, audio, controls and gameplay before claiming full-game 60 fps. The remaining 1–2 ms completion margin is too small to assume that all omitted work will fit. No lower phone target or reduced physics/gameplay was adopted.

Final provider reconciliation found all 19 inspected Standing Wave jobs ended and zero active owned jobs. The sanitized local cleanup record is `artifacts/sauce/optimization-job-cleanup.json`; no Colab runtime was allocated during this optimization work.

## Full-solver continuation — 2026-10-12

The historical results above apply to the bare fixture. The full material/absorber/source/sensor solver now exists and passes its current numerical corpus on both tested real phones, but its full-size workload misses the unchanged performance target. Controlled same-allocation sweeps tested six further layouts/dispatch choices without finding an accepted replacement. See [FULL_SOLVER_OPTIMIZATION.md](FULL_SOLVER_OPTIMIZATION.md) for the measured table, exact provenance, timestamp limits and `/bench.html` development. The original bare passes must not be presented as full-game performance.

## Later full-solver and gameplay development

The bare-fixture successes above do not carry over to the complete physical solver. The 2026-10-12 [full-solver record](FULL_SOLVER_OPTIMIZATION.md) includes two additional vector attribution experiments (slower than Android baseline bookends), player CPU/GPU comparisons passing on both phones, and still-failed full-size timing. The [room prototype](ROOM_PROTOTYPE.md) now has physical movement/source integration and real-phone input checks. Its smaller authored map never replaces the 704 × 576 acceptance workload. Three Float32 attribution classes, fourteen substeps and the 60 fps/p95 requirement remain unchanged.
