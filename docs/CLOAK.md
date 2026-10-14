# Temporary muffling cloak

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
