# Full acoustic GPU integration

Status, 2026-10-11: M1 passed from clean source bebdfdc. Production CPU/WebGPU/WebGL2 physics implementations now exist; M2 hardware, complete performance and recovery acceptance remain open. No playable Listening Room or full-game 60 fps claim is made.

## Preserved contract

Both APIs use the CPU's pre-rounded passive-material/halo coefficients, ordered pressure increments after every original acoustic step, three independent source classes and total-field bilinear sensor samples. Maximum capacity remains 704 x 576, Float32, fourteen 840 Hz updates per 60 Hz batch. The unchanged target is at least 60 completed batches/frames per second and p95 at most 16.7 ms on both phones. See PHYSICS.md for the mathematical contract.

`src/acoustics/gpu/` contains shared coefficient interning and ordered sparse source chains. Coincident additions retain their individual order and Float32 rounding. WebGPU uses one fused dependency stencil per substep and stores px/py only in the absorbing halo. WebGL2 uses Float32 p/vx/vy/px and py textures; its working baseline performs one original update per draw. The larger WebGL state footprint remains an optimization concern. Both paths use bounded one-batch submission, pooled asynchronous sensor readback, real completion and full checkpoint readback. Geometry edits currently restore/modify/re-upload a checkpoint, which is correct but stalls; it is not the final live-edit performance path.

Sensors are evaluated from the updated physical field at every substep. WebGPU writes a small step-major history buffer. WebGL stores that history in extra atlas rows and reads it through a pooled pixel-pack buffer. Source and halo arithmetic remain active at intermediate steps. Full-state snapshots validate finite values. Context/device loss stops further updates rather than pretending progress; checkpoint recovery integration remains unfinished.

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

One phone at a time. Full mode forces three source classes, checks the acoustic build manifest and uses actual canvas presentation. Standard mode retains three trials of 10 seconds warm-up plus 60 seconds measurement. Check each `solverBudgetMet`, all parity scenes, source identity, visibility and `cleanup.confirmed`. The historical bare-fixture phone passes do not validate this new workload. No new hardware result has been recorded at this document revision.
