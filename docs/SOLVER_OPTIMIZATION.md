# Solver optimization investigation — 2026-10-11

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

Local first-candidate SwiftShader checks completed all four API/component cases with **zero oracle error after 1,008 steps**, finite/nonzero full-grid states, and empty browser console/page/network audits. Report: ignored `artifacts/perf-preflight/fused-first-local.json`, built from the development working tree. This proves local execution only. Phone performance is pending at this entry.

The Samsung Xclipse renderer is now recognized by the hardware classifier. Earlier `software: null` reports are preserved unchanged. The original two-pass implementation remains available for comparisons with the longer validation sequence.
