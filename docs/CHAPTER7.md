# Bell chamber and gallery: campaign draft

**Browser route reliability (October 15, `codex/gameplay-dynamics`).** `tests/browser/chapter7-draft.spec.ts` was run three times per build, each from a fresh build. Earlier runs had served a stale `dist/`.

| Build | Desktop | Touch |
| --- | --- | --- |
| `b48cdc1` (before the contact slide) | 2/3 pass | **0/3**: stalls at x ≈ 1.2 m holding right |
| First contact-slide version (rejected) | 1/3 pass | 0/3, same stall |
| `00df01f` (contact slide) | 2/3 pass | **3/3 pass** |

- **Touch stall.** The creature hunting the player down the west corridor used to end pinned against them. The slide ends that pin ([CREATURE_DYNAMICS.md](CREATURE_DYNAMICS.md)).
- **Remaining desktop failure.** The gallery pane breaks before the scripted bell and hum, at steps 7,582–8,270. A CPU emulation of the desktop legs shows the cause: the creature hunts from about tick 510, and its cry drives the pane's running energy to 4.46e-6 against a break threshold of 4.62e-6 (0.00215 RMS held for 84 steps). That is 96.5 % of the threshold, identically with and without the slide (`artifacts/gameplay/check-slide2/ch7-glass-emulation-{b48cdc1,slide}.txt`, script `ch7-glass-emulation.mts`), so frame timing decides whether the creature breaks the glass itself. In full-suite browser batches it broke the glass early every time (`2f04288`, `8de3229`, `05c4141`).
- **Owner decision.** Should a hunting creature be able to break the gallery glass? This is physically consistent, but it is not the authored route. If not, the pane or the corridor needs a margin; the spec's assumption is not the thing to change.


October 15 listening-policy regression: after the [stable head-turn change](MONSTER_LISTENING.md), ordinary desktop/emulated-touch routes still open the door and gallery, exit and restart. Both independent CPU/GPU comparisons and all four restores per backend pass under the existing numerical criteria, with exact creature/door/glass decisions and body positions. Tiny field/filter differences remain explicitly recorded. Paired CPU draft replays also match without hunts/captures. This fresh local evidence does not establish a finished chapter or physical-phone acceptance.

Chapter 7 is playable as a development draft at `room.html?draft=7`. It now connects the enclosed passive cavity and pressure-operated door to a glass gallery, with the carried hand bell and ordinary listening creature sharing the full physical field. This is an authored chapter draft, not a completed chapter or campaign unlock. Chapters 1–3 remain the progression sequence; entering, completing or restarting the draft does not change Continue.

The chamber uses explicit JSON cell maps and the normal chapter parser, room tick, input adapters, field audio and GPU presentation. A new optional chapter-data section supports glass, doors, a rattle sensor, door-feedback positions and carried-bell ownership. Definitions are validated against their physical materials and the sixteen-sensor limit. Feedback positions refer to existing doors and only locate the display; the needle still reads measured cavity energy. They do not select a hum pitch or release a door. The current draft has one door and one glass pane. The October 14 first-chamber evidence below describes the earlier 88×64 draft; those exact content and solution fixtures are preserved under `tools/gameplay/fixtures/` for its route runner and audit.

October 15 runtime checkpoints: the draft now has a mid-level checkpoint, `gallery-approach` at cell (99, 71) in the corridor before the glass gallery, covering the bell/hum position. The content hash is now `e35d213a6476228506c863dee8069fc5ca11b1687c38a7c612d3297f7d98a47c` (was `6b47f07f…cbc12`); solution commands are unchanged and still complete on CPU with zero hunts and catches. The authored route passes through the zone but only activates it if the player waits there until the creature is calm. See [CHECKPOINTS.md](CHECKPOINTS.md).

## Earlier first-chamber layout and route — October 14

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


## October 15 — playable gallery integration

The 144×96 candidate is now the content loaded by `?draft=7`; the level identifier stays `chapter-7-draft`, with a new content hash. The old first-chamber route/audit tools and extension generator import the preserved first-chamber fixtures, so replacing the playable draft does not silently change their physical baseline. `chapter7-draft-layout.ts` generates the current content and content-bound solution into unused output paths. Campaign progression still contains chapters 1–3.

Integration exposed a control-resolution issue: the candidate used normalized pitch `(12.3 - 6) / 26`, while the slider allowed only hundredths. The ordinary 0.24 setting fails the gallery in the same 1,000-tick route. At selectable 0.242 the door opens at sample 1,566, glass breaks at 11,627, and the route completes with zero hunts/captures. The full CPU replay records 14,000 updates and 98,000 total sensor values; final hash `bbe482ab63799348ea9fb7f0d8f3592b33a7c0d5910147bb21ad6728bc2d7e78`. Both reports are retained (`chapter7-integrated-slider-20261015.json` and `chapter7-integrated-fine-slider-20261015.json` under `artifacts/gameplay`). No threshold, geometry, source amplitude or solver rule changed to make the finer route pass. That hash was recorded at commit `e7b725a` against the pre-checkpoint content (`6b47f07f…cbc12`). It does not reproduce at the current branch head, for two reasons. The final hash covers the complete creature state, and the creature changed after `e7b725a` (`0b58370`, `e9907a9`, `665634b`, `33f5702`). The final hash also covers the authored content, and the October 15 `gallery-approach` checkpoint changed that. Fresh `listening-room.ts --draft=7` replays on October 15 use this branch's simulation code, which is unchanged from `33f5702`:

| Content | Final hash |
| --- | --- |
| Pre-checkpoint, as at `33f5702` | `9d975676e50fadbf293f2fa5c46e9edc99988a48d312a2aeac4e75b7a7f05c91` |
| Current checkpoint content (`e35d213a…a47c`) | `3ac4825d63fec409d7c1aad9662a7de6100e63e73ab7e4f6fd994dab6041c4ea` |

Both complete with zero hunt entries and captures, 14,000 updates and 14/14 commands consumed (`artifacts/gameplay/fixer-{base-,}draft7-replay-20261015.json`).

The pitch slider now supports thousandths, with 44-pixel minus/plus buttons named “A little deeper” and “A little sharper” for exact incremental touch adjustment. Coarse dragging and existing keyboard bindings remain available. This does not select a solution pitch automatically or guarantee new-player discovery. Full unit regression passes 219 tests, including live restoration with glass, door and the placed bell. The completed desktop/touch, GPU and physical-phone follow-ups are recorded below; the phone workload validates Listening Room controls, not the gallery traversal.


### Integration failures retained

The first desktop and emulated-touch gallery attempts hold the selected 0.242 hum continuously and leave the pane intact. Releasing after 209 additional ticks also fails in two desktop attempts with different ordinary input timing. These are genuine usability/route failures, not a GPU-unavailable skip. A subsequent desktop pitch search reaches the exit with no capture at its last attempted setting, 0.23; its late trust assertion fails because the bounded 64-event input log no longer contains the much earlier bell release. The assertion now checks and attaches trusted placement immediately. Successful route scripting still does not establish first-player discovery or a robust lesson.

The first expanded CPU/GPU checks complete the route and four restores on both backends, with maximum normalized field error about 8.72e-7, well within SPEC section 9.4’s 0.001 bound. Their original composite `passed` result is false because entire floating-point filter/mechanism snapshots are not bit-identical. The follow-up preserves `actorsAgree`/`mechanismsAgree` and first exact-difference diagnostics. Its acceptance uses the already-established encounter comparison: exact player/bell states, creature decisions and capture receipts, body displacement at most 1e-6 m, exact opening/exposure decisions and collision geometry, plus the unchanged numerical field/sensor tolerance. No game code, field calculation, source or pressure threshold is changed for this comparison. Further results follow below.


### Gallery CPU/GPU result

Both follow-up backend cases pass (4.3 minutes total on local Chrome/SwiftShader). Each independently advances 1,000 ticks / 14,000 updates, compares 98,000 total and 294,000 attributed sensor values, and verifies all five fields at seven distinct boundaries. Four restores cover build-up, active placement strike, free ringing and the broken pane. Both worlds finish without hunt/capture. Creature decision histories, capture receipts, opening/exposure decisions and collision maps agree; maximum body displacement is zero. The door opens at sample 1,566 and glass breaks at 11,627 on both backends.

Maximum field error / reference peak is `8.714209067550136e-7`; sensor and class errors are below `9.01e-8`. The retained exact diagnostics first differ at tick 122 in glass energy (`2.922053030802901e-83` versus zero), then tick 147 in one creature-ear history value (`0.00020166789181530476` versus `0.00020166787726338953`). These are not reported as bit-exact results. All three classes remain present; this particular level has no world emitter and class 2 is zero. Other fixtures exercise world sound.


### Ordinary input and offline results

All eight final local browser cases pass without skips/retries in 2.3 minutes: desktop and touch gallery routes, desktop and touch fine tuning while humming, four viewport bounds in one regression, root/nested cold offline play and denied-worker online play. The gallery routes open the door, walk the connected corridors, place the bell through trusted input, tune the hum, cross the broken pane, use the exit and restart without changing Continue. Both final routes succeed on the first tested gallery setting, 0.23; the fixed 1,000-tick numerical reference still uses 0.242. Different source phase/history and input timing mean the earlier prototype pitch is not a universal solution. The runtime does not recognize a pitch value; pressure alone drives opening.

The browser exports reproduce through `npx tsx tools/gameplay/listening-room.ts --draft=7 --replay=path-to-export.json`. This accepts the ordinary strict replay schema and requires the current content hash. The exports and hashes below were recorded at commit `e7b725a` against the pre-checkpoint content (`6b47f07f…cbc12`). At the current checkpoint content they are rejected with `Replay was recorded for different level content`. This was checked with the base solution file, which is bound to the same hash. Reproduce them from `e7b725a`, because later creature changes alter the final state. There is no rebinding step, by design. Two fresh processes per route reproduce exactly: desktop 1,366 ticks, glass opening at 18,159, final hash `28a1f2c3fe3c4b78cae7b9c56190abd3d34953289f0fa2e2eeb572f5b5045d7d`; touch 1,509 ticks, opening at 20,052, final hash `48940fba936ae412ffd91e74439a687c0091ee2488fba9a59a7c4c19d0d29839`. Every command is consumed, with zero hunt entries and captures in all four processes. Their differing timings are retained, rather than forcing the browser to a synthetic tick schedule.

Both completion screenshots were inspected. The open gallery, placed bell and exit are visible, and touch controls fit. Art remains preliminary, the exit marker is small, and duplicate completion copy remains. These are author-known scripted routes, not proof of discoverability, chapter pacing or release quality.


Matched controls remove only the two bell hold/release commands from each successful browser export and renumber the remaining within-tick sequence. Movement, hum settings, duration and authored physics remain identical. Both controls leave the glass intact and fail to complete, while retaining zero hunts/captures. This demonstrates useful bell contribution for these two actual input histories, not universal item necessity or 100-seed fairness. The generated controls and outcomes are retained in `artifacts/gameplay/chapter7-gallery-ui-controls-20261015.json` and the two `*-no-bell-*` reports/replays.


### Integration evidence

| Artifact | SHA-256 |
| --- | --- |
| `artifacts/chapter7-integrated-units-20261015.json` | `aea96416bbff391870c8c3eed2b28b0bcd261e920a0ef2a920ca268bf078f0a8` |
| `artifacts/chapter7-gallery-gpu-decisions-20261015.json` | `b0dca5e585929e7182115c12f38b128741a7ffed858e156fac458865b3f45f1e` |
| `artifacts/chapter7-gallery-browser-tuned-20261015.json` | `0b95ae1c3f53d5003c935e780957085a6887eab94177d2bee327c287e66ee972` |
| `artifacts/gameplay/chapter7-integrated-fine-repeat-20261015.json` | `08d904b73011fe4d390a206e50826046db77a6202b3b475da35bfb215fc2cc51` |
| `artifacts/gameplay/chapter7-gallery-ui-controls-20261015.json` | `6e784d946c2a609fa891cdc32d3a713ae174fc4c3e44f8a29feb7cee1faac375` |

`artifacts/chapter7-gallery-evidence-20261015.json` binds all successful and failed reports, exported replays, current source/test/runner files and captures. Current full-build source fingerprint is `ae619058643f7cfaa77c12a5c389ed24f7ffb2beada070ff9fa8ae10a92413d0`; full assets are `623b41f96e4dbb832c1bd9b9a07d4d7daaf93ac3adcf878365c22727636053d6`. The dirty development build is 726,747 bytes, with no banned matches in 89 non-title catalog fields. Since the successful phone build, the only changed file in build source provenance is the developer comparison `tools/acoustic-lab/chapter7.ts`; all game runtime sources are identical. Phone-specific source/assets and underrun limits remain in AUDIO_GAMEPLAY. SPEC is unchanged, and typecheck/lint pass. This is development evidence, not cumulative release verification.
