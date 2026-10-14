# Pump Hall development room

Open `room.html?machine=1` or **Try the pump hall** from the quiet room. Use the cloak at the entrance, then walk through the narrow opening and across the hall to the far door. Keyboard and touch use the ordinary controls. This is a playable machinery/creature/item integration draft, not finished chapter 6. The campaign still ends after chapter 3.

The 128×96 room uses the existing cell size, 840 Hz, fourteen substeps, three sound components and five Float32 fields. Authored JSON specifies its two-cell stone alcove wall, eight-cell opening, metal pump, moss lining, spawn, exit, creature, cloak and world source. Clearance-aware reachability proves that the player can leave the alcove, the larger creature cannot enter it, and both can reach the later exit area. The pump occupies unwalkable metal cells; its existing seeded six-tone source enters world component 2 at amplitude 0.12. Its phase follows the field clock. No extra audio track, perception hint or forced hunt is added.

The room starts from silence with the existing one-second machine ramp. There is no mandatory wait or hidden prewarm. A normal walking solution uses the cloak and moves right at tick zero, then stops and interacts at tick 240. It completes at tick 241, about four simulation seconds. This known-input route does not establish discovery time, adequate challenge or campaign pacing. No stone is carried in this room; the cloak is its one new item.

## Matched physical controls

`tools/gameplay/machine-route.ts` runs six independent worlds: silence, machine only, walking without machine, wrapped walking without machine, walking with machine and wrapped walking with machine. Each executes 300 full ticks, including one second of observation after the planned exit input. The first four-arm diagnostic omitted stationary controls; its report remains retained. The six-arm follow-up adds the controls and moves the unchanged geometry parameters into the content record so replays bind them explicitly.

All four walking arms reach the exit without hunt/capture, including both arms with the pump off. The draft therefore has **no demonstrated need to use masking or the cloak to escape**. That missing challenge remains required chapter work; this prototype is not a substitute for the intended encounter.

Saved total-ear replay through unchanged hearing gives:

| Arm | Raw detections after tick 120 | Final mode | Exit |
| --- | ---: | --- | --- |
| Silence | 0 | sleep | No movement |
| Machine only | 0 | search | No movement |
| Walking, no machine | 4 | search | Reached |
| Wrapped walking, no machine | 7 | search | Reached |
| Walking with machine | 0 | search | Reached |
| Wrapped walking with machine | 0 | search | Reached |

All machine arms have the same thirteen raw startup detection ticks (10–40), seven detections eligible after self-noise handling, and identical recorded creature poses, modes, alert values and last-heard times over all 300 ticks. Their machine-only ear contributions are identical at every sample. The extra player's sounds remain in component 0 and in total pressure; they are not removed to obtain masking. The differences between raw detections and eligible reactions matter: ordinary self-noise handling still runs. Lowering player amplitude does not guarantee fewer raw detections once the noise-floor and creature histories differ, as the two quiet walking arms demonstrate.

The independent saved-report auditor replays 1,800 ear frames, recounts summaries, validates command/coverage/control invariants, checks physical component sums and compares the moving-ear contributions. It passes; four negative controls for coverage, outcome counts, total pressure and commands are rejected. The maximum component-sum error relative to total peak is 5.856894e-8. Wrapped player pressure matches one quarter of its pump-on control except one subnormal sample differing by 2.802597e-45; relative difference energy is 3.375973e-86. This is Float32 underflow-scale rounding, not a changed physical model. The auditor is a saved-signal consistency check, not a second solver run or a new A3 qualification.

## Checkpoints and regression

Version-5 complete room checkpoints restore the used cloak, remaining/fade time, moving creature and listening/navigation history, every physical field, and machine phase through the common acoustic clock. The physical checkpoint test starts the actual pump and cloak, saves after 40 ticks, then matches 50 resumed ticks exactly against uninterrupted play: all delivered samples, actor states and final fields agree. The topology test also checks that the sound source is in metal outside walkable floor.

The complete unit suite passes **201 tests**. Typecheck/lint and production build pass. Two fresh CPU processes complete each of five prototypes and chapters 1–3: **16 successful ordinary replays**, no hunts/catches, complete input/sample coverage and matching paired final hashes. The Pump Hall final hash is `96595df4e0980dca3d3a985cf30f7a9e0930d98cfc207911b1e9590e48cf3c3e`. This is scoped G1/G4 development evidence, not a clean cumulative milestone or later-chapter acceptance.

The development build has source fingerprint `35c0efcba3544d7741ae1950dab75ce90135d98d86f5c9dd65aec45ceace7b73`, asset fingerprint `e4daad3a9956d35740cadcd8b955bb35aa8da9273c7fb7d5f22f92c42c3458ea`, 551,082 bytes including provenance, and zero banned matches across 67 non-title catalog strings. Real phones, audible quality, sustained performance, final pump/creature art, first-time comprehension and a challenging chapter-six route remain unverified.

All eight targeted browser cases pass: desktop and emulated-touch playthroughs of Pump Hall, Bell Room, cloak rehearsal and chapters 1–3. Pump Hall checks ordinary navigation, cloak use, movement and exit without captures; both player/world pressure classes are nonzero. Restart restores unused cloak, entry position, no carried stone and aligned creature/player clocks. The touch route uses trusted browser touch events. Both completion captures (`docs/shots/machine-touch-20261014.png` and `machine-desktop-20261014.png`) were inspected: controls fit, but the sparse artwork and familiar-input route do not establish first-player comprehension. This is Chrome/SwiftShader with fake audio output; no real-phone, audible-quality or timing claim follows. The full browser suite was not rerun.

Reproduce with `npm test -- tests/unit/machine-room.test.ts`; `npm run test:gameplay -- --out=unused-replays.json`; `node --import tsx tools/gameplay/machine-route.ts unused-controls.json`; and `node --import tsx tools/gameplay/machine-route-audit.ts unused-controls.json`. Diagnostic output/journal and audit paths must be unused. Keep source/HEAD stable while the physical controls run. Build before `npx playwright test tests/browser/machine-room.spec.ts`; this VPS uses explicit fake audio output and SwiftShader, not hardware/physical-audio acceptance.

| Ignored evidence | SHA-256 |
| --- | --- |
| artifacts/machine-unit-20261014.json | `605ec645d5663f7409c59afd3b03e2b7600314cc7d341f818ca5a68ccb8c31b5` |
| artifacts/machine-browser-20261014.json | `897a2a314cfd2c777d17c1d7fd2be6600f01f99abd52c1d4f178bc3b90d77d2e` |
| artifacts/machine-build-info-20261014.json | `51f2f4c175148adaa341c0da676c50fca98fcfc8e39f6dfce0ade838994b8dbb` |
| artifacts/gameplay/machine-route-first-20261014.json | `3f0f74fc1a25227f0d29b6894e1eac22b4108e5b9498ad8e42626e91dd8111c7` |
| artifacts/gameplay/machine-route-controls-20261014.json | `370afd179f47cc3da94303404bddbbb7badfda4a5f8ed7af4c2e58fd25c4ec51` |
| artifacts/gameplay/machine-route-controls-20261014.json.audit.json | `0c3e3fd51a8c5d5f36f0f1c8c7c51c36ae7d40ee23396d3092bac5b61451c7cc` |
| artifacts/gameplay/machine-audit-negative-controls-20261014.json | `bfa5770668afe06f3fe964f65abe2f85af90e4b9601555315e92739df242a5db` |
| artifacts/gameplay/machine-solutions-20261014.json | `0a401e5b27c3541fb11e91a2ffc06247ca0f9a23735495344458a39687f3b09b` |
