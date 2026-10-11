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

The second candidate passed local software execution with zero error on both smooth and fixed broadband 1,008-step fixtures across both APIs and component counts. The current validation uses broadband initial pressure/velocity at 19 × 13 cells and the same `1e-4` tolerance. Full-grid finite/nonzero readbacks and browser audits passed. Reports: ignored `temporal-first-local.json` and `temporal-broadband-local.json` under `artifacts/perf-preflight/`. Phone performance is pending at this entry.

Future production integration must evaluate sources, material/PML terms and sensors at **each** original substep, including the intermediate state inside a temporally blocked pass. Batching is not permission to halve source/sensor frequency or alter gameplay timing. Those features remain unimplemented in this bare preflight and are still mandatory before release.

### Candidate 2 phone diagnostics

Clean source `211b220` passed broadband numerical validation and cleanup on both phones. Android WebGL2 reached **63.6 batches/s, p95 16.5 ms** in quick mode. iPhone regressed: WebGPU **50.9 batches/s, p95 20 ms** (GPU p95 18.290 ms), WebGL2 **41.0 batches/s, p95 27 ms**. These results are retained as `temporal-android-quick.json` and `temporal-iphone-quick.json`. A quick Android pass does not compensate for iPhone failure or establish sustained phone acceptance.

## Candidate 3: larger compute tile and packed WebGL state

The `temporal-packed` selection still performs two original substeps per pass. WebGPU increases the output tile to **16 × 16**, loading a 20 × 20 halo tile and computing an 18 × 18 intermediate region. This reduces redundant halo computation and workgroup count; shared storage is 12,800 bytes. Scalar persistent state is unchanged. Interior global-buffer traffic is 15.375 bytes per component/cell/substep, excluding shared-memory accesses.

WebGL2 instead packs each component's **p, vx, vy, zero** into one RGBA32F texel, with a single render target. It still retains three distinct component planes. Two textures replace the six scalar textures, with 38,928,384 bytes of persistent state: more than candidate 2, equal to the original three-colour baseline. The two-substep stencil recomputes intermediate neighbors from those vectors. Its upper source-level traffic count is 25 RGBA fetches plus one RGBA write per two-step component update, before compiler elimination and caching. The purpose is fewer texture instructions and render-target transitions, not an assumed reduction in DRAM traffic.

Both candidate-3 APIs and component counts passed the local broadband 1,008-step comparison with **zero error**, finite/nonzero full-grid state and empty browser audits (`temporal-packed-local.json`). A field-vector packing round-trip check supplements the scalar-plane layout test. Physical-phone timing is pending.

### Candidate 3 phone diagnostics

At clean source `0ca16ad`, Android WebGL2 reached **61.2 batches/s but p95 17.7 ms**, so it failed the combined criterion. iPhone WebGPU reached **41.9 batches/s, p95 25 ms** (GPU p95 22.388 ms); WebGL2 reached **41.7 batches/s, p95 25 ms**. Numerical checks and cleanup passed. The larger shared-memory tile was not beneficial on this iPhone. These failed diagnostics remain in `temporal-packed-android-quick.json` and `temporal-packed-iphone-quick.json`; no sustained pass is claimed.

## Candidate 4: one-step packing and shader specialization

The `packed` selection returns to one full original substep per pass (fourteen passes). WebGPU retains scalar planes and fused p/v updates, using **64 × 4 invocations per workgroup**, contiguous along each component row, with no workgroup-memory barriers. WebGL2 uses the candidate-3 p/vx/vy/zero texture layout but computes one step per fragment instead of recomputing a two-step neighborhood.

Optimized WebGL shaders now specialize the fixed physical grid and Float32 Courant number at compilation. Component-plane coordinates use at most two integer comparisons/subtractions instead of integer modulo by a uniform width. The baseline retains its original uniforms. These changes preserve the grid, boundary conditions and arithmetic update; earlier candidate timings refer to their older source revisions, before this specialization.

The packed one-step WebGL source performs five vector texture fetches and one vector write per component/substep before cache/compiler effects. WebGPU's nominal global traffic remains the fused candidate's 48 bytes per component/substep. All four packed local cases passed the broadband 1,008-step oracle with zero error and empty browser audits (`packed-local.json`). Physical-phone timing is pending.
