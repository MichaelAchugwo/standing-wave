# Pressure-driven glass and live barrier geometry

Development started after `2c3ff7fa59decf5ea733fdaf87308ccd7756443c`, October 14, 2026. The initial foundation checks below precede the subsequent Listening Room integration. The authored window and version-3 room checkpoints are described at the end; no new campaign chapter is claimed.

## Physical contract

`GlassMechanisms` reads the summed pressure at one authored cell on each pane. Each original substep updates an exponential mean of pressure squared, with decay `exp(-1 / averagingSteps)`. The pane breaks after `requiredSteps` consecutive samples at or above `thresholdRms²`; falling below resets that exposure count. No pitch label, input verb, source identity or source-class pressure participates in the decision. Opposing attributed fields that cancel in the total cannot break glass.

A pane is a connected group of 1–64 blocked glass cells outside the absorbing halo. There can be at most eight panes, with distinct cells and IDs. The representative sensor must lie on its pane. This is a provisional authored local-level model, not a distributed stress/fracture simulation or a measured real-world glass strength. The fixture's threshold and exposure are not campaign tuning.

Sensors still deliver all fourteen substeps. The trigger records the exact qualifying sample, then geometry changes at the completed tick boundary, before the next field batch. Actuation can therefore follow the trigger by 0–13 original substeps. No substeps are omitted or enlarged. The controller commits its detector clock and broken state only after the backend accepts the opening. An asynchronous failure stops it; pending or failed transactions cannot produce a purported coherent snapshot.

## Live field and collision changes

All three backends expose an opening-only operation. It validates every cell before mutation, accepts only distinct stone/glass cells, and replaces those material IDs with air. Closing barriers is outside this operation. CPU coefficient rebuilding, WebGPU coefficient buffers/bind groups, and WebGL coefficient/index textures all retain the live pressure, velocity, split-pressure state and step count. GPU edits do not reconstruct the field from a CPU readback. Region-based WebGL layouts also rebuild their coverage and invalidate source-region caches.

This preserves the instantaneous field values across a material change. It does not claim conservation of acoustic energy when medium coefficients change. No fracture impulse, debris simulation or prerecorded glass sound is added. Any later sound of breaking must have an explicit physical source model.

The mechanism derives a new collision map from its immutable base plus broken panes. The foundation fixture restores the real player onto that map, retaining its full movement/source state. The subsequent room integration below extends this to both actors, routing, rendering and version-3 checkpoints. Older checkpoint versions 1/2 cannot represent these mechanisms.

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

## Listening Room integration after 2041c49

The quiet room and listener encounter now share an authored window in the upper section of the dividing wall: 36 glass cells, three cells thick and twelve high. The original passage and exit remain. The material map is validated from the same JSON used by the browser and CPU runner. A shared `advanceRoomTick` places glass sensors after the three player/rattle sensors and, where present, the creature's two ears. The blind listener's indices and information boundary are unchanged.

An opening rebuilds both geometry-owning actors together from their complete snapshots, preserving position, movement, sound phase/pulses, items, brain/receipt and voice state. The creature gets a route service over the opened geometry. The browser repaints the material surface when the opening commits; the existing sound reveal still controls visibility. While humming near intact glass, the needle reads that pane's measured energy relative to its threshold. It does not compare the selected note with an authored answer. Restart restores the original geometry and exposure.

Room checkpoint version 3 binds the complete field/material map, player, optional creature, rattle and glass controller to the same authored content hash and tick. Restore derives the effective collision map from the validated broken-pane state, then requires the acoustic materials to match it exactly. Legacy versions 1/2 remain valid for levels without mechanism definitions and cannot omit a required pane. This is coherent in-memory world restoration; persistent saves still record campaign entrances, not arbitrary mid-room positions.

### Authoring measurements and retained failures

The first threshold, 0.0005, failed the intended control: metal-floor footsteps alone opened the pane at step 313, before humming began. A temporary threshold of 1 kept it intact for measurement; the same ordinary movement produced a peak smoothed RMS of 0.002011548269, versus 0.002362972964 with default humming. Raising the threshold to 0.00215 prevented footstep breakage, but default humming exceeded it only briefly and did not satisfy the retained 84-consecutive-sample exposure. Four additional ordinary pitch settings were measured. Settings 0 and 0.2 did not break it; 0.6 and 0.8 did. These are authoring observations, not a pitch-trigger implementation or a claim about all positions and phases.

The final pane uses threshold 0.00215, averaging time 84 samples and required exposure 84 samples. All original field steps, source amplitudes/waveforms, three components and hearing rules remain unchanged. A 260-tick ordinary route walks upward for 36 ticks, right thereafter, and begins humming at tick 120 with setting 0.6. The no-hum control stays blocked at x = 3.9600000000000932 m. The humming world triggers at step 1930, commits at 1932 and crosses to x = 5.357142857143003 m. Each executes 3,640 updates. The same route at 0.8 also opens, later. Loud claps can break this glass too: both existing prototype exit replays open it at step 208, demonstrating that the mechanism is not exclusive to humming.

The first seven authoring reports under `artifacts/gameplay/glass-room-{first,intact-probe,tuned,pitch-*}-20261014.json` retain the exploratory failures and successes with content hashes. The two final reports include full source/runner fingerprints and before/after guards; they are byte-identical across fresh processes. The recorded source fingerprint is `b7b9ff451332f035e6952adbf77b12903cd14e37c584b14f0554143f2dd84d88`; runner hash is `2d082a81c998cd40481f55dc54f27b943d083ea1231a9904cd7020fefb67e0e1`. Later browser-only harness additions have separate build provenance.

All 188 unit tests in 36 files pass. New whole-world tests restore at steps 70 and 700 with and without a creature, comparing subsequent sensor blocks, actor states and final five-field state. Forged geometry, missing mechanisms, mismatched clocks and legacy records for a mechanism level are rejected; restored state owns its data. The initial new tests exceeded Vitest's default five-second timeout while comparing every full array on every tick. They now compare every sensor/actor/decision and full fields at checkpoint/final boundaries, with an explicit thirty-second unit-test budget. No numerical acceptance threshold changed.

The VPS also exhausted system memory during an unrestricted TypeScript attempt and a full unit run. A 192 MB compiler heap and a later 320 MB compile/lint pipeline were insufficient; these failures are not code passes. The complete 188-test run uses a single worker and a 320 MB per-process heap. Typecheck and lint results are recorded separately when complete.

All five shipped-level exit replays pass twice in fresh CPU processes, consume every command and complete without hunt/capture. Their full-state hashes match, including glass exposure and changed geometry in both prototypes. Quiet-room sample count is now 5,096 and encounter count 7,644; the extra sensors are real mechanism samples. The three campaign chapters retain their existing sensor layouts. This is scoped G1/G4 development evidence, not a clean cumulative milestone pass.

| Ignored integration evidence | SHA-256 |
| --- | --- |
| artifacts/glass-integration-unit-20261014.json | `b466f5eeb5a9f3dee04eff866f334b28c69b1c9d78d7c9ea67820f45fe323441` |
| artifacts/gameplay/glass-room-final-a-20261014.json | `3a46c58e656ddb948e63cef1ae5998bf0e98bcbaf02e7366a36602878399ca23` |
| artifacts/gameplay/glass-room-final-b-20261014.json | `3a46c58e656ddb948e63cef1ae5998bf0e98bcbaf02e7366a36602878399ca23` |
| artifacts/gameplay/glass-room-solutions-20261014.json | `6173b987d7be8bd73fe121f971c86a33f99cb80e780bad79fd94c5fa4787ea4f` |

Bells, triggered doors, fracture impulses/debris, chapters 4–9 and release qualification remain unfinished. The field itself is still the audible source; no extra breaking-glass recording is substituted. Real-phone testing awaits Sauce reconnection. The full solver's recorded timing failures remain visible and further optimization is deferred by user instruction.

### Authored GPU worlds and ordinary controls

Both software GPU backends pass the authored 260-tick route through the shared room loop, including ambience and the rattle. Each compares 14,560 total and 43,680 class samples with its independent CPU world. The complete version-3 world is restored at step 1,890 (44 qualifying exposure samples, pane intact) and 2,380 (pane broken). Both preserve decisions/player states, trigger at 1,930, commit at 1,932 and cross. Measured normalized field, total-ear and rattle-energy error is zero; class error is `1.005840504533909e-35`, within the unchanged 0.001 bound. WebGPU uses offscreen drawing; WebGL uses a canvas.

The first four-test browser run passed both numerical worlds and desktop ordinary input but failed the touch no-hum precondition. Its movement ended around y = 1.33 m instead of the CPU route's 1.42 m and, with existing ambience, broke glass at step 1,619. The trace records no clap or hum before the break. Thus the walking control is specific to its recorded path/phase; it does not prove all footsteps leave glass intact. This failure is retained, not reclassified as a phone or numerical pass.

The browser demonstration now approaches with the existing Sneak input so its intended sustained-hum event is separable from travel noise. No physical coefficient, source gain or pane parameter was changed after the failed touch run. A fresh paired CPU quiet route executes 480 ticks per world: 100 ticks upward, right thereafter, hum from tick 340. The no-hum world remains blocked and reaches peak smoothed RMS 0.001593386128; the hum world triggers at 5,183, commits at 5,194 and crosses to x = 5.140773809523483 m. Its source/runner guards pass.

Both corrected browser demonstrations pass using ordinary keyboard or trusted concurrent touch. They require intact glass before humming, then breakage, crossing, actual material-canvas pixel changes and visible Restart restoring both player and intact surface. The sharper setting is selected through the real range input; no game state is injected. Stereo processing consumes nonzero samples. Captures at `docs/shots/glass-open-{desktop,touch}-20261014.png` were inspected: the opened wall is visible and controls fit the portrait layout. The art remains a sparse prototype, and these captures do not establish first-player comprehension or finished presentation. Fake audio output is explicit.

Typecheck and lint pass with a 512 MB process heap. The tested build has source fingerprint `15d9691738b7bb848aba1ccf9824556ca831d958c29a590b0019347ee52291ed`, asset fingerprint `e92b7b08c5ad2741af4ab227e5f6e1e86cdc75e3f54a6f221a9b1d2a6f4f7017`, and 506,000 bytes of assets. It is a dirty development build based on `2041c4962c5610a78728e3900a0391dd6aa3cce5`. Browser-driver and standalone CPU diagnostic changes are outside that build manifest's source scope.

| Ignored browser/follow-up evidence | SHA-256 |
| --- | --- |
| artifacts/glass-room-browser-first-20261014.json | `b7e096dd51d0e5b68f093790ce6e8315269b5e83ebb1e2c15384f0a697ef772d` |
| artifacts/glass-room-touch-first-failure-20261014.zip | `f9710b0f5d5571776f24ec5477a7e34c488180a7aeb28aa082b4091f34901b75` |
| artifacts/gameplay/glass-room-quiet-first-20261014.json | `143238b8eae14494761cf10d8bf0ef3b9929dae042245babdd1c9cdc9f6b90c5` |
| artifacts/glass-room-browser-quiet-first-20261014.json | `ab5500ecef2b6fac3d6a6dd0d94ec529c2c815fd612edf10c8be1cbf19ef9ca6` |
| artifacts/glass-room-build-info-20261014.json | `34e51d155a49ff7f31ce1165b8d9f90b49577474a7f4fc44bb737c52ed8d7491` |

### Final integration regression

The final development build, including the non-glass checkpoint map-ownership correction, passes strict typecheck, lint and the four focused checkpoint/shared-room unit tests. The complete browser suite finishes with **36 passed, one skipped, zero unexpected failures and zero retries** in 394.579 seconds. The skip is the existing Windows SwiftShader WebGPU canvas `mapAsync` failure; offscreen WebGPU numerical tests pass separately. Both authored glass worlds retain the measurements above, all sixteen barrier layouts pass, and the three opening chapters complete through ordinary desktop and emulated-touch controls. Audio output is explicitly fake. The final desktop/portrait glass captures were inspected again.

An earlier full-suite attempt ended without a final report. Its artifacts and explanatory note are retained in `artifacts/glass-room-browser-interrupted-20261014`; they are not passing evidence. The later complete run has an explicit exit-code-zero completion record. The full 188-test unit run preceded the ownership-only correction; the four relevant tests were repeated after it. No other executable source changed between this final build and its browser run.

After the suite, `verifiedBuild` confirms source fingerprint `b0310a319a038c10cc7f532b9637381b0f29eeaf08a29bad1a53c3f36581ac1d` and asset fingerprint `deaf1eb93fde7384e0b6310986299aa1f91feb8ee2be03d26bf4c1556ccf64ad`. The build has 506,003 asset bytes, or **526,365 bytes including its provenance manifest**, and zero banned matches across 36 non-title catalog strings. It is a dirty development build based on `2041c49`, not a clean cumulative milestone run. The immutable SPEC hash remains `5b92a58eab84983ff3a7cb60a2281a32379f0495aa9d2857f5fc82be60c91dba`.

| Final ignored evidence | SHA-256 |
| --- | --- |
| artifacts/glass-room-browser-final-20261014.json | `02b3318e3f508033413722326805ff5efbdd598949a96bd160d13a25fc640808` |
| artifacts/glass-room-final-build-info-20261014.json | `18b6ff8fc6ec021f52f67aa204bf0eac1815f5da6c824e98e23ce8bf4cb28a14` |
