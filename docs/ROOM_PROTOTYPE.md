# Listening Room development prototype

The [chapter-seven chamber and gallery](CHAPTER7.md) combines the enclosed cavity/door, glass gallery, portable bell and moving listener as authored JSON at `room.html?draft=7`. It uses the shared full solver, audio and ordinary controls. It remains separate from campaign progression and does not qualify the full chapter.

The [Pump Hall](MACHINE_ROOM.md), linked as **Try the pump hall**, combines the physical machine source, listening creature and cloak in a shared playable room. Its entrance excludes the creature by body clearance. The route is a development draft; it does not unlock or stand in for chapter 6.

The [cloak rehearsal](CLOAK.md) is available through **Try the cloak** or `room.html?cloak=1`. It adds a one-use temporary muffling item at the entrance, ordinary keyboard/touch interaction and coherent restart. It is a safe development room, not the planned chapter-six encounter.

The [hand-bell rehearsal](HAND_BELL.md) is available through **Try the hand bell** or `room.html?handbell=1`. Hold Q or **Place bell**, aim nearby and release to place and strike a passive ringing object. Cancellation or obstructed placement retains it. The bell blocks movement and stays where placed; Restart gives it back. This room is a safe item rehearsal, with complete-world ownership/restoration support, not a completed chapter-seven decoy encounter.

Updated 2026-10-14. This is partial M3 development while M2 performance remains open. It is not the completed Listening Room or a release acceptance result.

The title screen now starts the separate [authored opening halls](CAMPAIGN.md). They share this runtime, with level-specific cell maps, aspect ratio, sensors, actors, input logs and entry checkpoints. `/room.html` retains the original sandbox; it is not silently relabeled chapter 1.

The sandbox now includes an authored dripping pipe, heard and revealed through the physical world-sound field. Its repeat phase follows the solver clock across pause and restore. [Ambient implementation and checks](AMBIENT.md) describe the scheduler and provisional machinery source; the encounter and current campaign halls retain empty ambient schedules.

The upper dividing wall now contains [pressure-driven glass](GLASS.md). Sneak toward it and hum while moving the deep/sharp control; the nearby needle reads the pane's actual field energy. Sustained sound can open it, and the resulting gap changes both propagation and movement. Loud claps or sufficiently strong travel noise may also break it. Restart restores the intact pane. The shared room tick, actor/navigation update, surface redraw and version-3 checkpoints are implemented; extra fracture sound/debris and campaign mechanisms remain unfinished. Existing prototype exit replays still complete.

## Run

Run `npm run build`, then `npm run preview`, and open `/room.html` on the printed loopback origin. Nested static hosting works. Enter room initializes the selected backend; Automatic chooses an available WebGPU adapter, otherwise WebGL2. A failed initialization can be retried with an explicitly selected API. The built manifest is required; use the built preview for this page.

The separate [listener encounter](ENCOUNTER.md) is at `/room.html?encounter=1`, also linked before entering the quiet room. It adds a moving acoustic monster, physical moss linings, contact/respawn and a coherent encounter checkpoint. Use WebGL2 on this Windows software host; forced WebGPU canvas currently reproduces a native instance failure in both rooms. Neither prototype is an accepted campaign chapter.

PC controls: WASD/arrows move, Shift sneaks, Space runs, left click the field claps, right click held on the field hums, wheel changes pitch. H is an additional hum alias; Q holds/releases a throw toward the pointer and E interacts. Without a fresh pointer aim since the last throw, Q (and a Throw tap without a drag) aims 2.5 m along the current run's last movement direction; see [CHECKPOINTS.md](CHECKPOINTS.md#directional-default-aim). Touch controls provide a direction pad, Sneak, Run, Clap, Hum/pitch slider, hold/drag/release Throw and Pick up / hide / use. Hold movement and Hum together. Sneak takes priority over Run. Pointer release/cancel/lost capture clears that pointer; canceled throws do not launch. Pause, blur and leaving the page clear held input. Resume is explicit and waits for the audio worklet's first render.

Keyboard defaults also include C to clap, [ / ] for deeper/sharper and P to pause/resume. [Keyboard controls](KEY_CONTROLS.md) offers saved main/secondary bindings and reset. Opening/editing that panel pauses play and cancels held inputs; resume explicitly after closing it. Touch and mouse actions remain available regardless of the saved keys.

## Implemented pipeline

`src/game/player.ts` consumes the common normalized commands. Circle collision and deterministic x-then-y wall sliding execute at every acoustic substep. Movement distance emits material-dependent footsteps. Clap and footsteps are windowed physical sources; hum has continuous phase and a 28-substep attack/release. Every player source enters attribution component 0 through the ordinary solver source path. No prerecorded sensor signal substitutes for the field.

The player prepares the next 14 substeps, submits them through `AcousticTicks`, and commits state only after the complete finite sensor block arrives. Backend failure preserves the last committed player state and stops the room. One outstanding batch prevents overlap. Slow execution slows simulation; this page never labels that as real-time performance.

Authoring constants are provisional and common to PC/phone: radius 0.18 m, walk 1.8 m/s, sneak 0.65 m/s, run 3.4 m/s, stride 0.6 m; hum spans 6–32 Hz. Separate floor data controls footstep gain, independent of wall acoustic material. The prototype has metal/water floor regions and a dividing wall with an opening. These are authoring values, not a change to the acoustic propagation contract.

The room is 96 × 64 authored cells including an eight-cell halo, at the common 5/64 m cell size. It uses all three attribution classes, Float32 state, all five acoustic fields and 840 substeps/second of simulation time. Full-size performance remains tested separately at 704 × 576. Two ear probes now follow the player at every substep with a fixed horizontal separation; a third fixed probe drives the cavity needle. Local AudioWorklet output uses the total field at the ears, with no remote event clips or positional source lookup. [Audio/gameplay details and current evidence](AUDIO_GAMEPLAY.md).

## Verification scope

Nine player unit tests cover replay, normalized motion, wall collision, floor/speed source gains, sneak priority, delayed/failed sensor transactions, actual CPU field attribution, throw/cancel/pickup, hiding, ordinary exit and the field-only rattle. Four audio/sensor tests cover DSP and moving-coordinate validation. The browser integration test also exercises audio, hiding and throwing; the current local checks pass in Chrome 155 / SwiftShader, including initialization interrupted by blur and primary controls fitting 390 × 695 portrait and 844 × 390 landscape viewports. Software Chrome and emulated touch do not establish real-phone acceptance.

The additional GPU comparison drives the same ordinary player implementation on CPU and GPU for 56 ticks / 784 substeps / 2,352 sensor samples. It checks identical player states, exact sensor intervals, all five final acoustic fields and sensor errors against a fixed corpus-wide CPU peak. The original three 1,000-step parity scenes remain required. Local WebGPU/WebGL2 observed zero error; all three physical phone/backend combinations passed the 0.1% criterion. See FULL_SOLVER_OPTIMIZATION.md for timing and report checksums.

The earlier physical UI checks and their failures are recorded below. Current tests additionally require gesture-started digital audio, hide/unhide, a trusted held/released throw and field impact, audio suspension/resumption and ordinary touch exit completion. Direct WebDriver delivery is separately fingerprinted and does not test hosting/network/CSP. Subjective listening, orientation/lock and long-duration gameplay acceptance remain open. Current report identities, including an audio overflow failure, are in [AUDIO_GAMEPLAY.md](AUDIO_GAMEPLAY.md).

## Unfinished

The stone, hiding, initial dark reveal, needle and normal exit are implemented, with a hash-bound ordinary input solution replay. Monster/campaign, later items/mechanisms, campaign checkpoint placement/persistence, automatic graphics recovery, finished thin-front art and audio quality remain unfinished. The phone pitch slider exists but simultaneous pitch adjustment, aimed dragging/cancellation and pickup still need explicit physical-device coverage. Full-size 60 fps, thermal stability, representative current-midrange coverage and Iris Xe performance remain unproven. M2 and M3 stay open.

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

## Local replay and review artifacts — 2026-10-14

`npm run test:gameplay` runs the ordinary hash-bound solution through `PlayerSimulation`, `AcousticTicks`, shared moving-ear geometry and the actual CPU reference in two fresh Node processes. It supplies sandbox-scoped G1/G4 evidence, with empty campaign coverage. The room replay includes 91 ticks and 1,274 physical steps; expected current final hash is `28872bfe854447da88cb22ce0037f4b42090fe33178313561e1bf4ab0a4aedc6`. Consult the generated JSON rather than treating this documented value as an assertion. Captures and precise coverage are listed in [AUDIO_GAMEPLAY.md](AUDIO_GAMEPLAY.md).

Post-start layout hides setup controls and uses a separate landscape control column on short viewports. Safe-area padding and 44 px primary targets are locally checked. Initialization cannot resume itself after a blur while graphics load; physical orientation triggers a pause. Current phone pickup, simultaneous pitch adjustment and orientation captures await Sauce reconnection. No phone screenshot or physical lock test was produced this turn.


## Restart and checkpoint foundation — 2026-10-14

Restart is now available during play, after the exit and after a graphics failure. It returns to the room entry without reloading the page, clearing the old physical field, player/item/rattle state, decaying light, held controls, audio processor and replay. An outstanding old tick must finish before the new world replaces it. The local test uses actual `WEBGL_lose_context`, restores through the visible button and verifies a fresh clap reaches the field.

The checkpoint restore API also supports validated nonzero state for the implemented room world. A CPU test restores after seven ticks with active sources and a stone in flight, then compares every sensor block and all final state with uninterrupted play. Additional corruption/ownership tests reject bad content hashes, geometry, clocks, fields and item state. This is an in-memory foundation; the room currently restores only its entry, and campaign save/checkpoint placement is unfinished.

Local default audio output has become unavailable: even the prior clean build reports a running context whose clock stays at zero. Automated tests can explicitly use Chromium's fake output with `$env:SW_AUDIO_OUTPUT='fake'`; reports label that setting. Actual digital processing remains checked, but speaker output and latency are unverified. Normal app audio routing is unchanged. See [D26](DECISIONS.md#d26--coherent-room-restart-and-checkpoint-state) for evidence and limits.

The [Bell Room](BELLS.md) is a separate safe prototype at `room.html?bell=1`, also linked from the introductory room text. Stand beside its small mouth, hold Hum and vary the deep/sharp control while watching the local needle. Stored physical sound opens the door and keeps ringing after release. Walk left through the opening and use the exit. The recorded starting-position solution uses setting 0.04; this is ordinary authoring/replay information, not a runtime note comparison. Restart closes the door and clears its exposure with the complete entry world. The existing prototypes and campaign geometry are unchanged; the Bell Room is not chapter 7 or the placeable item.


## October 15 physical follow-up

After Sauce reconnection, both Galaxy S23 FE Chrome/WebGL2 and iPhone 15 Safari/WebGPU pass the expanded thirteen-check Listening Room sequence. The Android run exposed a 755×298 landscape overflow; four control rows fix it while keeping all targets at least 44 pixels. The iPhone test needed its real touch drag to begin on the current slider thumb. Actual portrait/landscape captures were inspected. [AUDIO_GAMEPLAY](AUDIO_GAMEPLAY.md#october-15--reconnected-physical-device-checks) preserves failed attempts, passing follow-ups, source/assets and remaining audio/scope limits. Phone campaign, offline/persistence, lock recovery and timing acceptance remain open.


October 15 tuning follow-up: Deep / sharp now supports thousandth steps, with large minus/plus controls for a little deeper/sharper adjustment. Direct pointer handling lets a second finger tune while Hum stays held; keyboard activation remains supported. Both real-phone Listening Room runs pass the added fine-tuning check and portrait/landscape bounds. [Exact evidence and remaining limits](AUDIO_GAMEPLAY.md#october-15--fine-touch-tuning). This is a transient input control, not a new stored preference.
