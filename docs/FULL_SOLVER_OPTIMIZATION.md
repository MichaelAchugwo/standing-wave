# Full solver optimization — 2026-10-12

**Neither tested phone meets the full acoustic workload budget.** All experiments preserve 704 × 576 cells, three Float32 attribution classes, material/absorber coefficients, fourteen substeps per batch, ordered source additions and every sensor sample. The default remains single-step `fused`. No gameplay or physics requirement was reduced.

## Controlled real-phone comparisons

Each sweep used one physical allocation with baseline bookends. Every case passed the three 1,000-step CPU comparison scenes, including moving/coincident/stopped sources, sensors, geometry checkpoint edits and actual canvas presentation. Each timing case had one second warm-up and two seconds measurement with the phone drawing tier. These are diagnostics, not sustained/thermal qualification or desktop 1080p acceptance.

| Device / backend | Kernel | Completed batches/s | Completion p95 |
| --- | --- | ---: | ---: |
| iPhone 15 / Safari / WebGPU | fused, first | 60.727 | 18 ms |
| same allocation | narrow | 60.697 | 19 ms |
| same allocation | packed | 50.495 | 22 ms |
| same allocation | fused, last | 60.139 | 19 ms |
| Galaxy S23 FE / Chrome / WebGL2 | fused, first | 27.236 | 38.4 ms |
| same allocation | regions | 24.402 | 53.3 ms |
| same allocation | scalar | 20.010 | 56.5 ms |
| same allocation | compact-regions | 23.808 | 51.9 ms |
| same allocation | sparse-regions | 26.528 | 43.4 ms |
| same allocation | fused, last | 26.786 | 40.8 ms |

**Every budget failed:** acceptance requires both ≥60 completed batches/s and p95 ≤16.7 ms in every qualifying trial. Baseline bookends expose timing drift without changing provider allocations. None of these candidates merits replacing the default.

Ignored raw reports under `artifacts/acoustic-lab/`:

| Report | SHA-256 |
| --- | --- |
| `iphone-full-sweep-20261012.json` | `c486de17955477cdfa3e85c562c896cc57acea3251390da4e7db8d184bac415c` |
| `android-full-sweep-20261012.json` | `9b26e854b8cafa889749d0a6c8f8042ee9b5b925e5a716d1adb3d2de6c2c064d` |

Each contains exact source/asset manifests for a development tree based on `fcfc161`, not a clean committed build. Android reported Chrome 155 and Xclipse 920. Safari reported Version 26.6.2 and reduced iPhone OS 18_7 UA; provider capabilities reported iOS 26.7. Both metadata sources are retained.

Earlier individual reports remain: `android-regions-20261012.json`, `iphone-narrow-20261012.json`, `android-scalar-20261012.json`, `android-compact-regions-20261012.json`, `android-sparse-regions-20261012.json`, and `iphone-packed-full-retry-20261012.json`. All measured budgets failed. Some Android allocations reported Chrome 134, so they are not controlled comparisons with Chrome 155. `iphone-packed-full-20261012.json` is an unexecuted startup failure.

## Opt-in candidates

- **regions:** exact disjoint rectangles restrict the general and air draws to their own coefficient stencils. Unit tests check coverage without duplicate cells, including fragmented masks. Two-step physics/sensors remain intact; `regions-single` selects one step.
- **scalar:** separate R32F pressure/velocity and RG32F auxiliary textures retain all five fields. Extra attachments/fetches outweighed smaller formats on the tested Android. `scalar-single` is also available.
- **compact-regions:** stores halo auxiliary memory in unused interior lanes; a proxy draw updates only those lanes. No absorbing region is removed.
- **sparse-regions:** removes source lookups only outside the complete current batch's source dependency region. Two-step radius-one boxes cover all substeps/components. Moving/stopped sources rebuild coverage; above 64 active cells it safely falls back to the ordinary source-aware shader. Physical sources remain unchanged.
- **narrow:** changes WebGPU workgroup shape from 64 × 4 to 64 × 1 with identical coverage/arithmetic.
- **packed:** puts p/vx/vy/px in a vec4 per cell with scalar py halo storage to avoid shared-vector lane writes. Inactive auxiliaries are restored from checkpoints, including disabled damping. Precision is unchanged; the tested iPhone was slower.

All remain opt-in. Local software parity observed zero state/sensor error in the tested corpus. Physical reports retain their measured errors and unchanged 0.1% gate. Finite tests do not prove all possible configurations.

## Timing limits

Host submission, completion wait and sensor decoding include driver, transfer and scheduling work. Android baseline completion wait averaged about 34–35 ms in the sweep, but that is not a GPU execution timer. WebGL GPU queries are not implemented; their intervals are null.

Optional WebGPU queries record compute/render durations, overall span, overlap, render tail and starts relative to the earliest pass start. The API supplies pass-boundary timestamps ([GPUWeb compute descriptor](https://gpuweb.github.io/types/interfaces/GPUComputePassDescriptor.html), [render timestamp writes](https://gpuweb.github.io/types/interfaces/GPURenderPassTimestampWrites.html)). Observed intervals overlap: **do not add them or describe them as exclusive costs.** No driver-level cause is inferred. Query readback remains inside acceptance timing.

A follow-up physical iPhone baseline confirmed mean compute 13.579 ms, render 13.878 ms, span 13.884 ms and overlap 13.573 ms. The render interval extended 0.246 ms past compute; that tail does not isolate rendering cost. Throughput **61.630 batches/s**, p95 **18 ms**, still failed. All parity checks and cleanup passed.

Report `iphone-timestamp-intervals-20261012.json` SHA-256: `f23ce6c72216d4805bf5c8eafc87e040f8c13534edba878699c8ff4306e65dae`; source fingerprint `c2f0d585e0adbfe4dbed6565855826af5796587ad0b91417a55dc7bdeb926c7e`; asset fingerprint `fde4d6adb9de220306eda352785a3fb5e28b537b285a7bf14a34c81c618d86b1`. Instrumented and earlier uninstrumented results are separately identified, not claimed as a controlled speedup.

## Benchmark development and reproduction

The normal build now includes **`/bench.html`** with nested hosting, backend/kernel selection, rendering tiers, standard/short runs and JSON export. It starts only on request. Run `npm run build`, then `npm run preview` and open `/bench.html`. Standard mode uses three 10-second warm-ups/60-second measurements after parity validation. Short mode is diagnostic. Development serving without a built manifest is not the evidence workflow. The manifest now fingerprints all `src/` dependencies, lab code and entry/config files, including the tick coordinator's transitive core dependencies.

Physical transport still uses its separate single-bundle build and encrypted credentials:

```powershell
npm run acoustic:build
pwsh -NoProfile -File tools/sauce/run-phone.ps1 --workload=full --device=iPhone_15_free --quick --backends=webgpu --kernel=sweep --quality=phone --out=artifacts/acoustic-lab/iphone-full-sweep.json
pwsh -NoProfile -File tools/sauce/run-phone.ps1 --workload=full --device=Samsung_Galaxy_S23_FE_free --quick --backends=webgl2 --kernel=sweep --quality=phone --out=artifacts/acoustic-lab/android-full-sweep.json
pwsh -NoProfile -File tools/sauce/audit-jobs.ps1
```

Run one phone at a time. Sweeps are short diagnostics only and validate ordered case inventory, including baseline bookends. Standard qualification selects an individual kernel with `--standard`. Successful measurement execution does not mean a performance pass.

The new browser test runs nested-page parity/full-size execution, validates exported evidence and checks a 390px viewport for overflow. Its portrait screenshot was visually inspected. This developer page is not playable-room or touch gameplay acceptance.

## Infrastructure cleanup

One iPhone creation request failed without a WebDriver identifier while its RDC job remained running. The first audit incorrectly treated a populated `end_time` as termination; it was a placeholder. Original/corrective audits remain under `artifacts/sauce/packed-startup-*.json`. The exact owned job was subsequently identified by name, device and attempt interval, stopped, and confirmed terminal.

The maintained runner now sends a unique name per attempt. After a no-ID creation failure it recovers only an exact unique name match, stops that owned job and checks terminal status plus end timestamp. Ambiguous/missing matches remain unconfirmed. The read-only audit and a regression test reject `in progress` with a populated end timestamp. Automated no-ID recovery has not yet encountered another real startup failure; normal successful cleanup is repeatedly verified.

Final `artifacts/sauce/full-optimization-final-audit-20261012.json` found **26 matching jobs, zero active** within the latest 100 RDC results. This bounded inventory says nothing about unrelated account jobs. Credentials and identifiers remain outside Git.

## Verification and remaining work

Lint, typecheck, **103 unit tests** and **nine browser tests** passed. Every candidate received local parity testing; measured phone candidates passed their physical numerical checks before timing. After a fresh `npm ci`, clean `bbdef2d` passed F1–F6, P1–P6, local R1/R2 and U1/U2. The cumulative M2 command correctly exits 1 because R3 remains unimplemented in the release ledger; this is not a clean M2 acceptance. Exact report identity is recorded in FULL_SOLVER.md.

M2 remains open: timed geometry changes, device/context recovery, mobile lifecycle/lock/orientation tests, sustained full-workload success and representative Iris Xe/M1/current-midrange coverage. M3's playable room and field audio are not implemented. Next optimization should isolate Android shader/bandwidth cost and readback scheduling; current evidence does not support more packing/partitioning as a default. Any replacement must pass full numerical and controlled phone tests without reducing physical work.
