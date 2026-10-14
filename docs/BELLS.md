# Physical bells and sound-operated doors

The Bell Room is a safe prototype reached from the Listening Room's introductory links or `room.html?bell=1`. It uses the normal keyboard/touch controls, complete three-component solver, field-derived stereo, local rattle needle and visible Restart. Hum beside the small opening in the metal structure, vary the deep/sharp control, then use the opened passage and interact at the exit. The measured starting-position solution uses pitch setting 0.04; that number is an ordinary input in a replay, never a condition read by the mechanism.

This is a foundation for chapter 7. It is not a completed campaign chapter, placeable hand bell, finale, human listening assessment or proof of first-player comprehension. The original quiet/listener rooms and three campaign chapters retain their authored geometry. Phone and performance qualification remain pending; further 60 fps optimization is deferred under the user's instruction.

The separate [hand-bell rehearsal](HAND_BELL.md) uses a much smaller measured passive cavity with ordinary PC/touch placement, resident field insertion and version-6 world ownership/restoration. It is linked as **Try the hand bell**. Its moving-creature decoy challenge remains unfinished; the fixed Bell Room remains unchanged.

## Physical model and measurements

The authored 88 by 64 field retains the common 0.078125 m cells, 840 updates/second, fourteen substeps per tick and three Float32 source components. A 30 by 20-cell metal-filled cavity is surrounded by rigid stone except for a two-cell neck. Existing material density/bulk/loss are unchanged. The player stands in air outside that neck and injects the existing smoothly started/stopped hum. There is no oscillator, synthetic ringing source, pitch comparison, sound-class filter or scheduled bell audio inside the cavity. Stored field energy keeps propagating and radiating after the player stops. Its attribution remains the class that injected it.

The first isolated measurement at setting 0.02 rang but failed build-up. Nine pitches from 0 to 0.25 were investigated; 0.04 produced strong build-up around a measured 7 Hz free-ring peak. A proposed placement in the existing quiet room performed worse: its enclosure and drip changed the response, and the matched silent/drip control already excited the cavity. That placement was not adopted. A separate chamber preserves a safe bell lesson without altering those rooms or weakening sound sources.

In the chamber with its door held closed for measurement, six seconds of the ordinary 0.04 hum produces cavity RMS 0.005842361868 in the last driven second, versus 0.001016304818 in the first second. The same-strength 0.1 hum produces 0.000167789770. Three to four seconds after release, the 0.04 cavity RMS remains 0.003027735934; the external probe RMS is 0.000066540395. The complete stored total-pressure traces permit independent remeasurement. This measures physical persistence, not perceived loudness or musical quality.

The standalone authoring criterion was recorded before the sweeps: driven cavity RMS greater than twice the first-second value and three times the matched detuned value, with late free-ring RMS greater than one tenth of the driven value. Silent and empty-cavity controls distinguish stored ringing from a continuing source or ordinary propagation. These supplementary criteria do not replace or relax any specification gate. The cavity-only measurements hold the door closed; the complete gameplay test below separately opens it and evolves the resulting geometry.

## Door and complete-world integration

`SoundDoors` reads one local **total-pressure** sensor per authored door. For this chamber the sensor is at the cavity's far side, the threshold is 0.0035 RMS, the exponential averaging time is 168 samples and the required uninterrupted exposure is 168 samples. This provisional threshold is chosen from measured control separation. It does not distinguish humming from other sufficiently strong physical excitation.

An opening records its exact trigger sample and commits the barrier at the next completed fourteen-sample boundary. All five active field arrays are preserved. The door latches open, while its energy meter continues following the decaying field. This is an idealized pressure-released latch; door mechanics, moving panels and impact foley are not simulated.

Glass and doors have separate geometry validation: glass senses its own connected pane, while a stone door may sense a remote nonrigid cavity cell. Both reject pitch/source-identity fields and invalid or nonfinite samples. Pending/failed geometry transactions cannot expose a checkpoint. The shared room tick appends mechanism sensors after actor ears, combines all opened glass/door cells, and rebuilds both actors from complete state against the resulting map. A later door must not reclose an earlier broken pane.

Checkpoint version 4 binds door exposure, latched state and current energy to the same field/material/actor/rattle clock. It composes glass when present and retains versions 1–3 for earlier room types. Restart reconstructs the original closed door. These snapshots remain in-memory; campaign persistence still saves reached entrances.

## Ordinary-input CPU checks

Four full worlds run for 480 ticks/6,720 updates each: silence, detuned hum, measured hum and the measured hum with complete-world restoration at steps 1,680 and 5,880. After six seconds the hum is released, the player walks left, stops at the exit and uses it. Silent and detuned worlds stay blocked at x = 2.2911160714285472 m. Both measured-hum worlds trigger the door at step 2,480, commit at 2,492 and complete at x = 1.4296874999999432 m. Every stored total/class sample, mechanism observation, opening and final field is identical with restoration. Their final five-field hash is `add799fe7d08c0337a1aa38792ffc9ff3a0274cadebd7728adcb901ecc99442b`.

The first gameplay experiment opened and crossed correctly but omitted the existing interact action at the exit. It remains a failed completion report, `artifacts/gameplay/bell-play-first-20261014.json`; the corrected ordinary input replay passes in `bell-play-final-20261014.json`. No physics or exit rule was changed to repair that runner. The new shipped solution is added to the common fresh-process G1/G4 replay runner.

## Reproduction and evidence scope

Use Node/npm versions pinned by the repository. Run `node --import tsx tools/gameplay/bell-measure.ts <new-report.json> 0.04 metal chamber` for a closed-door ring measurement, substituting `0.1`, `silent`, or `empty` for matched controls. `node --import tsx tools/gameplay/bell-play.ts <new-report.json>` checks all four gameplay worlds and coherent restoration. Both refuse to overwrite a report and check their source/runner fingerprints before and after execution.

Run the normal production build and `npm run test:browser -- tests/browser/bell-parity.spec.ts tests/browser/bell-room.spec.ts` for independent GPU numerical worlds and ordinary desktop/touch input. The WebGPU numerical case explicitly uses offscreen drawing because of the retained Windows software-canvas limitation. Browser audio testing uses fake output and cannot prove audible quality. The existing full browser and unit suites remain regression requirements.

Fresh chamber/control solves pass the independent `bell-audit.mjs` audit: all 64 RMS values reproduce exactly from 134,400 stored total-pressure samples. Build-up is 5.7486, driven/detuned separation is 34.8195 and late/drive RMS is 0.51824. The silent world is exactly zero; late external ringing is 0.000066540395 versus 0.000000254496 in the empty control. The audit checks complete timelines, ordinary input logs, source/runner identity, matching probes, stationary source-free final players and every finite sample. Its result is supplementary physical evidence, not a new release gate.

Raw exploratory observations remain under `artifacts/gameplay/bell-metal-*`, `bell-room-*` and `bell-chamber-*`; fixture/runner versions changed during that investigation. The final matched records are `bell-qualification-{0.04,0.1,silent,empty}-20261014.json`. Audit them in that order with `node tools/gameplay/bell-audit.mjs <new-output.json> <driven.json> <detuned.json> <silent.json> <empty.json>`. Only the final matched controls support the paired qualification claim; earlier observations retain their own narrower provenance and scope.

Strict typecheck/lint/build and **192 unit tests** pass. All six shipped prototype/chapter solutions complete twice in fresh CPU processes without hunt/capture; complete state hashes match. The five previous level hashes are unchanged. The Bell Room hash, including field, player, rattle, door exposure/geometry and replay state, is `c55bbf54c22706170ac6d171db3da4eba4c49d89be2a11ce92040e36e8f48835`. This is development G1/G4 coverage for three prototypes and chapters 1–3, not the nine-chapter release.

| Ignored CPU evidence | SHA-256 |
| --- | --- |
| artifacts/bell-unit-20261014.json | `f378450414eec8b3256ce29b5abc6c44a95906ee3524d75a8047eb5ec4875100` |
| artifacts/gameplay/bell-play-first-20261014.json | `b4de5cf1109be171d96cd0d59a59689f0f5c972700aba2d2432c760593ab7d19` |
| artifacts/gameplay/bell-play-final-20261014.json | `be2e403c1ba80b98c155b74430c412b96c0587edcd817f31537d162eb0d7d8f8` |
| artifacts/gameplay/bell-solutions-20261014.json | `f542632db7749e2f722d79da2ca3c5f5d100e4398e0dcfbda20ff094e608e8fb` |
| artifacts/gameplay/bell-ring-audit-20261014.json | `90218391ad6f28ac8f1d849e011b081fd25e71e285c702f2c696f1558015c84d` |

The first browser run passed both numerical backends with zero normalized field, total/class sample and rattle-energy error over 6,720 updates. Each compares 26,880 total and 80,640 class samples, agrees on every actor/door decision, restores at 1,680 and 5,880 and completes the exit. The reference peak is 0.012017016299. This is default-layout software numerical evidence; the earlier sixteen-layout glass/barrier matrix separately exercises coefficient edits in optimized representations.

Both initial ordinary-control cases reached the exit and then timed out at the harness's attempt to click/tap disabled Pause. Completion already suspends the game; the corrected test checks that state and proceeds to Restart. The failed JSON is `artifacts/bell-browser-first-20261014.json`, SHA-256 `13fb02e85a8b51a44eb8451518a02f25e0a217d319d169cbf360cda549bcdea8`. Both original traces/screenshots remain in `artifacts/bell-browser-first-failures-20261014`. The new audit script also initially lacked an explicit Node console import; lint caught it before the full browser run, and it was corrected. These failures are not passes and no production exit or audio behavior was changed to accommodate them.

The corrected desktop and emulated-touch cases both pass: ordinary slider input and sustained hum, door release, continuing pressure one second after hum gain reaches zero, traversal/use, automatic completion pause and Restart restoring the original door/material pixels. Touch events are trusted browser inputs. Final captures `docs/shots/bell-room-{desktop,touch}-20261014.png` were inspected: the cavity remains faintly visible after release, the player is beyond the open barrier and portrait controls fit without clipping. The presentation is still a sparse rectangular physical prototype; it does not yet look like a finished monastery bell, and first-time recognition/tuning within a minute is unproven. No screenshot or automated solution substitutes for that human-design check.

## Final regression and build identity

The completed full browser suite passes **40 tests with one known Windows SwiftShader WebGPU display skip**, zero unexpected failures, zero flaky cases and no retries, in 453.828 seconds. It includes the sixteen barrier layouts, both Bell Room numerical worlds, desktop/touch mechanism demonstrations and the three opening chapters. The skipped presentation path remains separate from the passing offscreen numerical check. All audio output in these browser runs is explicitly fake.

After that full run, room-selection links were enlarged to at least 44 by 44 pixels and the Bell Room's redundant self-link was changed to the listener room. Both ordinary desktop/touch Bell Room playthroughs pass after these final presentation changes in 25.096 seconds, including link dimensions, destination, horizontal bounds, physical opening/free ringing, exit and restart. Strict typecheck/lint/build also pass. The final portrait entry capture was inspected and shows the corrected listener link and fitting controls. The complete 41-case suite was not repeated after these presentation changes.

The full-suite build source fingerprint is `835210ebf624d5fd6b964ceb9c68f24dfdeefca429a1fec49ce0ed44052e958c`, with assets `8e91bd6b05387e38e80921e0bb4de4cd38c5324a2ce2661beae1357d48e3522d`. The final navigation build source is `065d141417cee5536a0d9d29a5dd57e72051bf31838cebc5d9ceb6bc37a0d748`, with assets `6a2124a124ee2fe3bf807ae35b2fe08bbd29b2a203f05bf5925b118af5aaa2cc`. Verified source/assets still match after testing. The final build contains 517,020 asset bytes and 538,242 bytes including the development manifest; all 36 non-title catalog fields have zero banned-word matches.

| Ignored browser evidence | SHA-256 |
| --- | --- |
| artifacts/bell-browser-final-20261014.json | `58c215d9b7cdc62808447c9e627747966131eafabb1d3f84158bf6a273baa4d1` |
| artifacts/bell-final-build-info-20261014.json | `03f58275f8210bf76c12e6cf5bf56415a1c1274ee8a4aae6ad68d9113a4091fd` |
| artifacts/bell-navigation-final-20261014.json | `92f872c3744284f6cd874e3c47f146c3197be9223bce88710f2b626e1a20bae3` |
| artifacts/bell-navigation-build-info-20261014.json | `ae43988b842d33c40501c0cfc351b4a71f8ff509464faa817f907cf7dc28df1b` |

These are development runs based on `808680e` with changes present, not clean cumulative milestone evidence. The immutable SPEC hash remains `5b92a58eab84983ff3a7cb60a2281a32379f0495aa9d2857f5fc82be60c91dba`. Real-phone revalidation awaits Sauce reconnection; physical listening, remaining campaign content and release qualification are still open. No performance threshold or physical coefficient was reduced.
