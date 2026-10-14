# Temporary muffling cloak

The later [Pump Hall](MACHINE_ROOM.md) combines this item with machinery and the full creature. Its matched controls establish masking of later footsteps, but both wrapped and unwrapped routes also complete with the pump off. A cloak-dependent stealth solution remains unproven.

The required cloak now has a playable safe rehearsal at `room.html?cloak=1`, linked from the quiet room. Use the ordinary **Pick up / hide / use** control or its keyboard binding while at the entrance. It wraps the player once for ten simulation seconds, then wears out. Restart restores it with the rest of the room. This rehearsal reuses the quiet room; it is not chapter 6 or a completed machine-masking encounter.

The provisional item choices are ten seconds, a quarter of ordinary source amplitude, and 28 acoustic steps of fade at each end. Duration follows the existing 840 Hz simulation clock, so pausing, audio backpressure or a slow device cannot spend the item in wall time. Repeated interaction cannot extend or recharge it. Exit interaction takes priority when in reach; elsewhere the cloak takes priority over stone pickup and hiding while it is unused and within 0.6 metres.

The gain multiplies new player clap, footstep and humming source increments before they enter the common solver. Movement, waveform shapes, sample rate, all three attribution components and hearing rules remain unchanged. Floor/sneak/hiding gains compose with the cloak. Thrown-stone impacts, environmental sounds and creature sounds are unchanged. Existing acoustic pressure and velocity fields are never cleared or scaled. The cloak can make the player's own revealing sounds weaker, so it has a visibility cost as well as a stealth benefit.

Optional extra clap/step feedback follows the same cloak gain at the completed tick. The browser check records actual AudioParam scheduling and requires ordinary clap feedback at 0.08 and wrapped feedback at 0.02. This scheduling assertion does not establish audible quality; physical audio output still needs a listening test.

`PlayerRoom.cloak` binds an owned validated pickup position to the room. Optional player state records use, remaining acoustic steps and fade position; rooms without the item keep their prior player-state shape. Version-5 world checkpoints require the item definition, preserve its state together with all fields/actors/mechanisms, and reject an older checkpoint version or a cloak-free level. Replay remains ordinary version-1 normalized commands: pickup is `interact`. The safe-room replay is bound to the full content hash and uses the usual exit route after wrapping.

## Validation

Three new unit cases check reach, one use, exact duration and fade bounds, snapshot ownership, malformed state, four matched source arms, actual full-field output, existing travelling sound, and complete world continuation through expiry. The matched emitted clap/hum/step amplitudes are exactly one quarter after the activation fade; stone impact increments and movement are identical. Actual CPU receiver energy for the isolated clap is one sixteenth of its control, within the assertion's tolerance. Picking up the cloak after the source has finished leaves the already travelling full field identical to its unwrapped control. A restored active cloak matches all subsequent receiver blocks, final player state and all five fields through expiry.

The first focused unit run passes, and the subsequent complete unit suite passes **199 tests**. Typecheck and lint pass. The first desktop and touch-emulated Chrome runs both pass ordinary pickup, pause/resume, repeated use, expiry and restart. Reports: `artifacts/cloak-unit-focused-20261014.json`, `artifacts/cloak-unit-all-20261014.json`, `artifacts/cloak-browser-first-20261014.json`. These are development checks, with SwiftShader and explicitly fake audio output. Later final-build/regression results are recorded below.

Current limits: chapter-six placement, a physical machine/creature stealth comparison, real Android/iPhone input and sound, human comprehension, and the full campaign remain unfinished. No new 60 fps or real-phone acceptance is claimed.

The ordinary CPU regression runs two fresh processes for each of four prototypes and chapters 1–3: **14 successful runs**, no hunts/catches, complete input/sample coverage and identical final hashes within each pair. All six pre-existing worlds also retain their exact hashes from `bell-solutions-20261014.json`. The new cloak exit replay completes in both processes with final hash `95ae955e3cdaecb336b5b444c4f92a84c4f167b0fed4b4efc94433ac0af74d64`. Report: `artifacts/gameplay/cloak-regression-20261014.json`, 67.771 seconds. This run precedes the local feedback adjustment and equivalent gain-helper extraction; its scope is CPU gameplay, not browser audio or a cumulative milestone.

The wider final-build browser run passes seven cases in 164.383 seconds: desktop/touch campaign completion, desktop/touch cloak with actual local-feedback gain scheduling, desktop/touch glass playthroughs, and audio backpressure. Both Bell Room cases fail at the old assertion requiring exactly two prototype links; the new cloak link makes three. Their traces, screenshots and contexts are preserved under `artifacts/cloak-browser-regression-first-failures-20261014/`, with the report at `artifacts/cloak-browser-regression-first-20261014.json`. The correction expects all three links, verifies the cloak destination and retains the 44-pixel size, overflow and complete gameplay assertions. No physics or timeout changes accompany this test correction.

The tested final production build has source fingerprint `20a71465a2440889ba6a4eadee934ed2729b7db1cce88ea48363a0dc555b735f`, asset fingerprint `5e06ee079d3a2de3890248f961d827ca4a4237fd5d44b9163a190d5b1cf28622`, and 548,465 bytes including provenance. All 65 non-title catalog strings pass the banned-word audit. SPEC and solver/hearing constants remain unchanged. The final focused unit report passes all three cloak cases after the gain-helper extraction.

The follow-up passes all **four** Bell Room and cloak browser cases in 53.045 seconds, without retries or skips, against the same production build. Both cloak cases now enter through the visible room link; the desktop case uses the mapped interaction key and the phone-emulated case uses trusted taps. The previously passing seven scenarios and these corrected Bell Room checks cover nine distinct scenarios across separate runs. The complete browser suite was not rerun. Desktop and 390-pixel portrait captures were inspected: wrapped status, the green player outline, room and controls are visible. These remain prototype graphics; a green outline is not final garment art. Saved failure evidence remains intact.

Reproduce with `npm test -- tests/unit/cloak.test.ts`, `npm run test:gameplay -- --out=unused-report.json`, and `npm run build`. On this host use `SW_AUDIO_OUTPUT=fake` and a free `SW_BROWSER_PORT` with `npx playwright test tests/browser/cloak.spec.ts tests/browser/bell-room.spec.ts tests/browser/campaign.spec.ts tests/browser/room-glass.spec.ts tests/browser/audio-flow.spec.ts`.

| Ignored evidence | SHA-256 |
| --- | --- |
| artifacts/cloak-unit-all-20261014.json | `0cf1c2c4980ac5975057fb627577130820e22dbce001007c04cef15adfbb5e5e` |
| artifacts/cloak-unit-final-20261014.json | `c4529bf420b66de5fcd484110de83e7733cf3441bde3715efd5d8a84700bb4b7` |
| artifacts/cloak-browser-first-20261014.json | `9ef188f22f2aebdcc17dfad3dd713bce42154275e3c3ca2c19dbb053c244037f` |
| artifacts/cloak-browser-regression-first-20261014.json | `5d2fcfdc663bda829bb45b03bf4d6ce04c89627e68bbca2e1d9f67f872703307` |
| artifacts/cloak-browser-followup-20261014.json | `4f3c4de784a23276571ac4bb6ad39e862ef1297eb8c374e0811d2e2e94da18c2` |
| artifacts/cloak-final-build-info-20261014.json | `ee8a62e4ad56f8a0cfee4ad4fa71150ae989a0f4f6d0c86139ed616b825be169` |
| artifacts/gameplay/cloak-regression-20261014.json | `82f22ef9a49c3b4875451c50db99b51ff5e43007d0d4f8140a155c0c377ceefc` |

## Full-creature comparison protocol

`tools/gameplay/cloak-encounter.ts` tests the next integration question with an ordinary walking footstep and a fully moving/listening creature. The frozen exploratory corpus uses initial separations of 1.5, 2.5, 3.5 and 4.5 metres, with four independent worlds at each: stationary, stationary with cloak, walking, and walking with cloak. Every world has the same available item; only ordinary use and movement inputs differ. The field is 160×80 cells with a 12-cell halo, all three components and unchanged solver/hearing/source settings. The player begins at (2, 3.125) m and the creature to its right facing left, seed 61873.

Each world runs 300 ticks, with cloak interaction at tick 90, movement in positive world y at tick 120, and stop at tick 141. This produces one ordinary footstep. Detection/alert/hunt counts score ticks 120–299. Creature head movement, navigation, collision, voices, self-noise handling and contact authorization all remain active. The measurement is an open-floor item comparison, not the later machine room or a campaign solution.

For every completed tick, a second blind brain receives only the recorded total ear samples, own pose, prior route reply and ordinary own-sound state. Its complete state must exactly equal the production listener's brain. The report retains those permitted inputs, actual hearing observations, state hashes, player-only ear samples, ordinary commands and emitted sources. Matching controls require identical player movement, quarter-amplitude source increments at the same cells/times, and silent stationary arms with no catches or detections. Actual receiver signals can differ in more than amplitude after the creatures choose different poses; those differences must not be reported as a simple gain ratio.

Run `node --import tsx tools/gameplay/cloak-encounter.ts --out=unused-report.json`. The output and journal must not already exist. Source/HEAD guards surround measurements, all original acoustic steps run, and failures preserve completed arms in the journal. A successful process establishes execution and matched-control invariants; it does not itself mean the cloak prevented detection. Inspect the per-arm outcomes before drawing that conclusion.

### Measured full-creature results

All sixteen worlds complete in 102.973 seconds. Every control invariant passes, and all 4,800 permitted-input brain replays match. The cloak reduces emitted footstep amplitude to one quarter at identical source cells and times. It does **not** prevent the ordinary walking footstep from waking this creature at any tested distance.

| Initial separation | Ordinary walking detection ticks | Wrapped walking detection ticks | Final creature mode in both walking arms |
| --- | ---: | ---: | --- |
| 1.5 m | 7 | 6 | investigate |
| 2.5 m | 6 | 6 | investigate |
| 3.5 m | 7 | 5 | investigate |
| 4.5 m | 6 | 5 | investigate |

Both stationary arms at every distance remain asleep with zero player source energy, detections and catches. Every walking arm generates exactly one footstep; none enters hunt or causes a capture in this five-second interval. The unwrapped control also avoids capture, so these results do not establish an escape advantage or cloak-dependent solution. Author the later stealth encounter around measured combinations of movement, cover and ambient masking; do not add a privileged cloak exception to perception or alter thresholds to force a desired result.

`cloak-encounter-audit.ts` independently reads the saved report, reconstructs all 4,800 blind-brain updates, checks observations/state hashes, recounts the outcomes, and verifies ordinary command schedules and matched movement/source controls. It passes. Separate negative controls corrupt ears, outcome counts, source gain, commands and trial coverage; all five are rejected. This is a saved-data audit, not a second physical solve. Run `node --import tsx tools/gameplay/cloak-encounter-audit.ts report.json`; it writes a new `.audit.json` and refuses to replace one.

Measurement source fingerprint: `ba100eb871bc003ad1c8c6a32474f356cfe54465cab3bd77a1ca065516b2b57d`, development after `52cfca7`. The auditor was added afterward. Typecheck and lint pass. No runtime, acoustic coefficient, source strength, hearing rule or browser asset changed during this diagnostic work; the prior 199-unit/browser evidence keeps its existing scope. No fresh phone, performance, machine-masking or campaign result is claimed.

| Ignored evidence | SHA-256 |
| --- | --- |
| artifacts/gameplay/cloak-encounter-20261014.json | `38950adf0149ab0ebba84617d572d559b044fa2b33c400019d4805770897f332` |
| artifacts/gameplay/cloak-encounter-20261014.json.audit.json | `535df6b6d01d3561e3f370c4946dbb5038597d3066d5f602d98fa804169d3bdd` |
| artifacts/gameplay/cloak-audit-negative-controls-20261014.json | `7bc67b504e36d377be0f31deba652e72ef57bb3762e60307cd99136471344ec2` |
