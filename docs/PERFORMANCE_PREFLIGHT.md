# Early GPU performance preflight

Status on **2026-10-11**: the isolated benchmark is implemented under `tools/perf-preflight/`; sustained G4 and early physical Android/iPhone measurements are complete. All original baseline three-colour phone trials missed the bare budget. Optimized iPhone WebGPU and Android WebGL2 now each pass three sustained trials on the tested phones. See [SOLVER_OPTIMIZATION.md](SOLVER_OPTIMIZATION.md) for current results. See [PERFORMANCE_RESULTS.md](PERFORMANCE_RESULTS.md) for measurements, failures, source identity and cleanup. Representative target coverage and full-game performance acceptance remain incomplete.

Run this investigation **before committing to the M1 state layout**. It asks whether the proposed maximum grid and source-colour representation are plausible enough to justify the complete solver. The phone requirement remains the full game on current midrange Android Chrome and iPhone Safari at **60 fps with p95 frame time ≤16.7 ms**, with the same physics as PC. The independent desktop 1080p/Iris Xe/M1 requirement remains unchanged.

## What the fixture executes

The table below describes the original selectable `baseline`. Selectable candidates `fused`, `temporal`, `temporal-packed` and `packed` preserve the physical update while changing storage, scheduling and passes. `packed` WebGPU and `temporal` WebGL2 are the sustained winners on the tested iPhone and Android respectively. Their derivations, validation and retained failures are tracked in [SOLVER_OPTIMIZATION.md](SOLVER_OPTIMIZATION.md). Kernel selection is recorded in every new report.

The code is separate from the production acoustics implementation. `model.ts` provides a short Float32 reference, `webgpu.ts` executes WGSL compute, `webgl.ts` executes float-texture fragment passes, and `main.ts` drives validation, measurement and JSON export.

| Property | Current fixture |
| --- | --- |
| Full grid | 704 × 576 = **405,504 cells**, including the area reserved for the proposed halo |
| State | Pressure plus two staggered normalized velocity components; homogeneous medium, rigid outer faces |
| Courant number | Float32-rounded `30 / 840 / 0.078125`, approximately 0.457142857 |
| Work per batch | **14 acoustic substeps**, two passes per substep = **28 passes** |
| Target equivalent rate | 60 such batches/s corresponds to **840 acoustic steps/s** |
| Compared representations | One active scalar field; three active source-colour components with a fourth storage lane |
| Initial state | Deterministic, distributed, nonzero pressure and velocity; no continuing source injection |
| WebGPU | Ping-pong storage buffers, 8 × 8 workgroups, velocity then pressure dispatches |
| WebGL2 | Ping-pong R32F or RGBA32F textures; velocity uses two render targets, followed by a pressure pass |

Three source components are an attribution-cost experiment. They do not authorize three independent physical worlds or a different phone simulation. The eventual source-component sum and all auxiliary state still need the full correctness contract.

Before each backend/component case, the current page compares **1,008 steps on a 19 × 13 grid** against the local reference. Original baseline evidence used 28 steps on 32 × 24; reports preserve that distinction. Exploratory maximum absolute error is normalized by the nonzero reference peak over pressure/velocity; tolerance remains `1e-4`. It then checks finite, nonzero state after each full-size trial. This is not the complete M1 physics suite, release parity check, or a long-term energy proof.

## Padding, state storage and logical traffic

The three-component case uses `vec4f`/RGBA32F storage, with three active lanes and zero padding. It therefore allocates **four times** the scalar state, not three times. Both backends retain two sets of pressure, x-velocity and y-velocity fields.

| Quantity | One component | Three active components |
| --- | ---: | ---: |
| Storage lanes per cell/field | 1 | 4 |
| Six persistent field buffers/textures | 9,732,096 bytes (**9.28125 MiB**) | 38,928,384 bytes (**37.125 MiB**) |
| Nominal logical bytes per cell-step | 52 | 208 |
| Nominal logical traffic at 840 steps/s | **17.712 GB/s** | **70.850 GB/s** |

These are source-layout calculations, not measured memory bandwidth or total device memory. Nominal traffic counts interior shader loads/stores; caches, repeated-load elimination, edge cells, vector padding and attachment traffic change physical traffic. `stateBytes` excludes temporary CPU arrays, readback buffers, browser/driver allocations and future game state. WebGPU timestamp support adds 272 bytes of auxiliary buffers plus query resources; full-state readback also allocates temporary staging. WebGL reads float attachments as RGBA and compacts scalar results on the CPU. Do not compare the traffic estimate directly to advertised GPU bandwidth and declare feasibility.

## Build and run

Use the repository's pinned toolchain and lockfile. Build the standalone artifact:

```sh
npm run bench:build
```

Output is `artifacts/perf-preflight/dist/`, with relative assets. It is separate from the game's `dist/` and is not part of its release bundle. To open the interactive page locally:

```sh
npm run bench:serve
```

Open `http://127.0.0.1:4175`. For a cloud phone, use the verified direct WebDriver delivery helper or serve the unchanged static artifact through a trusted HTTPS origin/private tunnel, verifying the secure context. Direct delivery establishes GPU execution, not production hosting behavior. For an owned Android phone, USB port forwarding can expose the host server as phone localhost. Provider limits and device instructions are in [REAL_DEVICE_TESTING.md](REAL_DEVICE_TESTING.md).

The [Sauce runbook](../tools/sauce/README.md) documents the installed private HTTPS/tunnel workflow and the separate real-phone WebDriver adapter. That adapter does not inherit the Colab runner's NVIDIA-only hardware classification.

The page offers **Backend**, **Components**, **Kernel**, **Duration**, an actual device/provider/OS label, **Run selected workload**, **Stop after this GPU batch**, and **Download report**. Export the JSON before ending a remote session. The download is named `standing-wave-gpu-preflight.json`; preserve it with the tested device identity. `window.preflightReport()` exposes the current report for an automation adapter when browser downloads cannot be retrieved.

Builds include `build-info.json`: Git revision/dirty state, Node version, benchmark source hashes, built asset hashes and aggregate fingerprints. The page requires and includes this provenance in its exported report, including manual phone exports. The CLI additionally rejects stale or modified builds, serves the verified bytes and records their digests, then checks that the browser's reported build information matches. Rebuild after changing benchmark source or Git HEAD. Preserve the complete static build, including its manifest; do not serve an old page under a new revision label. Manual hosting still needs verification that it serves the intended unchanged artifact.

For a short local software-execution check, the existing Chromium runner defaults to the explicitly labeled SwiftShader profile:

```sh
npm run bench:run -- --quick --out=artifacts/perf-preflight/local-quick.json
```

Without `--quick`, it uses standard duration. Work can be narrowed without changing a selected case's duration:

```sh
npm run bench:run -- --backends=webgpu --components=3 --out=artifacts/perf-preflight/webgpu-three.json
```

The runner also supports `--label=...`. It records build provenance, Chrome version, console/page/network audits and browser GPU diagnostics. Hardware classification checks both browser diagnostics and each validation/trial's actual backend metadata, rejecting software or unknown adapter identities. Its current profiles are `swiftshader` and `colab-hardware`; it is **not** a BrowserStack/Sauce phone adapter.

For an already provisioned Colab runtime, restore the toolchain environment using [COLAB_TESTING.md](COLAB_TESTING.md) and the Colab tools, then use the hardware profile with an authenticated Xvfb display. An example inside that isolated root runtime is:

```sh
SW_BROWSER_PROFILE=colab-hardware SW_COLAB_NO_SANDBOX=1 \
  xvfb-run -a -s '-screen 0 1440x1000x24' \
  npm run bench:run -- --out=artifacts/perf-preflight/colab-standard.json
```

The sandbox exception is specific to the isolated Colab root environment. This example does not allocate a runtime or install drivers. Do not apply its server GPU configuration to phones or production browsing. Colab identity checks do not establish representative PC or phone performance.

## Duration and trial budgeting

Standard duration is **three runs**, each with at least **10 seconds warm-up plus 60 seconds measurement**. A fresh backend is created per run. Duration is based on elapsed wall time and can exceed the requested interval to finish the current batch. Setup, shader compilation, initial uploads, final state readback and report retrieval require additional time.

| Selected cases | Nominal timed work per device |
| --- | ---: |
| Both backends × one and three components | 4 × 3 × 70 s = **14 minutes** |
| Both backends × three components only | 2 × 3 × 70 s = **7 minutes** |
| One backend × one component-count choice | 1 × 3 × 70 s = **3.5 minutes** |

A 3.5-minute selection leaves room within a ten-minute manual session. Quick mode uses one-second warm-up, two-second measurement and one run per case; it is for diagnostics and is marked `standardDuration: false`. It cannot replace sustained evidence. Keep each selected standard trial intact when splitting a provider's limited session budget.

## Read the timing correctly

The benchmark runs **uncapped sequential batches**, awaiting each GPU completion before submitting the next. Its “frame” is a 14-step work batch, not a presented browser frame. There is no requestAnimationFrame pacing or scene drawing.

| Report field | Meaning and limits |
| --- | --- |
| `submitMs` | CPU wall time issuing/encoding work through submission; it is not GPU execution time. |
| `completionMs` | Wall time from that work's start until GPU completion is observed. It includes `submitMs`; do not add the two. WebGPU uses `queue.onSubmittedWorkDone`; WebGL uses a flushed fence and asynchronous polling, so scheduling/polling overhead is included. |
| `gpuMs` | Optional GPU timing interval across all passes (28 baseline, 14 one-step fused, or 7 two-step fused). WebGPU requires timestamp-query support; WebGL rejects disjoint/invalid timer samples. Null means unavailable, not zero. |
| `completedFramesPerSecond` | Completed batches divided by the measured wall-time window. This includes per-batch bookkeeping and timing-readback overhead; it is not display FPS. Multiply by 14 for completed acoustic steps/s. |
| `overBudgetBatches` | Number of observed `completionMs` samples above 16.7 ms. |
| `bareBudgetMet` | This trial was not canceled/hidden, its completion p95 was ≤16.7 ms, and its measured batch throughput was ≥60/s. It is an exploratory result, not R3/T2 acceptance. |

GPU timestamp retrieval occurs after completion timing and may add time to the overall throughput window. This is one reason reciprocal p95 is not an equivalent throughput measurement. Percentiles use nearest rank over the recorded samples; raw samples, actual durations and GPU timing sample counts are exported. Do not compare optional GPU-only intervals to another run's completion wall time as if they measured the same thing.

Case status `measured` means execution produced data, not that the budget was met. Likewise, the CLI currently returns success for completed, audited measurements even when a trial's `bareBudgetMet` is false. Inspect the exported measurements. Errors/unavailable adapters remain explicit, and cancellation or page hiding invalidates a standard feasibility conclusion. The page can preserve partial results; those must not be promoted to a completed matrix.

## What the result can establish

The workload omits PML/absorption auxiliary state, material coefficients and edits, ongoing sources, substep sensor history/readback, field/scene drawing, audio, and gameplay. The full grid includes the proposed halo's *area* but does not execute an absorbing halo. The short CPU reference is deliberately independent of the future production solver and cannot take its place.

A slow result identifies an early problem with this implementation, layout, synchronization strategy or tested environment. Investigate it before building content. A fast result leaves a remaining budget on that environment, but the cost of the omitted work is unmeasured; it does not establish sufficient headroom for the complete game. Preserve physics, timestep, precision and source/sensor timing when optimizing. Rendering resolution/decorative quality may later scale; the phone campaign and simulation may not silently be reduced.

Record actual device/model, OS/browser, backend/adapter identity, secure context, exact build, component selection, raw samples, visibility, and relevant instrumentation/thermal conditions. Software adapters remain software evidence even if execution succeeds. Missing GPU identity remains unconfirmed. Browser-level NVIDIA diagnostics are applicable to the Colab runner, not an iPhone acceptance recipe. Cloud video smoothness cannot replace device-side measurements.

Current outcome ledger:

| Environment | Measured performance conclusion |
| --- | --- |
| Colab hardware, standard matrix | G4: all 12 trials measured and met the bare budget; [dated evidence](PERFORMANCE_RESULTS.md). |
| Representative PC target | **Pending** |
| Android Chrome trial hardware | Galaxy S23 FE: original three-colour WebGL2 baseline failed; optimized `temporal` WebGL2 passes three sustained trials at 73.2–74.7 batches/s and p95 14.4–15.4 ms. No WebGPU adapter in the baseline probe. Representative current-midrange selection remains open. |
| iPhone Safari trial hardware | iPhone 15: original three-colour baseline failed on both APIs; optimized `packed` WebGPU passes three sustained trials at 72.5–72.8 batches/s and p95 16 ms. WebGL2 remains over budget; representative current-midrange selection remains open. |

M2 must still implement and measure the complete pipeline. M7/T2 still requires all chapters, full touch controls, audio/lifecycle behavior, identical physics, and the unchanged target frame timing on actual representative phones. See [PLAN.md](PLAN.md), [REQUIREMENTS.md](REQUIREMENTS.md), and [VERIFICATION.md](VERIFICATION.md).
