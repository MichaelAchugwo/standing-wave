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

All material wave speeds initially equal 30 m/s (`k=r`), with positive density and nonnegative damping. These are effective 2D materials, not claims of measured real-world substances. The normal-interface continuum comparison is `R=(sqrt(r2*k2)-sqrt(r1*k1))/(sqrt(r2*k2)+sqrt(r1*k1))`; actual grid measurements remain mandatory. Metal stores and returns energy as a high-impedance, lightly damped acoustic region. Bells use explicit cavities, not pitch-triggered recordings. Glass geometry changes remain driven by future total-field mechanisms.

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
