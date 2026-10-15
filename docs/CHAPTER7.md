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

This small first chamber is not the full chapter length or final art. Safe discovery/readability, glass integration, the larger bell lesson/challenge, carried-bell utility, 100-seed reckless/frozen coverage, actual iPhone/Android play, audible quality and human comprehension remain open. The draft must not replace unfinished chapters 4–6 or promote M6.4. Further 60 fps optimization stays deferred, with previous failures retained.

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

## Combined CPU/GPU world checks — after draft integration

Both WebGPU and WebGL2 pass the authored 480-tick solution with independently advancing creatures and pressure-operated doors. Each backend runs 6,720 physical updates, compares 40,320 total and 120,960 attributed sensor values, and checks all five complete fields at six distinct boundaries. The CPU never supplies the GPU creature's ears or mechanism decisions. All three sound components are retained; this particular chamber has no world emitter, so component 2 remains zero. Other fixtures cover active world sound.

Three complete GPU-world snapshots are restored through the production version-6 loader: step 1,400 (nonzero closed-door build-up), 2,114 (open door, placed bell, active finite impact) and 2,534 (open door, placed bell after the strike ends). Each restored GPU starts from its own field and actor state, and is compared immediately and on every following tick against the uninterrupted CPU. No player/monster/item state is reset to a reference value. Field comparison also checks material IDs and clocks.

Both worlds agree exactly on complete player, creature and bell snapshots, door states/opening events and collision maps. No hunts or captures occur. Both complete, open the door at sample 1,566, and place the bell at cell (37,18) on step 2,100. Normalized error is zero for all measured complete fields, total sensors and rattle energy, and approximately 1.340e-37 for attribution. This tiny nonzero difference is retained; the unchanged criterion is at most 0.001. The two browser cases pass in 67.028 seconds with no errors/skips/retries.

Five further ordinary UI/offline cases pass in 47.391 seconds on the same build: desktop/touch draft completion and restart, root/nested offline startup/completion/room loading, and online play with worker access denied. The updated touch capture was inspected and retains the prototype's visual limitations. Typecheck/lint/build and source/asset checks pass. No production gameplay code or authored map changed. The 211-test unit suite and eighteen existing CPU replay results remain dated evidence from the preceding integration; neither was unnecessarily repeated for this diagnostic-only addition.

| Retained report | SHA-256 |
| --- | --- |
| `artifacts/chapter7-parity-first-20261014.json` | `a02a58916dd38a52d23475c62d2c20a5250c883ff47d665a4eac7c500f0f14c9` |
| `artifacts/chapter7-parity-webgpu-20261014.json` | `9707369d8f431ae6ac3f4187c0f4cd3b5a8e09d0ef5c008d0552e93d1c31cbe3` |
| `artifacts/chapter7-parity-webgl2-20261014.json` | `a8bcc76ee4941fd5a86f1ae519262e1bc40e36d077715e8f1bc03e71e5a32336` |
| `artifacts/chapter7-parity-ui-regression-20261014.json` | `561c210e7786327734340c55dae47b2ef6d3ee826c4bbf3b0948e7d867777563` |

Tested source fingerprint: `b757c22e8ee70e39841b15604b44f3f8c824fcbe82443f876bf10c6ecc0caf82`; asset fingerprint: `abeabcbd7778498b73cf1ae8e7de749c229aea31d792cf6e15061e5285fb4e43`. The development build is 638,431 bytes including provenance, with zero banned matches across 79 non-title strings. `artifacts/chapter7-parity-tested-build-20261014.json` binds the numerical reports to the test/helper/content hashes. The full browser suite and clean cumulative verifier were not rerun.

These are local Chrome/SwiftShader checks, with offscreen WebGPU rendering and fake audio. They establish combined numerical/restoration behavior in this draft, not actual phone compatibility, physical audio, sustained performance, human comprehension or full chapter acceptance. Sauce remains pending user connection; no phone/Colab allocation occurred. Performance work stays deferred. SPEC and its thresholds remain unchanged.

## Reproduce

From the repository root, use unused artifact paths:

```sh
node --import tsx tools/gameplay/chapter7-layout.ts artifacts/gameplay/new-chamber.json
node --import tsx tools/gameplay/chapter7-route.ts artifacts/gameplay/new-chamber-controls.json
node --import tsx tools/gameplay/chapter7-audit.ts artifacts/gameplay/new-chamber-controls.json
node --import tsx tools/gameplay/listening-room.ts --draft=7
npm run build
npx playwright test tests/browser/chapter7-parity.spec.ts
```

The route tool preserves per-tick total/class pressure, actor poses, mechanism state, commands and final-state hashes. Source/HEAD guards bracket its worlds. The saved-pressure auditor recomputes the door's energy/exposure recurrence independently, checks content-bound command coverage and validates outcome consistency. It is not a second field solve or an independent replay of the brain. Browser tests use `tests/browser/chapter7-draft.spec.ts`; local Chrome software rendering and fake audio are explicitly separate from phone/audio acceptance.


## Continuous glass-gallery candidate — October 15, 2026

The next candidate extends the same physical chamber into a 144×96 world. The original cavity, doorway, actor entry and material/source/hearing coefficients remain unchanged. A stone-enclosed passage leaves the western chamber, bends east, crosses one glass pane and reaches an eastern exit. The added passage is wide enough for the creature. All three Float32 classes, five fields, common cell size and fourteen updates per tick remain active. This candidate is generated by `tools/gameplay/chapter7-extension-fixture.ts`; it has not yet replaced the playable first-chamber JSON.

The glass is fifteen connected cells at x=104, y=64–78, with its pressure probe at (104,71). It uses the existing Listening Room glass parameters: RMS 0.00215, 84-sample averaging and 84 consecutive samples above threshold. No threshold was lowered after a failed experiment. The exit is (126,71). The carried bell retains its measured fixed geometry and one finite ordinary impact.

The first attempted route releases the initial hum at tick 150 and is blocked by the creature before reaching the passage. Leaving at tick 120, after the door opens at sample 1,566, succeeds in reaching the gallery. The first distant placement at (100,67), with the player roughly 0.575 m from the pane, does not break it. Neither the strike alone, a same-position hum, nor their combination completes that route. A clap breaks the glass but triggers hunting. These failed/contrasting reports remain under `artifacts/gameplay/chapter7-extension-{first,early,gallery}-20261014.json`.

Moving normally up to the pane and placing the bell at (102,67) changes the measured outcome. The initial close-placement route breaks the glass too late for its fixed exit attempt; that failure is retained in `chapter7-extension-close-20261015.json`. The final route waits for the field to finish acting, then walks through. All five final arms use the same ordinary movement and interaction times, changing only the gallery sound action. They all use the initial door-opening hum; “silent” below means no extra gallery action.

| Gallery action | Glass break sample | Completes | Hunt ticks | Captures | Peak pane RMS before break |
| --- | ---: | --- | ---: | ---: | ---: |
| Place bell and hum | 11,626 | Yes | 0 | 0 | 0.00270963 |
| Hum without bell | None | No | 0 | 0 | 0.00148652 |
| No gallery sound action | None | No | 0 | 0 | 0.00148652 |
| Clap without bell | 7,263 | Yes | 151 | 0 | 0.01504118 |
| Place bell without hum | None | No | 0 | 0 | 0.00180821 |

The route hums at normalized pitch 0.04 until tick 120, moves down until 129, left until 184, down until 282, then right until 511. Placement and/or gallery sound begin at 511. The gallery hum uses (12.3−6)/26 normalized pitch and releases at 720. Movement resumes at 850, stops at 913 and interacts. Each arm runs 1,000 ticks / 14,000 physical updates, recording 98,000 total and 294,000 attributed sensor values plus complete actor/mechanism traces. The pane opens 1,546 samples after hum release in the successful arm. This establishes a useful bell-plus-hum choice in this exact enclosure, not exclusive necessity across all possible pitches/positions or proof that the bell alone supplied all late energy. Creature sounds and all previously travelling sound remain in the common field.

The five-arm report is `artifacts/gameplay/chapter7-extension-route-20261015.json`, SHA-256 `6b8f2b0678b155ac3a31c129709a45cd68cbfc3d3bf7304eefc6783132d2149b`. Its saved-pressure auditor independently recomputes 70,000 door/glass sample pairs, checks authored commands, clocks and outcome consistency, and rejects six deliberate corruptions. It does not independently solve the field, replay the brain or authenticate the final field from a hash. Typecheck and lint pass.

Reproduce with a new output path:

```powershell
npx tsx tools/gameplay/chapter7-extension.ts artifacts/gameplay/new-gallery.json
npx tsx tools/gameplay/chapter7-extension-audit.ts artifacts/gameplay/new-gallery.json
```

Promotion still requires browser/touch integration of the longer route, complete CPU/GPU restoration comparisons, readable placement/needle feedback, discovery and fairness checks. The route is a sixteen-second scripted candidate, not the final chapter duration or a completed M6.4. The currently playable first chamber and its dated evidence remain unchanged.

A second fresh process reproduces the successful arm exactly, including every saved trace sample/state and the complete final-world hash `8e3bca594793c73c75b3777bc673e1bea3396ba350134e6018659854fd63b814`. Its report SHA-256 is `3e1e697215932c416ef7a3f66e2640eba771f0f084c68639a0af4431c4521873`. The evidence manifest is `artifacts/gameplay/chapter7-extension-evidence-20261015.json`. Candidate content hash: `c85bb11b172255db6ba2bc71b8d7d6cb1e3ee68bad5e127860d92f82490c8a9f`; source/tool fingerprint: `73b6200f5ac9034220b9bc7558b6618e239a96d8da44b0e8b5c2187fdada9619`. This repeat strengthens CPU determinism evidence for the candidate only.
