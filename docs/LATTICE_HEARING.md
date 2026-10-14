# Pipe-lattice hearing investigation

Development after `b9d4f20`, October 14, 2026. **Default A4 remains failed; a later corridor diagnostic passes the physical hearing distinction.** The original open pipe layout does not support the required finite point-source distinction at all five listening positions. Adding corridor walls shifts the measured transmission minimum, and fresh hearing solves at that new frequency pass. This investigation preserves the physics and detector and retains every failed candidate. It does not establish a playable pipe-forest chapter or cumulative qualification.

## Geometry and frequency provenance

`tools/physics/pipe-geometry.ts` now owns the existing P3 geometry, used by both scattering and hearing fixtures: 256 × 192 cells, 32-cell halo, eight rows and ten columns, 12-cell spacing, 4.2-cell radius, first center (72,42). The extraction was compared byte-for-byte with the original generator at `b9d4f20`. Both have 4,560 rigid cells and SHA-256 `bfbb0ab0aeb9cd368fbf0f298cc353a00d8d32d3d5552edbf68212ca7c5b0da3`. A unit test freezes that byte hash. No solver update, physical coefficient or map cell changed in the extraction.

The original open-layout P3 minimum is **13 Hz**. Therefore its A4 comparison is **7.8 Hz**, or 0.6 times the measured minimum. P3 separately compares normalized transmission with **9.6 Hz**, 0.6 times its 16 Hz Bragg reference. These are different requirements; the open-layout hearing test must not substitute 9.6 Hz. The later corridor experiment below has its own measured minimum and corresponding hearing pair.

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

Unit checks freeze the prior geometry and reject unmatched amplitudes, source patterns/positions/waveform hashes, wrong frequency pairs, missing listeners, incomplete signals, a detected dip and silent positive controls. Synthetic unit samples test only these rejection rules. At this point the suite passed 163 tests in 31 files, with strict typechecking and lint. The later corridor results below have separate evidence; no browser, GPU, phone, Colab or clean cumulative verification is claimed for this investigation.

## Commands and acceptance limits

Run `npm run test:lattice-hearing -- --physics=path/to/full-physics.json --out=artifacts/perception/new-lattice.json`. The full CPU verifier now invokes this against its freshly generated physics report. It retains completed scientific failures and their measurements, but rejects interrupted execution, contradictory status/exit results and passing reports without all four fresh validation worlds. The cumulative gate graph still requires P3 and A1.

The separate diagnostic `node --import tsx tools/perception/lattice-illumination.ts failed-point-report.json unused-line-report.json` replaces the point with P3's tapered line illumination, preserving the finite tone envelope, frequencies, geometry and listeners. It is explicitly unqualified and cannot replace the gameplay-relevant point-source result. Both tools refuse existing output paths and preserve failed execution evidence.

The fixture does not run footsteps, a moving monster, body self-noise, GPU backends, audio output, touch gameplay or a completed chapter. Future level design must demonstrate usable physical shelter and ordinary-input routes. Do not weaken the detector, shorten the scored interval, discard listeners or change source levels separately to create a pass. Real-phone validation and further performance optimization remain deferred under the standing user instructions.

## Corridor comparison — later October 14

The next diagnostic adds stone rows at y=36 and y=156 across the domain, leaving every pipe cell unchanged. The walls close the paths outside the finite array; the matched no-pipe controls contain the same walls. The source, five listening positions, tone envelope, four-second interval and 81-level calibration are unchanged. These diagnostic walls extend through the domain ends and are not yet an authored gameplay map. They also alter reflections and supported modes, so the comparison cannot isolate bypass alone.

All four full CPU worlds complete, but no common level passes at 13/7.8 Hz. At the 0.02 probe amplitude, the dip tone is detected for 14–16 ticks per lattice position and the comparison tone for 17–22. The best tested level, amplitude 0.00251785082, still has a worst margin of −1.183723 dB. No passing amplitude was selected or physically validated. Closing the side routes therefore does not rescue this fixed-tone candidate.

The run took 85.093 seconds and passed source/HEAD guards. Source fingerprint: `1af18ebfad995350eba31beba21e8823066cc1afbd8bb0bbd73eb04cd7cdea50`. Artifact: `artifacts/perception/lattice-corridor-20261014.json`, SHA-256 `f22b44be97315bdd9e5eab51aaf99668e5c7b0b707a58f1b079e335ec3a97667`. The corridor material hashes are `90b87334bee25a75f31c5bb5fb96bdc0205ec2fbe8cd2177261ffb3ba826fd01` with pipes and `c429dd0998982207bd5bb48e8b9df7339cbdf262aa810fab0986e0f305c0dfaf` without them. A separate full transmission sweep is required to locate the modified layout's actual dip; the original accepted P3 map remains the open layout.

Reproduce the fixed-tone diagnostic with `node --import tsx tools/perception/lattice-corridor.ts failed-point-report.json unused-corridor-report.json`. Run the corridor's full spectrum with `node --import tsx tools/physics/corridor-run.ts unused-spectrum-report.json`. Both commands retain source provenance and explicitly avoid promoting the modified geometry into default P3/A4 qualification.

The corridor's full 14-frequency transmission sweep completes and satisfies P3's numerical criteria: its minimum moves to **16 Hz**, exactly the Bragg reference, with **28.120284 dB** depth relative to 9.6 Hz. The fixed 13/7.8 Hz hearing failure above is therefore not a hearing test at the modified layout's measured minimum. A new hearing comparison must use 16/9.6 Hz. This is a measurement-driven frequency selection, not deletion or relabeling of the previous failure.

The spectrum run took 257.607 seconds with finite assertions on every update and both source/HEAD guards passing. Artifact `artifacts/physics/pipe-corridor-full-sweep-20261014.json` has SHA-256 `59c3e1af2a9db3397e16c84bb77359772cbf6da3c1dfd9455c6905a21b02a85b`; source fingerprint `a9182793bfb4ad712eb61bb0f9f8e0ed08e986f5e70ed1b3e17866d5a9b4240c`. Each frequency has its own empty-corridor normalization, the existing warm-up/measurement periods and the same signed aperture-flux method. Source cells are restricted to the air inside the corridor and taper at its sides, avoiding emission into stone. The original default open-layout fixture is unchanged.

Pass the completed spectrum as a third argument to `lattice-corridor.ts` to derive the hearing pair from its measured dip. The runner checks the complete frequency list, corridor identity and reported minimum, and preserves the input report checksum. A passing spectrum alone does not establish point-source hearing, ordinary footsteps or a completed chapter.

### Fresh hearing validation at the measured corridor minimum

The matched **16/9.6 Hz** run completed in **167.327 seconds**. Ten of the 81 common amplitudes satisfy the saved-ear calibration. The selected shared amplitude, **0.007962143411**, has a predicted worst threshold margin of **1.283032 dB**. Four fresh full three-component physical worlds at that amplitude then reproduce the required distinction at every listener, with measured worst margin **1.283035 dB**:

| Physical world | Detected ticks at y=78/87/96/105/114 |
| --- | --- |
| Empty corridor, 16 Hz | 13 / 9 / 11 / 9 / 13 |
| Empty corridor, 9.6 Hz | 10 / 12 / 11 / 12 / 10 |
| Pipe corridor, 16 Hz | 0 / 0 / 0 / 0 / 0 |
| Pipe corridor, 9.6 Hz | 8 / 9 / 9 / 9 / 8 |

All eight probe/validation worlds use the same five listener positions, finite envelope, source position and four-second interval. They retain forty complete ear streams, 9,600 observations, source/final-field hashes and all calibration candidates. Source/HEAD guards passed. Artifact `artifacts/perception/lattice-corridor-measured-dip-20261014.json` has SHA-256 `609f615e8053857118b9c203dcd7b7f79019ff3a9c8267eb369e3935ae94ca72`; source fingerprint `9aa84ee03baf833bf545b50f1fa634f615d706c9a2c8e78b22d2803d03c98e2d`, base commit `d783a9e734861b23ee9a8cc62a9e533a8b8620d9`. Independent replay of the twenty fresh validation ear streams exactly reproduces every recorded assessment.

This is a calibrated numerical candidate with a modest margin, not an independent held-out robustness study. The original open-layout and fixed-13-Hz corridor failures remain intact. The corridor spectrum/hearing tools explicitly record `qualified: false`; default P3/A4 fixtures and the cumulative ledger are unchanged. Ordinary walking emits a different short pulse, and the walls currently extend into the halo rather than conforming to the authored-level schema. Authored geometry, footsteps, moving listeners, ordinary-input routes and platform coverage still require testing before this can support a chapter.

The maintained `measuredPipeDip` reader now validates both runners' geometry, complete sweep, positive finite ratios, numerical P3 criteria and recorded minimum. It rejects a corridor spectrum supplied to the open hearing fixture and vice versa; legacy spectra without an enclosure field mean only the original open map. Checks against both retained measured spectra pass. Regression tests reject crossed enclosures, changed radius, incomplete/nonfinite curves, a false minimum and failed criteria. These reader changes occur after the physical run and do not rewrite its source fingerprint or imply a new solve.

### Research informing the next geometry candidate

Chen, Kuo and Ye report that partial acoustic band gaps can guide sound along directions that still permit propagation. This supports investigating angular transmission in addition to finite-edge paths; it does not prove our particular failure mechanism. [Author manuscript, Applied Physics Letters 85 (2004)](https://arxiv.org/abs/cond-mat/0403749).

The publisher's abstract for *Full Band Gaps of Sonic Crystals Made of Acrylic Cylinders in Air* reports full gaps above a 0.44 filling ratio in its modeled structures and a matching finite-array experiment. The original ideal-circle ratio here is approximately 0.385 (the actual discrete pipe cells occupy 57/144 ≈ 0.396 per unit cell). That makes a denser square array a motivated **untested candidate**, rather than justification for claiming an omnidirectional gap in the current geometry. The paper's full methods were inaccessible through the web tool; no universal threshold or direct validation of our discretization is inferred. [Publisher abstract, Japanese Journal of Applied Physics 41 (2002)](https://doi.org/10.1143/JJAP.41.3170).
