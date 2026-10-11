# Early GPU feasibility results — 2026-10-11

Subsequent optimization results are recorded separately in [SOLVER_OPTIMIZATION.md](SOLVER_OPTIMIZATION.md), preserving all baseline measurements below.

This record concerns the isolated [bare-solver preflight](PERFORMANCE_PREFLIGHT.md), before M1. It does not pass a release gate. The required PC/phone target remains **60 fps with p95 frame time ≤16.7 ms**, with full gameplay and identical physics on current midrange Android Chrome and iPhone Safari.

## Method and interpretation

Every measured case uses **704 × 576 cells, 14 substeps and 28 GPU passes per batch**. The scalar case uses R32F/float storage; the three-colour case has three active lanes in RGBA32F/vec4 storage. Both retain Float32 precision and the same timestep. Each standard case consists of three independent backend instances, each with at least ten seconds warm-up and sixty seconds measurement. A small CPU comparison precedes the case; every full-grid trial ends with finite, nonzero readback.

Tables report **completion p95 in milliseconds and completed batches per second**, in run order. A batch is not a displayed game frame. Completion includes CPU submission, GPU work and completion-observation overhead; optional GPU timestamps are separate. The fixture omits PML, materials, ongoing sources, sensors, rendering, audio and gameplay. A fast bare solver leaves an unmeasured budget for these; a slow result identifies a problem to investigate before freezing the layout.

The benchmark source fingerprint is `ac98880d4354bf56bd4e75f5cefeb65fad63260d7948099a11f17d80d10c888d`. Exact source commits and asset fingerprints are retained in each report. Changes to documentation and delivery helpers between device runs must not be represented as identical repository revisions.

## Colab G4 — sustained hardware matrix

H100 was attempted first and returned HTTP 503 before allocation. G4 then supplied an **NVIDIA RTX PRO 6000 Blackwell Server Edition**, driver 580.82.07, 97,887 MiB reported GPU memory, on Ubuntu 24.04.4. Chrome 155.0.8059.39 ran headless with authenticated Xvfb and verified NVIDIA Vulkan hardware. Node was 24.19.0, npm 11.17.0. This is server GPU coverage, not an Iris Xe, M1 or phone proxy.

Tested clean source: `3e477b99d037959cdb0e88889e641ce1d199ad8e`. Run: **20:46:31–21:00:56 UTC**. All four quick cases passed before the standard matrix. All **12 standard trials** passed numerical/state validation and met the bare-solver budget; browser audits were empty and the checkout remained clean.

| Backend | Active components | Completion p95, runs 1 / 2 / 3 (ms) | Batches/s, runs 1 / 2 / 3 | Bare budget |
| --- | ---: | --- | --- | --- |
| WebGPU | 1 | 2.3 / 2.3 / 2.3 | 433.0 / 432.8 / 432.0 | 3/3 met |
| WebGPU | 3 | 2.3 / 2.3 / 2.3 | 432.2 / 432.0 / 432.6 | 3/3 met |
| WebGL2 | 1 | 4.4 / 4.4 / 4.4 | 228.1 / 228.1 / 228.5 | 3/3 met |
| WebGL2 | 3 | 4.4 / 4.4 / 4.4 | 227.8 / 227.2 / 227.1 | 3/3 met |

GPU-only p95 was approximately 0.208 ms / 0.243 ms for scalar / three-component WebGPU, and 0.164 ms / 0.308 ms for WebGL2. The larger completion values reflect host scheduling and synchronization too; they do not establish that the third colour is free. The before/after GPU temperature snapshots were 32°C/33°C, not a continuous thermal trace. No clock or power settings were changed.

Evidence: ignored `artifacts/colab/perf-hardware-evidence.tar.gz`, SHA-256 **`b9946b37e85e07853b0759bb3c237d15b23582ec9c76d847afb5b3b612b84695`**. Archive digest and all **37 manifest entries** were verified, including exact file inventory. Extracted reports are in `artifacts/colab/perf-hardware/evidence/`. Evidence was downloaded before stopping the owned runtime; the subsequent inventory showed **zero active sessions**. A queued, read-only kernel status request timed out after cleanup; it does not invalidate the independently downloaded completed evidence.

The maintained [`run-preflight.py`](../tools/colab/run-preflight.py) preserves the tested wrapper's benchmark and validation logic. Its descriptive label and cleanup instruction were generalized afterward so future H100 runs are not mislabeled G4, and supplied bundle paths now resolve before changing working directories. These small maintenance changes were reviewed and syntax-checked locally, not rerun on Colab; the archived executed wrapper remains the authority for this run.

## Real phones — completed early measurements

The Sauce Labs trial provides physical **Galaxy S23 FE** and **iPhone 15** entries. They are useful early hardware samples, not an agreed representative minimum for the current-midrange requirement. A catalog entry for Galaxy A56 was not available to this trial. Iris Xe/M1 and an explicitly justified current-midrange pair remain missing.

The verified compiled benchmark is transferred through authenticated WebDriver into a fresh HTTPS document. No benchmark website is published. This measures browser GPU execution; it does not test deployment, production CSP, asset loading, offline behavior or a full phone game. See the [Sauce runbook](../tools/sauce/README.md).

### Galaxy S23 FE — sustained WebGL2

Actual provider model **SM-S711B**, Android **16**, Chrome **155** (reduced user agent does not provide the full patch version). The secure context stayed visible. WebGPU was exposed but adapter requests returned **“No WebGPU adapter is available.”** in both quick cases; no forced flags were used. The standard session therefore measured both component counts on WebGL2.

All validation and trial metadata identified Samsung vendor and **ANGLE ((Samsung Xclipse 920) on Vulkan 1.3.279)**. The fixture's `software` field is `null` because its classifier does not recognize Xclipse; the explicit renderer and physical provider identity are retained rather than rewriting that field to a pass. GPU timer queries were unavailable, so these are GPU-completed wall times, not GPU-only timings.

Tested clean benchmark build: `16423631f14dfce24cbda1e2f7368586dec47d0f`. Session: **20:58:34–21:06:13 UTC**. Both CPU comparisons passed (relative errors approximately 2.89e-7 / 3.09e-7), all six full-grid states were finite and nonzero, and returned build metadata matched the expected manifest.

| Backend | Active components | Completion p95, runs 1 / 2 / 3 (ms) | Batches/s, runs 1 / 2 / 3 | Bare budget |
| --- | ---: | --- | --- | --- |
| WebGL2 | 1 | 12.0 / 12.2 / 15.6 | 86.0 / 84.7 / 79.1 | 3/3 met |
| WebGL2 | 3 | **38.2 / 38.8 / 38.6** | **28.7 / 27.6 / 27.7** | **0/3 met** |

This implementation's three-colour case fails the bare budget on this phone before any omitted game work. Scalar results do not authorize removing the other components. The two-second packed diagnostic was faster (37.2 batches/s, p95 28.1 ms) but also failed; it is not substituted for sustained results. Neither run establishes the GPU's theoretical maximum or the precise cause of the slowdown.

Evidence: ignored `artifacts/perf-preflight/sauce-s23fe-webgl-standard.json`, SHA-256 **`96ad8d6f2bb390fac351296e5d0d15f1531ba7dc30dce52ba44960eb32dcba4b`**. The owned phone session was deleted and cleanup confirmed. Original quick evidence is retained separately, including its manifest-comparison failure: WebDriver reordered object keys, causing the old byte-order-sensitive comparison to reject semantically identical metadata. A canonical JSON comparison and regression test fixed the harness before the standard run; no measurement was changed.

### iPhone 15

The fresh quick run completed all four cases with numerical checks, matching build metadata and confirmed session cleanup. The provider reports iOS **26.7**; Safari's user agent separately reports `Version/26.6.2` and `CPU iPhone OS 18_7`. Both strings are preserved without resolving the discrepancy by assumption. WebGPU identified a non-fallback Apple adapter; WebGL2 identified Apple GPU. All cases ran in a visible secure context at the same clean benchmark build as Android.

Quick scalar WebGPU/WebGL2 throughput was 113.4/115.3 batches/s, with completion p95 11/15 ms. Quick three-component throughput was 48.2/39.9 batches/s, with completion p95 22/30 ms. These two-second measurements are diagnostic only. Scalar iPhone cases were not repeated at standard duration; sustained testing prioritized the proposed three-colour workload on both APIs.

The standard session ran **21:28:42–21:36:00 UTC**, using clean benchmark build `16423631f14dfce24cbda1e2f7368586dec47d0f`. Both CPU comparisons passed (relative error approximately 3.09e-7); every trial identified the expected Apple adapter and ended with finite, nonzero state. Build metadata matched, the secure page stayed visible, and cleanup was confirmed.

| Backend | Active components | Completion p95, runs 1 / 2 / 3 (ms) | Batches/s, runs 1 / 2 / 3 | Bare budget |
| --- | ---: | --- | --- | --- |
| WebGPU | 3 | **22 / 22 / 24** | **47.6 / 47.8 / 46.5** | **0/3 met** |
| WebGL2 | 3 | **31 / 31 / 31** | **33.0 / 32.9 / 32.9** | **0/3 met** |

WebGPU GPU-only p95 was **19.743 / 19.553 / 21.462 ms**, also above 16.7 ms before host/completion overhead or game features. That rules out completion polling alone as an explanation for this measured WebGPU failure; it does not establish the cause within the GPU workload. WebGL2 timer queries were unavailable.

Standard evidence: ignored `artifacts/perf-preflight/sauce-iphone15-three-standard.json`, SHA-256 **`98d4fca072ff38cb8a555c80123cd537cee1962355f8612d0916a7e48f9022f7`**. An independent read-only audit recomputed Android and iPhone standard p95/throughput from raw samples and checked trial counts, minimum durations, build matching, visibility, finite state and cleanup. All values matched their reports. Both phone standard builds have the same source and asset fingerprints; the G4 benchmark assets also match, although its repository revision differs.

Final provider reconciliation showed all six listed task-owned phone jobs ended, including the interrupted attempt. Its sanitized record is `artifacts/sauce/final-job-cleanup.json`. No test phone remains allocated by this work; local tunnel/server listener ports were also confirmed closed.

Quick evidence: ignored `artifacts/perf-preflight/sauce-iphone15-quick-retry.json`, SHA-256 `2040283876d48da9f9abd85a0d0f8ff117bb6d0cb7ca68ae472b50ed934236ec`. The earlier interrupted attempt produced no local benchmark report; the provider reported an ended session after 90 seconds of Appium inactivity. Its sanitized reconciliation is retained in `artifacts/sauce/iphone-interrupted-attempt.json` and is not timing evidence.

### Phone measurement limits

Cloud automation and provider streaming can add load. The runner polls status every fifteen seconds, reads final raw samples once, and does not infer local frame timing from streamed video. Temperature, clocks, charging state, ambient conditions and prior device load are not controlled or measured. Three 70-second trials per case are the preflight minimum, not a full-play-session thermal test. Phone reports do not include the Colab runner's console/network audit, and direct injection is not a deployment test.

## Decision and remaining work

The G4 result establishes execution and unused bare-solver budget on that server GPU only. **Do not freeze the current packed three-colour layout as phone-feasible:** every sustained three-colour trial failed on the tested Android fallback and on both iPhone APIs. Investigate storage, pass count, memory traffic and synchronization while preserving numerical and timing contracts. The measurements do not yet isolate which change will recover the budget. Do not lower the phone target, coarsen the grid, remove attribution or reduce the campaign implicitly. M1 derivation can proceed independently, but the production layout and M2 performance conclusion remain open. PF.3/PF.4 remain incomplete until representative target coverage and the required layout investigation are resolved.
