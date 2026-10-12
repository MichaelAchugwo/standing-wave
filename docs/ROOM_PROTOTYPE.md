# Listening Room development prototype

Updated 2026-10-12. This is partial M3 development while M2 performance remains open. It is not the completed Listening Room or a release acceptance result.

## Run

Run `npm run build`, then `npm run preview`, and open `/room.html` on the printed loopback origin. Nested static hosting works. Enter room initializes the selected backend; Automatic chooses an available WebGPU adapter, otherwise WebGL2. A failed initialization can be retried with an explicitly selected API. The built manifest is required; use the built preview for this page.

PC controls: WASD/arrows move, Shift sneaks, Space runs, left click the field claps, right click held on the field hums, wheel changes pitch. H is an additional hum alias. Touch controls provide a direction pad, Sneak, Run, Clap, Hum and pitch slider. Hold movement and Hum together. Sneak takes priority over Run. Pointer release/cancel/lost capture clears that pointer; pause, blur and leaving the page clear held input. Resume is explicit.

## Implemented pipeline

`src/game/player.ts` consumes the common normalized commands. Circle collision and deterministic x-then-y wall sliding execute at every acoustic substep. Movement distance emits material-dependent footsteps. Clap and footsteps are windowed physical sources; hum has continuous phase and a 28-substep attack/release. Every player source enters attribution component 0 through the ordinary solver source path. No prerecorded sensor signal substitutes for the field.

The player prepares the next 14 substeps, submits them through `AcousticTicks`, and commits state only after the complete finite sensor block arrives. Backend failure preserves the last committed player state and stops the room. One outstanding batch prevents overlap. Slow execution slows simulation; this page never labels that as real-time performance.

Authoring constants are provisional and common to PC/phone: radius 0.18 m, walk 1.8 m/s, sneak 0.65 m/s, run 3.4 m/s, stride 0.6 m; hum spans 6–32 Hz. Separate floor data controls footstep gain, independent of wall acoustic material. The prototype has metal/water floor regions and a dividing wall with an opening. These are authoring values, not a change to the acoustic propagation contract.

The room is 96 × 64 authored cells including an eight-cell halo, at the common 5/64 m cell size. It uses all three attribution classes, Float32 state, all five acoustic fields and 840 substeps/second of simulation time. Full-size performance remains tested separately at 704 × 576. Two fixed probes currently supply diagnostics; they are not moving ears.

## Verification scope

Five player unit tests cover replay, normalized motion, wall collision, floor/speed source gains, sneak priority, delayed/failed sensor transactions, and actual CPU field attribution. The browser integration test uses nested hosting, keyboard/mouse clap, concurrent emulated touch, cancellation, pause/resume and synthetic blur. Software Chrome and emulated touch do not establish real-phone acceptance.

The additional GPU comparison drives the same ordinary player implementation on CPU and GPU for 56 ticks / 784 substeps / 2,352 sensor samples. It checks identical player states, exact sensor intervals, all five final acoustic fields and sensor errors against a fixed corpus-wide CPU peak. The original three 1,000-step parity scenes remain required. Local WebGPU/WebGL2 observed zero error; all three physical phone/backend combinations passed the 0.1% criterion. See FULL_SOLVER_OPTIMIZATION.md for timing and report checksums.

Physical UI checks and their failures are recorded below. They use the actual prototype and require trusted simultaneous touch events, movement and hum, release clearing, completed pause boundaries and resumed ticks. Direct WebDriver delivery is separately fingerprinted and does not test hosting/network/CSP. No audio, orientation/lock, long-duration touch, or full gameplay acceptance is inferred.

## Unfinished

Audio output, moving ear probes, throw/pickup/items, hiding/interact, mechanism/rattle needle, dark surface reveal, exit objective, monster, checkpoint restore and automatic graphics recovery remain unfinished. The field/wall drawing is a developer visualization. The phone pitch slider exists but simultaneous pitch adjustment has not yet received physical-device coverage. Full-size 60 fps, thermal stability, representative current-midrange coverage and Iris Xe performance remain unproven. M2 and M3 stay open.

## Physical input attempts

On 2026-10-12 the final room build (source fingerprint `70e73aee58a1bd7de367616ec5d789bf3930c24755a0f2c6b653350ebae8c435`) passed all six control checks on **iPhone 15 / iOS 26.7 / Safari / WebGPU** and **Galaxy S23 FE / Android 16 / Chrome / WebGL2**. Both reports confirm build matching, trusted start/clap/pause clicks, simultaneous trusted movement/hum contacts and owned-session cleanup. This is a short input/physics integration result, not complete phone-game acceptance.

The first iPhone attempt incorrectly treated CSS viewport coordinates as native screen coordinates. It touched Run instead of the requested controls, and provider web clicks were untrusted. The second attempt used native accessibility rectangles for simultaneous touches, which passed, but `nativeWebTap` misdirected the scrolled Pause click to Clap. The final helper targets native accessibility elements for every iPhone button and uses their native rectangles for multi-touch; all checks passed. These failures were in the automation path, but are retained as failed attempts, never relabeled passes. No Simulator or page-dispatched input replaced physical actions.

The first Android pass predates the final PC mouse/key bindings. The final Android rerun uses the same room build as the successful iPhone run. Final native helper records its own SHA-256 separately from the outer runner. Earlier reports omit that extra helper digest. The first failed iPhone report did not calculate build matching after its input failure; the corrected runner calculates it in `finally`, and subsequent attempts report true.

Ignored reports under `artifacts/room/`:

| File | Result | SHA-256 |
| --- | --- | --- |
| android-controls-20261012.json | Earlier six-check pass | `839ab18fce5eeee51e651d23ef1db05fe928d247b62782d1adddee3bd4eba3b1` |
| iphone-controls-20261012.json | Failed touch coordinates | `1754cf2148089138c787d550939e6e341d98f0ac19aa38d33e1bf934c1d03e99` |
| iphone-native-controls-20261012.json | Trusted concurrent touch passed; Pause failed | `2b0102ac89deca9a8ebc480598e30edc52b920571dba1de598950a45cd634083` |
| iphone-native-all-controls-20261012.json | Final pass | `96042ae12e5048fd86c1e5c897883dd438e3e9601a370d26633151ff022107dd` |
| android-current-controls-20261012.json | Final pass | `d3733442b3a054cb09ea01158e4a38368af5626cb23c5124e42f10c3e6fe9e33` |

All five sessions confirmed cleanup. The final bounded inventory found **35 matching full/room solver jobs, zero active** among the latest 100 RDC results. Saved inventory: `artifacts/sauce/player-room-final-inventory-20261012.json`. Credentials, provider identifiers and raw reports remain outside Git.
