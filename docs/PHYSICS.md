# Production acoustic reference contract

Revision 1, 2026-10-11. This defines M1 before tuning its fixtures. It does not turn the preflight into a production or gameplay pass.

## Variables and update

Cell-centred pressure is `p[n]`; right/down face velocity is normalized as `q = rho_air*c_air*v` and stored at `n-1/2`. Cell density `r` and bulk modulus `k` are relative to air. Face density is the arithmetic mean of its adjacent cells. Stone blocks a face exactly; an exterior rigid face is zero. Walkability remains independent of acoustic material.

With `L = c_air*dt/dx`, first update every face from old pressure, then every pressure from updated faces:

```
qx+ = ax*qx - bx*(p[right]-p)
qy+ = ay*qy - by*(p[down]-p)
p+  = ap*p - bp*((qx+ - qx+[left]) + (qy+ - qy+[up]))
```

For a loss rate `s`, trapezoidal integration gives `a=(1-s*dt/2)/(1+s*dt/2)`. Velocity `b=L/(r_face*(1+s*dt/2))`; pressure `b=L*k/(1+s*dt/2)`. Coefficients are rounded once to Float32; each subtraction, multiplication and addition in the reference is rounded explicitly. Sources are additive precomputed Float32 pressure increments **after** divergence at each integer substep, in supplied stable order. Sensors sample the resulting total pressure before the next substep. No source phase depends on wall time.

All material wave speeds initially equal 30 m/s (`k=r`), with positive density and nonnegative damping. These are effective 2D materials, not claims of measured real-world substances. The normal-interface continuum comparison is `R=(sqrt(r2*k2)-sqrt(r1*k1))/(sqrt(r2*k2)+sqrt(r1*k1))`; actual grid measurements remain mandatory. Metal stores and returns energy as a high-impedance, lightly damped acoustic region. Bells use explicit cavities, not pitch-triggered recordings. [Glass mechanisms](GLASS.md) now read sustained local total pressure and open geometry between completed ticks, preserving the instantaneous field state. Playable-room and campaign integration remain unfinished.

## Absorbing halo

In the halo only, split pressure into `px+py=p`. Update each part from its corresponding divergence, with a cubic coordinate-dependent damping profile; damp x/y face velocity with the same directional profile sampled at its staggered position. Interior pressure keeps the original unsplit arithmetic. Preserve both split fields in snapshots and source decomposition. Add half of a pressure source to each split part inside the halo. The profile starts at zero at the interface. Width 32 cells is a hypothesis until normal/45-degree returned-energy tests pass.

This follows the split-field PML approach, adapted to the pressure decomposition rather than the alternative vector-pressure form discussed by [Symes, Acoustic Staggered Grid Modeling in IWAVE](https://www.ahay.org/RSF/book/trip/asg/paper.pdf). Its reported results are not measurements of this implementation. Rigid termination outside the absorbing layer must be included in the returned-energy test.

## Stability and dispersion

For air, `sin(omega*dt/2)^2=L^2*(sin(kx*dx/2)^2+sin(ky*dx/2)^2)`. Thus `dt_CFL=dx/(c*sqrt(2))`; current `L=0.457142857`, CFL fraction `0.646497629`, below 0.7. For positive density with `k=r` and arithmetic face density, weighted Cauchy–Schwarz bounds the gradient quadratic form by eight times the pressure mass norm, retaining this conservative bound. Passive damping is nonnegative. PML stability still needs direct long-run evidence.

Analytical phase and group velocities are diagnostics, not substitutes for the pulse gate. Freeze the speed fixture with an exactly-20-cell carrier plus a longer carrier, axis and diagonal propagation, a narrow Gaussian envelope, and measured packet displacement. Do not move the shortest packet to an easier wavelength after observing an error.

## Energy diagnostic, fixed before measurement

In a lossless rigid domain define `q_next=q-L/r_face*G(p)`. Summation by parts (`D=-G^T`) gives the leapfrog invariant

`E = 1/2 sum(p^2/k) + 1/2 sum(r_face*q*q_next)`.

The velocity product couples the two half times around the pressure time. Report separately the synchronized physical diagnostic `H=1/2 sum(p^2/k)+1/2 sum(r_face*((q+q_next)/2)^2)`. Their difference is the known positive correction `H-E=L^2/8 sum((G p)^2/r_face)`. Reporting an oscillating unaligned `p^2+q^2` as conserved energy would be incorrect. Multiply by `dx^2` for the normalized area integral. The invariant is not claimed in lossy/PML or driven runs.

P5 uses a nonzero broadband seeded state in a 32-by-24 rigid box, no absorption, 100,000 actual updates, finite assertions on every update, and energy samples every 100 steps. Drift is the maximum absolute deviation from initial E divided by initial E, not only endpoint drift. Freeze the trend rule: a positive least-squares slope is a detectable upward trend only if its projected full-run rise exceeds `1e-4` of initial energy **and** the last quarter mean exceeds the first quarter mean by that amount. This rounding-resolution criterion is 100 times tighter than the 1% drift limit; report slope, projected rise and quarter means even when no trend is detected.

## Remaining fixture definitions and integration

Double-slit: resolve orders +/-1 and +/-2 on an arc at least ten slit spacings away, compare `sin(theta)` with `m*lambda/d`, record aperture dimensions, fitted peaks and both signs. Pipe lattice: at least six rigid square-lattice rows, power integrated over a transmitted aperture and divided by a no-lattice run at each swept frequency; preserve the complete curve and the `0.6*c/(2a)` reference. These geometries and time windows must be fixed in maintained fixture code before accepting measurements.

Absorption and material tests use separated incident/reflected windows or a larger-domain reference, recording both traces and all material values. No successful gate may come from zero excitation, a point cancellation, or a stubbed result. Source attribution includes p, both velocities and both halo splits; ears and mechanisms use their sum. Geometry edits apply to all components at the same integer step.

Gameplay remains after all CPU gates, full GPU parity and full-workload feasibility. GPU fusion must evaluate sources, halo/material terms and sensor histories at every original substep. Preserve the full 704-by-576 capacity, Float32 state, three components and fourteen substeps per tick on PC and phones; 60 fps / p95 <=16.7 ms stays unchanged.


## Frozen first propagation/scattering fixtures

P1 uses actual periodic CPU grids: 1024 x 1 for the axis and 1024 x 1024 for the diagonal. A planar Gaussian packet has 96-cell envelope sigma and carriers of exactly 20 and 40 cells along its propagation direction. Face/time-staggered velocities initialize a travelling packet. Fit circular pressure-energy-centroid displacement at steps 0,20,...,240; retain the complete trace and fit residual. Translation symmetry permits reading one complete row of the diagonal solution; all cells still advance through the ordinary two-dimensional solver. The analytical dispersion predictions are recorded separately from measured transport.

P6 uses a 1536 x 1 rigid-ended line, a 24-cell carrier/24-cell sigma packet centered at cell 256, a material half-space beginning at 768 and a sensor at 512. Incident samples are steps 200–899; reflected samples 1100–2099. Subtract the independently executed air trace and divide reflected peak by incident peak. Run and record every defined material, including air. The far-end return is outside the measured window.

P4 compares a 256 x 256 field with 32-cell, 120/s cubic PML against a 512 x 512 reference using the same left/top interface. Initialize identical travelling packets centered at (96,96), carrier 24 cells, along/transverse sigmas 16/24, at 0 and 45 degrees. Run 900 updates, compare p/v throughout the shared interior every ten updates, and take the maximum difference-energy/initial-incident-energy ratio. This retains numerical return over the whole observation interval and includes the corner. The larger right/bottom boundary cannot return into the observation region during this window. This one spectrum does not establish the complete eventual authored band.

P2's first maintained fixture has a one-cell rigid baffle with one-cell slits separated by 30 cells, a 12-cell wavelength (32 Hz), and a 300-cell-radius arc. The domain is 448 x 704 with 32-cell PML. The source is an independently driven plane 36 cells before the baffle, ramped for 420 steps. Measure after 1800 steps for 525 steps (20 cycles), on angles -70 to +70 degrees at 0.25-degree spacing; fit a parabola around each local intensity maximum in fixed +/-7-degree windows around the four predictions. An unresolved/nonlocal maximum fails; it cannot be replaced by an expected angle.

P3's first maintained candidate is a square lattice with spacing 12 cells, radius 4.2 cells, eight rows and ten columns. Its Bragg reference is 16 Hz; the reference transmission is measured at 9.6 Hz. Sweep 12–20 Hz in 1-Hz increments and preserve the entire curve. The 256 x 192 field has 32-cell PML, source x=48, first pipe centre (72,42), sensor x=192 and aperture y=[66,126). At every frequency run independent empty/lattice fields, ramp six cycles, warm up eighteen cycles, and measure ten cycles. Integrate signed, spatially and temporally aligned p*vx over the aperture. Geometry is a candidate until the centre/depth tests pass; failed curves must remain in evidence.

## Initial measured CPU results (development tree)

Report `artifacts/physics/propagation-first.json` passed P1, P4, P5 and P6; P2/P3 were not yet executed in that report. P1 maximum relative error was 0.00978984 (axis) and 0.00360564 (diagonal). P4 maximum returned difference-energy fractions were 0.0000449998 (normal) and 0.0000209995 (45 degrees), both below 0.01. These are CPU physics observations, not GPU parity or phone performance.

| Material | Density / bulk ratio to air | Loss /s | Measured pressure-amplitude reflection |
| --- | --- | ---: | ---: |
| Air | 1 / 1 | 0 | 0 |
| Stone | rigid face | 0 | 0.991183 |
| Metal | 16 / 16 | 0.15 | 0.874563 |
| Moss | 1 / 1 | 60 | 0.005318 |
| Curtain | 1 / 1 | 24 | 0.002073 |
| Water | 2 / 2 | 2 | 0.330109 |
| Glass | 6 / 6 | 0.5 | 0.707922 |

These values are the effective numerical medium at the specified pulse, not broadband measured properties of physical substances. Cavity build-up/ring-down, glass thresholds and gameplay audio still require integration tests.


### Slit metrology correction, retaining the failed first run

The first three-point local-maximum fit failed P2: worst relative sin-angle error **0.0364893**, above 0.03 (`artifacts/physics/scattering-first-P2.json`). It remains a failure. Its raw arc intensity contains small ripples from bilinear spatial sampling, so three adjacent angular samples can select different tiny local maxima within a broad physical lobe. Offline fits over several fixed window widths revealed unstable narrow fits; no solver coefficient, geometry, source wavelength or gate threshold was changed.

Before repeating the field experiment, added independent metrology tests using a sampled pair of analytic outgoing point-source phasors on the same grid/arc and a deliberately displaced peak. The revised method uses quadratic least squares over **every** +/-3, +/-4 and +/-5-degree window, at **every** 0.25, 0.125 and 0.0625-degree angular spacing. All nine estimates for all four noncentral orders must satisfy the unchanged 3% bound; no favorable window is chosen after the run. The independently synthesized fringes are recovered within 0.5% at every combination; displaced data remains displaced, and missing maxima fail. Fit curvature, residuals and all estimates are retained. This is a documented measurement-method correction; the original failed fit is not relabeled a pass.

The coarse pipe sweep found its minimum at 13 Hz (18.75% below the 16 Hz Bragg reference), 21.300 dB below the 9.6 Hz comparison transmission. That coarse centre is too near the acceptance boundary to rely on 1-Hz sampling. Refinement adds 12.5, 12.75, 13.25 and 13.5 Hz while retaining the complete original range and empty-domain normalization. Do not freeze the geometry until the refined centre is resolved.


### Refined scattering and cavity observations

The fresh refined slit run passed every combination: maximum relative sin-angle error 0.0259363355. The refined lattice run retained its minimum at 13 Hz, with adjacent 12.75/13.25-Hz measurements; the half-bin centre interval [12.875,13.125] lies inside the allowed [12.8,19.2] Hz. Final maintained sweeps retain 12–20 Hz and those refinement points. Development reports are `artifacts/physics/scattering-refined-P2.json` and `scattering-refined-P3.json`. Clean cumulative verification is still required.

The supplementary cavity is a closed 32 x 24 metal-medium box. A point pressure drive excites it for eight seconds, then stops for eight seconds. Projection of the **summed three-component field** onto its spatial fundamental measures the response; there is no source-frequency matching in the measurement. The discrete fundamental is 5.99809381 Hz. Compare resonant driving with 1.4 times that frequency. Fixed checks require late driven RMS above three times the first-second RMS and above three times detuned RMS, plus ring-down within 5% of exp(-0.15*t). The initial result passed: driven/early RMS 8.24, resonant/detuned RMS 57.57, and six-second decay ratio 0.406415 versus 0.406570 predicted. This establishes the field response used by future mechanisms, not completed bell/glass gameplay.

A short full-size 704 x 576, three-component, 32-cell-halo CPU measurement (debug finite scans outside the timed region) produced 20.29 million component-cell updates/s. At 840 steps/s this is about 50.36 times slower than realtime. A five-minute maximum-grid replay projects to 4.20 hours; 100 such replays to 419.7 hours. These are throughput extrapolations, not executed campaigns. The readable oracle is suitable for current focused fixtures; a compiled/WASM implementation deserves a separate exact-rounding cross-check before large replay corpora. No compiler was installed or alternate arithmetic substituted. GPU compute is required for interactive play.

Reproduce all CPU gates with `npm run test:physics -- --out=artifacts/physics/full.json`. Generate diagnostic plots with `python tools/physics/plot.py artifacts/physics/full.json` (matplotlib required). The cavity integration check also fails the process if its declared criteria fail. The maintained verifier requires the complete unique six-entry ledger and retains future gameplay/performance gates as incomplete.

### Shared pipe geometry and hearing follow-up — October 14

The unchanged P3 map generator now lives in `tools/physics/pipe-geometry.ts`, shared with A4. Its 4,560 rigid cells are byte-identical to the previous generator: SHA-256 `bfbb0ab0aeb9cd368fbf0f298cc353a00d8d32d3d5552edbf68212ca7c5b0da3`. This refactor does not change the plane drive, sweep, flux calculation or existing P3 thresholds; it is not a fresh P3 measurement.

The [finite point-source hearing investigation](LATTICE_HEARING.md) fails across five fixed receiver positions, despite the earlier passing steady plane-wave transmission measurement. A4 compares 13 Hz with 7.8 Hz, while P3's reference is 9.6 Hz. Matched finite line illumination gives a promising calibration range, establishing sensitivity to spatial illumination but not proving a gameplay shelter or the sole cause of the point-source failure. Preserve both results and require fresh physical qualification of the final authored geometry/source conditions.

The later corridor diagnostic retains every pipe cell but adds stone rows at y=36/156, with matched empty-corridor controls. Its full 14-frequency sweep moves the minimum to 16 Hz and measures 28.120284 dB depth relative to 9.6 Hz, satisfying the numerical P3 criteria. Finite point-source hearing at this new 16/9.6 Hz pair then passes in fresh full three-component worlds. The fixed-13/7.8-Hz corridor attempt remains a failure. Default P3 geometry and solver coefficients are unchanged. These walls extend through the domain ends and are not yet an authored map; the experiment does not isolate bypass from changed reflections/modes. Spectrum inputs now enforce matching enclosures. [Raw evidence, hashes and limits](LATTICE_HEARING.md).

### Dynamic authored glass — later October 14

[GLASS](GLASS.md) now includes the Listening Room's measured pane, shared physical tick, collision/routing changes and complete checkpoints. Both software GPU worlds independently reproduce its break/crossing and partial/broken restoration through the actual authored room and ambience. All original field steps, material constants, source amplitudes and three-component state remain; only this pane's provisional threshold was authored from local measurements. Noise during movement and loud claps can also break it. This is a field-driven material transition, not a distributed fracture/energy-conservation claim; fracture impulses and finished audible presentation remain open.

### Externally driven bell cavity — later October 14

[BELLS](BELLS.md) adds a narrow-neck metal-filled cavity driven from playable air by the unchanged player hum. Its independent matched-control audit measures 5.75-times build-up, 34.82-times detuned separation and 51.8% retained RMS three to four seconds after release. The empty control's external tail is much weaker and the silent world is zero. There is no internal oscillator or note-triggered source. An idealized door latch reads sustained local total pressure and opens existing stone cells at a completed tick boundary; the active field continues through the changed geometry. The separate chamber avoids promoting the failed original-room placement. Source/material constants, step rate and numerical acceptance bounds are unchanged; human audio quality and campaign application remain open.
