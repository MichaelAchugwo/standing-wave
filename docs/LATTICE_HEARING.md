# Pipe-lattice hearing investigation

Development after `b9d4f20`, October 14, 2026. **A4 remains failed.** The original measured pipe lattice does not yet support the required hearing distinction for the tested finite point-source sound at all five listening positions. This investigation preserves the physics and detector, records the failed calibration and adds the missing fixture to the verifier. It does not establish a playable pipe-forest chapter.

## Geometry and frequency provenance

`tools/physics/pipe-geometry.ts` now owns the existing P3 geometry, used by both scattering and hearing fixtures: 256 × 192 cells, 32-cell halo, eight rows and ten columns, 12-cell spacing, 4.2-cell radius, first center (72,42). The extraction was compared byte-for-byte with the original generator at `b9d4f20`. Both have 4,560 rigid cells and SHA-256 `bfbb0ab0aeb9cd368fbf0f298cc353a00d8d32d3d5552edbf68212ca7c5b0da3`. A unit test freezes that byte hash. No solver update, physical coefficient or map cell changed in the extraction.

The measured P3 minimum is **13 Hz**. Therefore A4's comparison is **7.8 Hz**, or 0.6 times the measured minimum. P3 separately compares normalized transmission with **9.6 Hz**, 0.6 times its 16 Hz Bragg reference. These are different requirements; the hearing test must not substitute 9.6 Hz.

The first diagnostic used the retained local-refinement report `artifacts/physics/scattering-refined-P3.json`, SHA-256 `5c01e37b305e35449660d4a2abf23b002ada5fea73f668b0d489bcd298860571`. That file contains only the six-point refinement/reference curve. The existing complete 14-frequency clean physics report confirms the same minimum, geometry and 21.300154 dB depth: `artifacts/verification/2026-10-12T09-52-20.672Z/physics.json`, SHA-256 `0ac09cef9dddb7137f1348e4d83ae5e5b7d87f0a8f32985737f2f353dfb28420`. The maintained hearing runner now requires the complete frozen sweep, so an abbreviated refinement report cannot support future qualification. This stricter input validation does not relabel the first failed diagnostic or constitute a new P3 run.

## Protocol fixed before measurement

One point source at cell (48,96) emits a 1.5-second Hann-shaped tone starting at step 14. Record the entire four seconds (240 ticks / 3,360 updates), including onset, source turn-off and the tail. Both frequencies use the same position, amplitude, temporal envelope and timing. Every solve advances the full three-component, five-field Float32 CPU solver at 840 Hz.

Five passive listeners sit at x=192, y=78/87/96/105/114, each with the ordinary 0.75 m ear spacing and unchanged `Hearing`. They receive only their own pose and total ear samples. Five positions guard against interpreting a single spatial cancellation as a useful shelter. Independent empty-room controls run at both frequencies and must remain detectable at every position.

Calibration first runs four physical worlds at source amplitude 0.02: empty/lattice × 13/7.8 Hz. Each world produces five complete ear recordings and observations. Then replay saved ears through the unchanged detector over 81 common scale factors, `10^(-3 + 0.05*i)` for i=0…80. A candidate must satisfy every required detection/nondetection across all positions and empty controls. Rank passing candidates by their worst threshold margin, defined from each stream's maximum `signalPower / max(absoluteThresholdPower, 10*noisePower)` over the entire interval.

This level search is explicit calibration, not independent validation or a held-out population. If a common amplitude exists, the runner performs four **fresh physical solves** at that single level and checks the actual Float32 ears again. Saved-ear scaling alone cannot pass A4. If no candidate passes, retain all levels and fail; do not pick different amplitudes for the two frequencies or omit an inconvenient listening position.

## Failed point-source result

At amplitude 0.02, both frequencies are detected at every lattice listening position. The 13 Hz lattice case has 4–7 detected ticks per position, and 7.8 Hz has 2–8. Both empty controls detect reliably. **None of the 81 common levels passes.** The least-bad tested level, amplitude 0.0141589157, still has a worst margin of **−0.942914 dB**. No amplitude was selected and no physical validation was claimed.

Across the five lattice positions, peak block RMS is about 0.0000963–0.0001046 at 13 Hz, versus 0.0000816–0.0001434 at 7.8 Hz. The comparison tone is weaker at several central positions. Peak times and complete raw traces are retained. A steady plane-wave transmission measurement therefore cannot by itself establish this finite point-source hearing behavior. Angular illumination, finite-lattice bypass and transient/ringing contributions need separate comparisons; the current result alone does not identify their relative causes.

The run completed in **117.176 seconds**, Windows 10.0.26100 x64 / Node 24.19.0, with source/HEAD guards passing. Source fingerprint: `52bd3ba776d6102f5040f0d69e24f8b28094e509b3fe08b02e1c7a2175727fc9`. Ignored report: `artifacts/perception/lattice-point-20261014.json`, SHA-256 `b3dfe721627a4844136be5a493c31483b6ec7b6a50ac6662fd051e9272b2e2ae`. It contains four physical worlds, twenty listener recordings, 4,800 observations and every calibration candidate.

The final point-source repeat binds the complete 14-frequency P3 report and uses the stricter source matching. All four source/final-field hashes, twenty complete ear recordings, 4,800 observations and 81 calibration results match the first run exactly. It again selects no amplitude and fails A4. The repeat took **89.874 seconds**; source fingerprint `a6d0095d2323508749d336e73195a92a671610d9659f016a35e3151df297a37c`. Artifact `artifacts/perception/lattice-point-full-p3-20261014.json` has SHA-256 `cdffe0d39f2ad7185f74c6c12c2ad8a12ca6b1154df7a599c7a3f3a2cd9ac8b3`. This is a fresh probe repeat, not validation at a selected passing amplitude.

## Matched illumination diagnostic

The matched line-illumination diagnostic completed in **101.749 seconds** with source/HEAD guards passing. Of the same 81 levels, 27 satisfy the saved-ear calibration criteria. The selected diagnostic amplitude is **0.000399052463**, with a worst predicted threshold margin of **4.237987 dB**. This uses the same finite temporal envelope and listening positions as the failed point run. Spatial source illumination therefore materially changes the result; this comparison does not isolate finite-edge bypass from angular incidence or prove which contribution dominates. No fresh physical run at the selected line amplitude was performed, and the line diagnostic explicitly remains unqualified.

Line report: `artifacts/perception/lattice-line-diagnostic-20261014.json`, SHA-256 `d4f8703b7ba9ac2c1f8856b7cd995f2c63a80c8d064f07e2e77e3f9d3623ce28`; source fingerprint `61ef1a4e544c7297cd940e20e98017656d11adebbcecd07240cb88ed957ba801`. It retains all four fresh line-source worlds and the complete level scan. Source-pattern/position records were added for this comparison, followed by stricter assessor checks that require identical emitter positions and same-frequency waveform hashes across the empty/lattice controls. Those checks do not alter the physical solves.

Unit checks freeze the prior geometry and reject unmatched amplitudes, source patterns/positions/waveform hashes, wrong frequency pairs, missing listeners, incomplete signals, a detected dip and silent positive controls. Synthetic unit samples test only these rejection rules. The current suite has 163 tests in 31 files; strict typechecking and lint pass. No new full P3, browser, GPU, phone, Colab or clean cumulative verification is claimed.

## Commands and acceptance limits

Run `npm run test:lattice-hearing -- --physics=path/to/full-physics.json --out=artifacts/perception/new-lattice.json`. The full CPU verifier now invokes this against its freshly generated physics report. It retains completed scientific failures and their measurements, but rejects interrupted execution, contradictory status/exit results and passing reports without all four fresh validation worlds. The cumulative gate graph still requires P3 and A1.

The separate diagnostic `node --import tsx tools/perception/lattice-illumination.ts failed-point-report.json unused-line-report.json` replaces the point with P3's tapered line illumination, preserving the finite tone envelope, frequencies, geometry and listeners. It is explicitly unqualified and cannot replace the gameplay-relevant point-source result. Both tools refuse existing output paths and preserve failed execution evidence.

The fixture does not run footsteps, a moving monster, body self-noise, GPU backends, audio output, touch gameplay or a completed chapter. Future level design must demonstrate usable physical shelter and ordinary-input routes. Do not weaken the detector, shorten the scored interval, discard listeners or change source levels separately to create a pass. Real-phone validation and further performance optimization remain deferred under the standing user instructions.
