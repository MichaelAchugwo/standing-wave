# Bell chamber: first campaign draft

The first chamber of chapter 7 is playable at `room.html?draft=7`. It combines an enclosed passive cavity, a pressure-operated door, the carried hand bell and the ordinary listening creature beyond the door. This is an authored chapter draft, not a completed chapter or campaign unlock. Chapters 1–3 remain the progression sequence; entering, completing or restarting the draft does not change Continue.

The chamber uses explicit JSON cell maps and the normal chapter parser, room tick, input adapters, field audio and GPU presentation. A new optional chapter-data section supports glass, doors, a rattle sensor, door-feedback positions and carried-bell ownership. Definitions are validated against their physical materials and the sixteen-sensor limit. Feedback positions refer to existing doors and only locate the display; the needle still reads measured cavity energy. They do not select a hum pitch or release a door. The draft has one door and no glass pane.

## Physical layout and ordinary route

`chapter7-layout.ts` starts from the measured Bell Room cavity/divider, adds actual outer stone walls and passive moss lining, and places the creature in the western chamber. The 88×64 grid retains the common cell size, eight-cell halo, three Float32 classes and fourteen updates per tick. The enclosing geometry is a new physical environment and is measured separately from the earlier open-boundary prototype. Cavity material/source coefficients and the door's 0.0035 RMS, 168-sample averaging and 168-sample exposure remain unchanged.

The entry is at cell (37,30), beside the cavity mouth. The creature's home is (15.5,16.5) cells, heading 1.1 radians with seed 3917. The door spans x=24–26, y=25–36. The exit is centered at cell (18,30). The placed bell uses the same qualified compact geometry and finite strike as its separate rehearsal. No player coordinates or item-placement hint enter the creature's brain.

The first recorded route waits six seconds before leaving. Although its hum opens the door at sample 1,566, the creature arrives and physically blocks the player; the route does not complete. The retained early-departure route instead releases the hum at tick 150, places the carried bell above the entrance, walks down for nine ticks, then heads left and interacts at tick 209. It completes with zero hunts/captures. Detuned and silent controls use the same later placement/movement inputs and remain blocked by the unopened door. This establishes a usable door lesson in this enclosure; it does not establish that the carried bell is necessary for escape.

| Early-departure arm | Door opening | Peak measured door RMS | Completion | Hunt ticks / captures |
| --- | ---: | ---: | --- | --- |
| Hum, pitch 0.04 | Sample 1,566 | 0.0056894 | Yes | 0 / 0 |
| Detuned hum, pitch 0.35 | None | 0.0007928 | No | 0 / 0 |
| No initial hum | None | 0.0006792 | No | 0 / 0 |

These are ordinary normalized commands, including the real player hum ramp, continuous phase and release tail. Every arm runs 480 ticks / 6,720 updates with the moving creature and six sensors. The final authored solution is content-hash bound. The draft generator reproduces exact JSON bytes with SHA-256 `f5c53b4eab577a92be87160d51c4f5465c80cd770973a727a60271a2701592bb`.

## Validation and limits

Two new unit cases validate authored mechanism/material/feedback references, reject two carried throw items and preserve draft isolation. They also restore an actual nonzero world after the door opens and the hand bell is placed, then compare every sample and complete field/actor/mechanism state with uninterrupted play. Both cases and the three existing campaign cases pass; the subsequent full unit suite passes all 211 tests. Typecheck/lint/build and source/asset verification pass. Final evidence is recorded below.

The first desktop/touch browser attempt overshoots the doorway vertically and hits its lower corner. Its failed traces are retained. A corrected route uses ordinary Sneak for the short vertical alignment; touch then completes. The desktop follow-up reaches the exit radius but stalls on the test's arbitrary x<1.7 waypoint, just 0.000473 m beyond that waypoint. The final test uses the authored exit position/radius and still requires an ordinary Interact, completed player state, zero captures, coherent restart and unchanged Continue. A test-runner JSON-import error during collection is retained separately; the test now reads the fixture with Node's file API.

This small first chamber is not the full chapter length or final art. Safe discovery/readability, glass integration, the larger bell lesson/challenge, carried-bell utility, 100-seed reckless/frozen coverage, GPU numerical qualification in this enclosure, actual iPhone/Android play, audible quality and human comprehension remain open. The draft must not replace unfinished chapters 4–6 or promote M6.4. Further 60 fps optimization stays deferred, with previous failures retained.

## Final development evidence — October 14, 2026

All eleven targeted browser cases pass without skips/retries in 172.277 seconds: desktop/touch chapter-seven draft, chapters 1–3, Bell Room, carried-bell rehearsal, root/nested offline loading and denied-worker online play. The draft uses ordinary controls to open the measured door, place the bell, traverse the doorway, interact at the exit and restart. Offline loading now includes this draft. The entire browser suite was not rerun. These checks use local Chrome/SwiftShader with fake audio; they do not establish physical-phone or audible-quality acceptance.

Both final screenshots were inspected. The controls fit at desktop and 390-pixel phone width, the placed bell and open passage are visible, and completion is readable. The dark rectangular room, simple oval creature, small exit arrow and duplicate completion copy still need visual polish and first-player testing. Successful scripted inputs do not establish discovery within sixty seconds.

Eighteen fresh-process replays of the existing six prototypes and chapters 1–3 pass, with every prior final-state hash unchanged. Two additional fresh processes complete the draft with no hunt/capture, all commands consumed, 6,720 physical updates and 40,320 sensor values each. Their complete final-state hash matches: `d070a035778067f4c1122c129f78e3afb48ee9a923252aefd1b316f19dc339dc`. They remain separate from the existing progression G1/G4 coverage.

The final three-arm physical run reproduces the table above on current content. A separate saved-pressure audit recomputes all 20,160 door samples, exposure/latch state, authored commands and outcome consistency. Six deliberate corruptions (missing arm/sample, changed pressure/exposure, false completion and altered command) are rejected by assertions. The auditor does not authenticate the final physical hash or independently replay the creature brain.

| Retained artifact | SHA-256 |
| --- | --- |
| `artifacts/chapter7-draft-browser-regression-final-20261014.json` | `f8360079cea495665feb9257fcf39afb571e4951c6281c4d0e479850afd460f7` |
| `artifacts/chapter7-units-final-20261014.json` | `b5503758809b84113b03c0dff794fd2cf57e8c43b77a1a5c298e47aa193fa9db` |
| `artifacts/gameplay/chapter7-existing-replays-20261014.json` | `171e952cc1ae62f59bb2056feb87c653a4e4e9a93de105829f88fe940a4522ae` |
| `artifacts/gameplay/chapter7-route-final-20261014.json` | `8879f3a87c9f227c071d80e1691c160f9fed7f9cf40ee399302ee5e25de3c0fe` |
| `artifacts/gameplay/chapter7-route-final-20261014.json.audit.json` | `242b180c60c618c9c42a5ef1201c8ed555edfe12a1e1d82b2c28124f460e7977` |
| `artifacts/gameplay/chapter7-negative-controls-20261014.json` | `3c65dfd77c26397900d2823cf7c8230bb65f6287db3c49a1ade6b51aa912f8f5` |

`artifacts/chapter7-evidence-20261014.json` binds reports, test/tool/content files and screenshots. Tested runtime source fingerprint: `f0a2a5cea5f71299b498039f3b3ff59d1ab6823b740418f9010119898ee4c0f3`; asset fingerprint: `b9a337fdb8c90741fddba775adf3aa26d47e65192b6f5a2bb7fe989c28b89924`. The development build is 632,586 bytes including provenance, with zero banned matches in 79 non-title catalog fields. SPEC is unchanged. This is not clean cumulative milestone or release verification.

## Reproduce

From the repository root, use unused artifact paths:

```sh
node --import tsx tools/gameplay/chapter7-layout.ts artifacts/gameplay/new-chamber.json
node --import tsx tools/gameplay/chapter7-route.ts artifacts/gameplay/new-chamber-controls.json
node --import tsx tools/gameplay/chapter7-audit.ts artifacts/gameplay/new-chamber-controls.json
node --import tsx tools/gameplay/listening-room.ts --draft=7
```

The route tool preserves per-tick total/class pressure, actor poses, mechanism state, commands and final-state hashes. Source/HEAD guards bracket its worlds. The saved-pressure auditor recomputes the door's energy/exposure recurrence independently, checks content-bound command coverage and validates outcome consistency. It is not a second field solve or an independent replay of the brain. Browser tests use `tests/browser/chapter7-draft.spec.ts`; local Chrome software rendering and fake audio are explicitly separate from phone/audio acceptance.
