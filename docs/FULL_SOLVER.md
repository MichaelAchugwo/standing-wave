# Full acoustic GPU integration

Status, 2026-10-11: M1 passed from clean source bebdfdc. Production CPU/WebGPU/WebGL2 physics implementations now exist; M2 hardware, complete performance and recovery acceptance remain open. No playable Listening Room or full-game 60 fps claim is made.

## Preserved contract

Both APIs use the CPU's pre-rounded passive-material/halo coefficients, ordered pressure increments after every original acoustic step, three independent source classes and total-field bilinear sensor samples. Maximum capacity remains 704 x 576, Float32, fourteen 840 Hz updates per 60 Hz batch. The unchanged target is at least 60 completed batches/frames per second and p95 at most 16.7 ms on both phones. See PHYSICS.md for the mathematical contract.

`src/acoustics/gpu/` contains shared coefficient interning and ordered sparse source chains. Coincident additions retain their individual order and Float32 rounding. WebGPU uses one fused dependency stencil per substep and stores px/py only in the absorbing halo. WebGL2 uses Float32 p/vx/vy/px and py textures; its working baseline performs one original update per draw. The larger WebGL state footprint remains an optimization concern. Both paths use bounded one-batch submission, pooled asynchronous sensor readback, real completion and full checkpoint readback. Geometry edits currently restore/modify/re-upload a checkpoint, which is correct but stalls; it is not the final live-edit performance path.

Sensors record updated corner pressures from every source component at every substep. WebGPU uses a step-major history buffer; WebGL stores the same data in extra atlas rows and reads it through a pooled pixel-pack buffer. The host reconstructs the reference Float32 component sum and bilinear sample without time interpolation. Source and halo arithmetic remain active at intermediate steps. Full-state snapshots validate finite values. Context/device loss stops further updates rather than pretending progress; checkpoint recovery integration remains unfinished.

## Reproduction

```
npx vite build --config tools/acoustic-lab/vite.config.ts
node tools/acoustic-lab/run.mjs artifacts/acoustic-lab/gl.json webgl2 single performance
node tools/acoustic-lab/run.mjs artifacts/acoustic-lab/gpu.json webgpu single performance offscreen
```

The final `offscreen` option is an explicit local WebGPU diagnostic. It renders the same fragment workload to a GPU texture but does not establish canvas presentation. Omit it for actual canvas execution. `parity` in place of `performance` runs only the numerical scenes. The runner has a 180-second limit and records errors, source/asset provenance, browser errors and GPU-process crash counters. Passing its execution checks does not mean its performance target passed.

The fixed parity corpus advances three 40 x 32, three-component scenes for exactly 1,000 steps: closed broadband rigid, all materials plus absorbing halo and a geometry edit at step 500, and periodic boundaries. Compare all five state fields at steps 500 and 1,000, and every one of 3,000 sensor samples per scene. Fixed initial peak is 1; maximum allowed relative error stays 0.001. The geometry-edit case includes coincident ordered sources and a source inside the halo. The supplementary scenes do not replace the standard scene with a favorable one.

The performance fixture includes maximum-size field, all passive materials, 32-cell PML, six live sources per substep, four sensors sampled at all fourteen substeps, and a 1920 x 1080 field visualization. It times actual completion through drawing and sensor readback. It excludes audio/gameplay and changing geometry during timed intervals; therefore it cannot independently pass full-game R3/T2. All three source components must remain finite and nonzero after measurement.

## Local evidence and failures

- WebGPU compute-only parity and WebGL2 single-step parity initially matched every field and sensor exactly. Renderer metadata identifies SwiftShader and Microsoft Basic Render Driver respectively: software evidence only.
- Adding actual WebGPU canvas rendering caused `mapAsync` to fail with an external-instance error. It repeated with a minimal fragment shader; GPU process counters stayed at zero crashes. Forcing ANGLE SwiftShader removed the WebGPU adapter entirely. These are retained diagnostic failures, not a proven general browser bug or a phone failure. Dawn's source uses this message for instance shutdown/cancelled callbacks; it alone does not identify the underlying cause: https://dawn.googlesource.com/dawn/+/66155c6b84a055faac0b3d3a24093c72662ed98b/src/dawn/wire/client/Adapter.cpp
- Explicit offscreen WebGPU rendering then passed all three numerical scenes exactly, plus a full-size finite/nonzero state check. Full-size one-batch software timing was 5.32 seconds; WebGL2 canvas execution was 1.64 seconds. These unwarmed single-batch diagnostics are not sustained performance measurements and say nothing about phone throughput.
- Generic two-step WebGL fusion did not return a parity result within three minutes; its owned local process tree was stopped and the timeout retained. The experimental shader remains opt-in via `temporal`, never the default. It must pass correctness and compilation/runtime checks before selection. No physical update was dropped to avoid the regression.

Ignored reports are under `artifacts/acoustic-lab/`, including original failures. The first WebGPU runner failed only its browser audit due to a missing favicon; a data favicon fixed that and the repeated run was clean. Source packing, coefficient identity and ordered-source unit tests bring the suite to 90 tests.

## Physical phones

Build after committing the source, then use the existing encrypted-credential transport:

```
pwsh -NoProfile -File tools/sauce/run-phone.ps1 --workload=full --device=iPhone_15_free --quick --backends=webgpu --kernel=fused --out=artifacts/acoustic-lab/iphone-full-quick.json
pwsh -NoProfile -File tools/sauce/run-phone.ps1 --workload=full --device=Samsung_Galaxy_S23_FE_free --quick --backends=webgl2 --kernel=fused --out=artifacts/acoustic-lab/android-full-quick.json
```

One phone at a time. Full mode forces three source classes, checks the acoustic build manifest and uses actual canvas presentation. Standard mode retains three trials of 10 seconds warm-up plus 60 seconds measurement. Check each `solverBudgetMet`, all parity scenes, source identity, visibility and `cleanup.confirmed`. The historical bare-fixture phone passes do not validate this new workload. Actual full-solver observations follow below.


## First full-solver phone observations and next optimization

After preserving four failed provider attempts, isolated an Appium return-envelope failure: returning progress objects directly could produce HTTP 500, while retrieving the benchmark payload sometimes still worked. Encoding browser return values as JSON strings and parsing them in the host fixed controlled runs on **both** phones. Request phase/command diagnostics and sanitized provider stacks are now retained. The timing/solver code was unchanged by this transport fix. All owned sessions from these attempts were deleted successfully.

Short, non-qualifying full-workload observations (`iphone-full-json-envelope.json`, `android-full-json-envelope.json`):

| Actual device/backend | Completed batches/s | Completion p95 | Maximum state error / fixed CPU peak |
| --- | ---: | ---: | ---: |
| iPhone 15 / Safari / Apple WebGPU | 56.024 | 20 ms | 0.0000128150 |
| Galaxy S23 FE / Chrome / Xclipse 920 WebGL2 | 25.530 | 42.8 ms | 0.0000128150 |

Both passed all three physical 1,000-step parity scenes and actual canvas presentation, with matching build manifests and nonzero finite final fields. Neither met the unchanged budget. These runs had only one second warm-up and two seconds measurement; they are optimization diagnostics, not sustained qualification. The full source/asset hashes in each report identify the development tree separately from the committed baseline.

The next candidate marks an air specialization only when every coefficient in the complete incoming staggered stencil exactly equals its lossless-air value. Material boundaries, damping, the halo and rigid edges retain the general update. This removes redundant coefficient lookups and multiplications by one without changing arithmetic or sources. A unit check verifies the complete stencil conditions, and the GPU corpus remains the acceptance check.

WebGL sensor history now stores actual per-component pressure at each of the four bilinear corners **for every acoustic substep**. After one frame readback, the host performs the CPU reference's exact Float32 component sum and spatial interpolation order. There is no interpolation in time and no omitted sample. This avoids duplicating twelve physical stencils inside each sensor shader invocation, reducing compiled shader complexity. A direct corner-history/CPU test covers rounding and boundary clamping. The two-step stencil now reuses five first-step cells explicitly. The previously timing-out temporal candidate subsequently completed all three local 1,000-step scenes with zero state/sensor error; it remains opt-in pending phone measurements.

`npm run acoustic:build` and `npm run test:gpu` now produce a two-entry R1/R2 numerical ledger; the cumulative verifier imports it. WebGPU local validation explicitly uses offscreen rendering, while phone runs always use actual canvas rendering. This does not close R3 or phone gameplay acceptance.


### Further diagnostic candidates

Sparse source heads now reuse their storage and upload only changed locations, including clearing moved/stopped sources. Both APIs record corner pressures and reconstruct samples with the same Float32 sum/interpolation. Unit tests cover moving/removal updates and both scalar/RGBA readback layouts. The parity corpus now also moves coincident sources and switches the halo source on/off, so stale source heads cannot be hidden by a stationary fixture.

The iPhone diagnostic improved to **62.438 batches/s**, but **18 ms p95** still fails the unchanged latency limit (`iphone-full-pooled-corners.json`). The air-only specialization by itself did not improve its earlier short result. Generic temporal WebGL measured 24.799 batches/s / 45.2 ms p95; a compact halo layout using unused interior texture lanes was slower still. That compact representation passes numerical tests but is **disabled by default**, with its reports retained. Do not select it merely because it saves memory.

A further WebGL candidate uses separate air and general-material draws, with masks derived from the complete one/two-step coefficient dependency stencil. Every output cell is covered exactly once, and every original source and sensor substep remains present. Both ordinary and temporal paths pass local parity, including moving/stopped sources. Immutable, unused interior split-memory values are restored from the checkpoint; only halo split memory evolves physically. The short partitioned Android run with the phone rendering tier still failed: 23.956 batches/s / 46.1 ms p95. This is not an accepted performance improvement.

Rendering-only tiers are explicit: `--quality=desktop` keeps 1920 x 1080; `--quality=phone` draws 540 x 960 in portrait or 960 x 540 in landscape. Only the output pixel count changes; field dimensions, coefficients, source classes, timestep, sensors and gameplay requirements remain identical. The report records the tier, render dimensions, viewport and pixel ratio. This implements the planned rendering-quality control, not permission to reduce phone physics or the 60 fps target. Default benchmark quality remains desktop for comparison with existing reports.

All cited runs are short diagnostics. Neither phone has yet passed sustained full-solver qualification. No gameplay milestone or full-release gate is declared complete.

The ordinary single-step path remains the default. Use `--kernel=partitioned` only to reproduce the separate-air temporal experiment; it is opt-in because it did not improve measured Android throughput. `--kernel=temporal` selects generic two-step fusion. Compact halo storage is also disabled by default.

### Tick integration and host timing

`AcousticTicks` connects the solver to the existing integer gameplay clock. It submits exactly fourteen ordered source steps, allows only one outstanding tick, and advances the gameplay clock only after validating the completed backend interval and all substep sensor samples. It copies commands and sensor packets, pauses at a coherent completed boundary, and never converts wall-clock delay into omitted updates or background catch-up. Failed or incomplete output requires restoring a valid checkpoint; automatic device recovery and browser lifecycle wiring remain unfinished. The maximum-size lab now runs through this coordinator. Four focused tests cover delayed completion, overlap, pause/resume, corrupt packets, checkpoint alignment, clock disagreement and command ownership; the unit suite now has 98 tests.

Both backends expose host-clock submission, completion-wait and sensor-decode phases. Raw phases are retained per measured batch. Submission can include driver stalls; completion can include GPU execution, transfers and browser scheduling. These values are **not** GPU-only simulation/render timings, and no phase is subtracted from the acceptance measurement. Performance samples include the coordinator's extra work.

Additional short phone-tier diagnostics, with all numerical scenes passing and owned-session cleanup confirmed:

| Report | Completed batches/s | Completion p95 | Budget |
| --- | ---: | ---: | --- |
| `iphone-full-phone-tier-3cdbe49.json` (clean 3cdbe49) | 64.339 | 17 ms | Failed |
| `android-full-host-phases.json` (fingerprinted timing development build, before tick coordinator) | 27.224 | 38.8 ms | Failed |

Android mean host phases were 0.416 ms submission, 34.502 ms completion wait and 1.087 ms sensor decode. Command preparation is a small part of the measured cost; the wait cannot by itself distinguish shader execution from transfers or scheduling. The raw Android report SHA-256 is `d6d20dd96976a9c6d81b51a616fe1c5dde55d2ab621b761603977096b8123381`. These remain one-second warm-up/two-second observations, not thermal or sustained qualification. Neither result passes the unchanged combined criterion.

### Clean cumulative verification

At clean commit `3cdbe49249d1a575ec02ba59a3389ff5656c22b3`, `npm ci` followed by `npm run verify -- --milestone=M2` passed F1–F6, P1–P6, local software R1/R2 and U1/U2. **M2 scope and full release remain incomplete** because R3 has no accepted implementation result. This does not claim target-PC coverage, automatic recovery or gameplay. Report: `artifacts/clean-m2-3cdbe49/artifacts/verification/2026-10-12T00-06-49.125Z/report.json`, SHA-256 `17e258d5b6cea7b24cb9a188762cee40d5a53e45d05b2fa64b967ad7db2f6d0f`. The later timing/coordinator edits are separate from this clean evidence.

After the coordinator edits, lint, typecheck and all 98 unit tests passed. Both local GPU paths again passed every 1,000-step scene with zero observed state/sensor error, then completed maximum-grid batches through the coordinator with finite nonzero fields. Reports: `tick-integrated-webgpu-retry.json` and `tick-integrated-webgl2.json` under `artifacts/acoustic-lab/`. WebGPU uses the disclosed offscreen software path. An earlier attempt collided with the clean verifier's occupied port 4176 and is retained separately; reran only after that owned verifier finished. These checks validate integration, not real-time software performance or phone acceptance.

The committed coordinator build `315b576ab5daec3ab6d77bd386eb42aa2d3825bf` then passed real iPhone canvas parity and full-size execution: **62.906 batches/s, 18 ms p95**, still a failed short budget diagnostic. Source fingerprint `e248a3070750ed783c7fa3b243b35e973f9fd2dc21cf232460cf756e0e5f4c83`; asset fingerprint `b39a502f63497c0ef1cf8b4ae496befe004607e69b1481218a79d3d0a50c4014`. Report `iphone-tick-315b576.json` SHA-256 `2026f3ca611451b3f68213a042692359658ac3fad21c16dc7fddc4b37e969f94`. Cleanup was confirmed.

The matching Android attempt failed before executing the workload: the provider could not find a ChromeDriver for installed Chrome `156.0.8078` on the allocated phone. Retain `android-tick-315b576.json` as infrastructure failure, with no numerical/performance result. The runner received no session identifier and correctly left cleanup unconfirmed; a separate authenticated [RDC jobs inventory](https://docs.saucelabs.com/dev/api/rdc/) subsequently found this job ended in error and **zero active owned jobs** across 15 full-solver attempts. Sanitized inventory is retained under `artifacts/sauce/full-solver-job-cleanup.json`; no account secrets or session IDs are committed. The pinned `appium3-2026-10` image is listed by the [provider version documentation](https://docs.saucelabs.com/mobile-apps/automated-testing/appium/appium-versions/); no unsupported automatic-download capability or browser downgrade was substituted.

One bounded retry with identical requested device/capabilities succeeded. Clean `315b576` passed Android canvas parity and complete maximum-grid tick execution, but remained over budget at **22.768 batches/s / 47.8 ms p95**. The returned reduced user agent reported Chrome **134**, unlike the previous successful allocation's Chrome 155 and the failed allocation's Chrome 156 error. No browser override was requested. Do not attribute the timing difference to the coordinator or compare these as a controlled optimization experiment. Report `android-tick-315b576-retry.json` SHA-256 `5077f4fbc1250e8943aa11faea2f55bb30ec771a545e8b805b461685783808f8`; same source/asset fingerprints as the iPhone committed build. Mean submission/wait/decode phases: 0.720 / 40.491 / 1.374 ms. Deletion was confirmed, and a final sanitized inventory (`artifacts/sauce/full-solver-final-job-cleanup.json`) found all 16 owned full-solver jobs ended, zero active. Both phones now have numerical and execution evidence for the tick coordinator; neither has accepted full-workload performance.

## 2026-10-12 continuation

See [full-solver optimization results](FULL_SOLVER_OPTIMIZATION.md) for the controlled real-phone sweeps, experimental layouts, timestamp overlap measurements, `/bench.html`, validation and cleanup recovery. The default solver remains unchanged because no candidate qualified. The 103-unit/nine-browser development checks are distinct from the earlier clean `3cdbe49` evidence above; a later clean cumulative result is recorded below when available.

### Clean verification of the optimization/tooling revision

After `npm ci`, clean commit `bbdef2df15b6f4aab0380a089404b4cee6f73448` completed `npm run verify -- --milestone=M2`. All 16 implemented gates passed: F1–F6, P1–P6, local software R1/R2 and U1/U2. This includes 103 unit tests and nine browser tests. Report: `artifacts/verification/2026-10-12T09-52-20.672Z/report.json`, SHA-256 `55ad78e938b5b66e52be737e1f9490d3e5ff944de5a795e56dd6c0fb1085a963`. Input fingerprint: `b2df0385463503262a218f7bd1c8f979ff5b24d5e2594f1027e021a6bf11c0e3`. The working tree stayed unchanged throughout the run.

The verifier exits 1 with M2 scope incomplete because R3 has no accepted target-performance result; all 13 unimplemented release gates remain visible. This clean local result does not relabel the preceding dirty-tree physical phone measurements or establish hardware performance, recovery or gameplay. Subsequent changes only add this evidence to documentation.

### Player and vector development after that clean revision

The new shared player pipeline generates moving physical sources and commits only with completed sensor blocks. It has a 56-tick CPU/GPU comparison on every lab parity path, supplementing the three original 1,000-step scenes. Both real phones passed this additional comparison (including both APIs on iPhone). The opt-in WebGL vector attribution kernels preserve all state but were slower in two controlled Android sweeps; default `fused` remains unchanged. Latest full-size diagnostics still fail: iPhone WebGPU 67.031/s, p95 17 ms; Android 26.850/s, p95 39.4 ms. See [exact reports](FULL_SOLVER_OPTIMIZATION.md).

The [developer room](ROOM_PROTOTYPE.md) supports partial PC/touch gameplay on a smaller authored map with the same physical cell size and update rate. It supplies no full-size performance or full-game claim. Development lint, typecheck, 109 unit tests and ten browser tests passed. These later changes are separate from the clean cumulative report above.

### Moving ears, audio and further candidates — 2026-10-12

Sensor delivery now supports a validated Float32 position for every substep; the CPU/GPU player fixture uses moving ears. Original parity scenes and the moving-player fixture pass on the new Android lean and iPhone rows2 controlled sweeps. All full-size budgets fail: candidate Android 23.949 ticks/s / 47.9 ms p95; candidate iPhone 62.843 / 18 ms. Full physics, 704 × 576 domain, three classes and fourteen steps remain unchanged; defaults are not promoted. [Exact numerical/performance evidence](FULL_SOLVER_OPTIMIZATION.md).

The authored room adds field-derived stereo audio, throwing/pickup/hiding, pressure-driven rattle feedback, visual persistence and an ordinary exit/solution replay. Corrected real-phone builds pass ten audio/interaction checks on both platforms, with remaining underruns and a preserved failed iPhone resume attempt. [Audio/gameplay evidence](AUDIO_GAMEPLAY.md) separates this small-room behavior from maximum-size performance. Development lint/typecheck, 117 unit tests and production build pass; final local Chrome startup is blocked before app execution. No new clean milestone acceptance is claimed.


### World-side attribution sensors — 2026-10-14

Completed sensor blocks now optionally carry all source-class pressures in addition to the original total-pressure values. CPU gameplay and both full GPU backends provide this data; legacy synthetic test backends may omit it, but the monster world adapter rejects missing three-class data. GPU decoding reuses existing per-class corner history and the existing readback, with no new stencil/pass. Independently interpolated class samples preserve their own Float32 rounding; total interpolation remains sum-first and unchanged.

The parity suite now checks every attributed sample in its original 1,000-step scenes and adds a 96-tick moving-ear listener/receipt/restore comparison. Both local software APIs measured zero sample differences and matching listener decisions. This verifies data delivery and the isolated world listener, not monster locomotion, campaign collision or target performance. Exact reports, preserved startup failure and fingerprint are in [MONSTER.md](MONSTER.md). No new phone/Colab or clean milestone result is claimed. The ordinary CPU Listening Room replay still has its previous full-state hash in two fresh processes.

### Independent complete decoy worlds — 2026-10-14

Subsequent source checks: the original three 1,000-step numerical scenes now include repeating drips and continuous machinery. CPU injection and the GPU ambient wrapper independently receive the same schedule, including the midpoint restore. All total/class sensors and fields pass locally on WebGPU/WebGL2; exact evidence and unchanged physical constraints are recorded in [AMBIENT.md](AMBIENT.md). This is software numerical evidence, not masking or target performance acceptance.

Development after `ee3857c` extends parity with the complete Chapter 3 solution: player motion, physical actor contact, stone flight/impact, moving monster sources/ears, perception and ordinary exit. Each backend's own samples drive its own brain and movement. All 4,046 substeps, 20,230 total and 60,690 attributed sensor values are compared, along with final five-field state. Both local software APIs complete with one impact, no hunts/captures, matching decisions and zero body-position difference. Maximum sensor/class error is 1.29011e-8 of the fixed CPU peak; maximum final-field error is 6.07763e-8. The 0.001 limit remains unchanged.

The original scenes and player/listener comparisons still pass. WebGPU uses offscreen rendering because the separate Windows canvas failure persists. This adds full encounter numerical evidence, not real-phone presentation, subjective audio, full campaign acceptance or performance. [Reports, fingerprints and caveats](DECOYS.md).

### Live geometry transactions — 2026-10-14

Both GPU backends now open stone/glass cells by replacing coefficient resources while retaining all five resident state fields, sensor clocks and reveal resources. Region layouts rebuild coefficient coverage and invalidate cached source rectangles. [GLASS](GLASS.md) documents the pressure-only mechanism, transaction/restore semantics, failures and exact evidence. Independent ordinary-player worlds break and cross using each backend's own samples; all sixteen layouts pass numerical checks. The complete local corpus, including Chapter 3, also passes on both software backends. No authored-room integration or new target-device/performance qualification is claimed.

### Authored glass through the complete room loop — later October 14

The [room glass comparison](GLASS.md#authored-gpu-worlds-and-ordinary-controls) runs 3,640 updates, 14,560 total and 43,680 class samples through each backend's independent player/ambient/mechanism world. Version-3 restoration at 1,890 and 2,380 preserves partial exposure and opened geometry. WebGPU and WebGL both trigger at 1,930, commit at 1,932 and cross, with matching actor/decision state, zero measured normalized field/total/rattle error and about 1.006e-35 class error. The numerical bound remains 0.001. This is local software evidence; WebGPU rendering is offscreen and no new hardware/phone/performance pass is claimed.

The subsequent [Bell Room](BELLS.md) adds a passive cavity, local-pressure door release and version-4 restoration. Its independent CPU/GPU worlds use the same ordinary hum, movement and exit interaction. Each backend decides from its own samples, updates the open geometry, restores at 1,680/5,880 and completes 6,720 updates. Detailed numerical and browser results remain in BELLS; no target-device performance claim follows from this software comparison.
