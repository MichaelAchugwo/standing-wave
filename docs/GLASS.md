# Pressure-driven glass and live barrier geometry

Development started after `2c3ff7fa59decf5ea733fdaf87308ccd7756443c`, October 14, 2026. This implements the mechanism and independent physical gameplay fixtures. It is **not yet connected to a playable room or campaign chapter**.

## Physical contract

`GlassMechanisms` reads the summed pressure at one authored cell on each pane. Each original substep updates an exponential mean of pressure squared, with decay `exp(-1 / averagingSteps)`. The pane breaks after `requiredSteps` consecutive samples at or above `thresholdRms²`; falling below resets that exposure count. No pitch label, input verb, source identity or source-class pressure participates in the decision. Opposing attributed fields that cancel in the total cannot break glass.

A pane is a connected group of 1–64 blocked glass cells outside the absorbing halo. There can be at most eight panes, with distinct cells and IDs. The representative sensor must lie on its pane. This is a provisional authored local-level model, not a distributed stress/fracture simulation or a measured real-world glass strength. The fixture's threshold and exposure are not campaign tuning.

Sensors still deliver all fourteen substeps. The trigger records the exact qualifying sample, then geometry changes at the completed tick boundary, before the next field batch. Actuation can therefore follow the trigger by 0–13 original substeps. No substeps are omitted or enlarged. The controller commits its detector clock and broken state only after the backend accepts the opening. An asynchronous failure stops it; pending or failed transactions cannot produce a purported coherent snapshot.

## Live field and collision changes

All three backends expose an opening-only operation. It validates every cell before mutation, accepts only distinct stone/glass cells, and replaces those material IDs with air. Closing barriers is outside this operation. CPU coefficient rebuilding, WebGPU coefficient buffers/bind groups, and WebGL coefficient/index textures all retain the live pressure, velocity, split-pressure state and step count. GPU edits do not reconstruct the field from a CPU readback. Region-based WebGL layouts also rebuild their coverage and invalidate source-region caches.

This preserves the instantaneous field values across a material change. It does not claim conservation of acoustic energy when medium coefficients change. No fracture impulse, debris simulation or prerecorded glass sound is added. Any later sound of breaking must have an explicit physical source model.

The mechanism derives a new collision map from its immutable base plus broken panes. The fixture restores the real player onto that map, retaining its full movement/source state. In the playable room this still needs a shared world transaction for the player, creature, route service, rendering and full checkpoint format. The existing room checkpoint versions 1/2 do not yet include these mechanisms.

Standalone version-1 mechanism snapshots retain definitions, the next sample clock, partial exposure and each break time. Restore binds these to the authored base map and an exact completed field step. Invalid, inconsistent or mismatched records are rejected. This is not a persistent campaign save feature.

## Verification protocol

Seven unit tests cover unchanged five-field CPU state, invalid edits, interrupted exposure, total-field cancellation, sensor locality, pending/failed transactions, strict definitions, snapshots and an ordinary movement/hum control. Two fresh full three-component CPU worlds execute 1,400 updates each: ordinary humming opens a passage and the player crosses; identical movement without humming remains blocked.

The GPU fixture has two parts:

- A seeded 40×32 three-component field opens glass and stone in two transactions. All five arrays are checked bit-for-bit immediately before/after each GPU edit; subsequent fields and all total/class sensor samples are compared with the CPU. Sources subsequently enter newly opened cells. Invalid and overlapping in-flight operations must be rejected.
- Two independent worlds use ordinary player movement and humming. Each backend's own total-pressure samples decide its own break and collision change. Complete player states, mechanism decisions, field values and ears are compared. The GPU world restores once during partial exposure at step 70 and again after breakage at step 700; the CPU runs uninterrupted. Both finish at step 1,400.

The numerical limit remains 0.001 of the measured CPU pressure peak; positive peaks and actual break/crossing are required. The layout matrix runs four WebGPU and twelve WebGL representations, including temporal, region, scalar, compact, sparse, vector and lean variants. These small fixtures exercise live geometry and numerical equivalence, not maximum-map speed.

Reproduce with `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `npm run acoustic:build`, then `npm run test:gpu -- --out=artifacts/acoustic-lab/<new-run>/verification.json`. Run the layout matrix with `npm run test:browser -- tests/browser/barriers.spec.ts`, using the local SwiftShader profile and an unused `SW_BROWSER_PORT`. Use a new evidence destination for each run. The full browser suite additionally checks the existing playable chapters, audio and storage behavior.

## Retained failures

The first complete GPU corpus finished on both backends with exact live-field preservation, zero barrier/glass numerical error, matching break decisions at step 98 and successful crossing. Its player comparison nevertheless failed: raw JSON string comparison depended on property insertion order after restoration. Direct comparison confirmed identical state values; the test now uses the existing canonical JSON serializer, retaining every field. Both failed reports remain local.

The first full browser run passed 31 tests, skipped the existing Windows software WebGPU canvas case, and failed the WebGL matrix setup. Its wrapper mistakenly requested WebGPU's offscreen diagnostic mode from WebGL. The corrected wrapper requests offscreen drawing only for WebGPU. The failed report, error context and trace are retained; this was not a solver numerical failure.

| Ignored failed evidence | SHA-256 |
| --- | --- |
| artifacts/acoustic-lab/glass-20261014/webgpu-parity.json | `829a99047dc0504943ed6bf2de8982df90e482288a7f31c05250ca7ff4ea8be6` |
| artifacts/acoustic-lab/glass-20261014/webgl2-parity.json | `83abc00eb35ffd30af818b083d9813e0ed93b4b05a28d867b1e3e245d81ffee3` |
| artifacts/acoustic-lab/glass-20261014/verification.json | `402399a0204c9144506b8512e3e29a88b7ea8c6eb3a47c5572862abefaa7ff39` |
| artifacts/glass-browser-20261014.json | `29b62a0f1b20c68eccd60a2d14b411ef3ca3a3652b31eab29e618e403b835b30` |
| artifacts/glass-browser-harness-failure-20261014.zip | `bf9ff6e5f1a273c80d7b4efd495b31de8095eb0e251ae0edccafe1d4063f735a` |

## Completed local layout checks

Strict typecheck/lint, the normal and acoustic-lab builds, and all **186 unit tests in 35 files** pass. After correcting the wrapper, both browser matrix tests pass with no retries: four WebGPU layouts and twelve WebGL layouts. All preserve the five live fields exactly, report zero measured field/total/class error against the CPU, break at step 98, restore at steps 70/700 and cross to x = 2.6308482142857756 m. WebGPU uses explicit offscreen drawing because the separate Windows software canvas limitation remains.

The complete browser run before that wrapper-only correction passed the other 31 tests with the known single skip. It covers the three playable chapters, audio flow, touch emulation, storage and recovery. The full suite was not repeated after the harness correction; the corrected two-test matrix was. Fake audio was explicit in the full run; numerical tests do not establish listening quality.

The corrected normal build's source fingerprint is `9d59bbd42fd291992c31087b4eec6d83eeeba9667bf285e507971479e41abbf2`, asset fingerprint `7e02922995139f49459855dc19753d015456bfa8266e52443875a51980f9aeb7`, and total asset size 500,430 bytes. This is a development build based on `2c3ff7f`, with dirty source fully enumerated in its saved manifest. The matrix report `artifacts/glass-matrix-20261014.json` has SHA-256 `6d25d8527cd91f36ebb71660007554e46289f3ad48d2df145fedd0d1aba02123`. Its JSON attachments retain every layout result; the manifest is `artifacts/glass-build-info-20261014.json`.

## Complete GPU regression

The complete local GPU regression corpus also passes on both backends in Chrome 155.0.8059.40: all original 1,000-step scenes, moving player/monster comparisons, the independent Chapter 3 solution and the new barrier/glass fixtures. WebGPU is SwiftShader; WebGL reports Microsoft Basic Render Driver through ANGLE/D3D11. Both have zero browser/GPU errors and zero GPU-process crashes before/after. The largest normalized error across the recorded scenes, Chapter 3 and new mechanisms is `6.077627752888401e-8`, below the unchanged `0.001` bound. Glass/barrier error is zero. Both built asset sets and source fingerprints were revalidated after the runs; the lab asset fingerprint is `0a9d0cd3ce6abbecf7526190578c5074c37c7ccbe154ca5d0f4fc4b9c3069fc4`.

| Ignored passing evidence | SHA-256 |
| --- | --- |
| artifacts/acoustic-lab/glass-final-20261014/webgpu-parity.json | `56ed23fc6c505081fa87f9a1f6e89213c7d664aa3b7c3f644527bd3af58174ec` |
| artifacts/acoustic-lab/glass-final-20261014/webgl2-parity.json | `f383da20aeb5ec6c528e424658e64340d83c6fe1639f9a457a4fbc9ac771fc14` |
| artifacts/acoustic-lab/glass-final-20261014/verification.json | `43b41f74d244a93e1a593831abd87a06ff53cb73ef8ff2b43f024087c6dc8e74` |
| artifacts/glass-build-info-20261014.json | `a89c89f0aa7451a38754d39d9a3fb603ba8a09f0f7a70ac3d4452f846f29c95e` |

## Remaining integration

Next: add coherent room checkpoints and shared actor/routing updates, author a physically measured mechanism in the room, redraw its geometry, and test ordinary touch/keyboard interaction and restart. Bells, triggered doors, fracture presentation, chapters 4–9 and release qualification remain unfinished. Real-phone testing awaits the user's deferred Sauce reconnection; no new phone, audible-quality or performance result is implied. The full solver's recorded timing failures remain visible and further optimization is deferred by user instruction.
