# Holding a head angle while listening

October 15, 2026. The [full-world echo transfer](CHAPTER5.md) exposed a mismatch between the prescribed head turn in A2 and ordinary creature behavior. The creature previously turned toward each ambiguous estimate as soon as it became available, then began investigation after 0.4 seconds. Head movement repeatedly reset the stable-axis hearing window. A passing scripted A2 result therefore did not establish ordinary front/back resolution.

## Behavior change

On entering listen, the creature now remembers its own current head heading. It holds that first angle for 0.2 seconds, requests one 0.65-radian turn in its seeded scan direction, and holds the second angle until the 1.2-second investigation transition. The existing 3 rad/s physical head motor performs the turn; there is no teleport or prescribed ear recording. Head targets no longer follow unstable acoustic guesses during this listen interval.

Eligible repeated onsets can still trigger hunt immediately under the existing alert rule, including before that interval ends. Hunt speed, attack delay, capture permission, own-sound suppression, hearing thresholds, distance estimation, field solver, materials, three source classes and ordinary source strengths remain unchanged. Search retains its existing alternating head scan. This changes behavioral timing and requires new gameplay evidence; earlier route/bot/GPU evidence is not automatically promoted to this version.

Brain checkpoints now use version 2 and include `listenHeading`. New saves preserve the exact anchor through restoration. Version-1 brain saves remain readable: their measured hearing, memory, timers, route and RNG survive, while the new policy uses the owned home heading as its initial anchor. They do not replay the old policy's future trajectory. Invalid/missing version-2 anchors and unexpected version-1 fields are rejected. The enclosing world checkpoint format is unchanged.

## Physical comparison

Six full CPU worlds repeat the south-position comparison with the same materials, player inputs and production moving creature. Quiet controls remain completely silent/asleep. With two ordinary claps, both material arms now have three resolved eligible observations with median error **1.5°**, compared with zero resolved eligible observations in the old baseline. Closest player approach changes from 1.71875 m to physical body contact at 0.6 m: the creature actually follows the sound. No arm hunts or captures during this two-clap interval. The one-second continuous hum still has no resolved eligible observation; this is not a claim of universal localization.

The completed comparison repeats all seven positions and three actions in both material arms: **42 full physical worlds**. All 15,120 saved-ear brain decisions reproduce in the independent audits. Two claps now yield resolved eligible observations at every tested position:

| Player position | Absorbent room median error | Reflector room median error | Resolved observations in each arm |
| --- | --- | --- | --- |
| South | 1.5° | 1.5° | 3 |
| Southeast | 2.134° | 2.634° | 3 |
| Southwest | 2.634° | 3.134° | 3 |
| East | 0.5° | 2.5° | 3 |
| North | 1.5° | 1.5° | 3 |
| Northeast | 0.75° | 10.75° | 4 |
| Northwest | 0° | 2.5° | 3 |

All quiet controls remain silent/asleep, all world-source fields remain zero, and all arms have zero hunts/captures. Continuous hum still produces no resolved eligible observation. The maximum paired body-path separation is only **0.105390 m**; all clap arms reach body contact at 0.6 m. The two layouts still have no demonstrated escape advantage, and no chapter-five acceptance is claimed. This is a finite stationary-player fixture, not a large chapel or complete spatial robustness corpus. The analog hum pitch and saved-ear audit limitations in CHAPTER5.md still apply; the audit reproduces decisions from saved inputs, not field propagation or navigation independently.

Reports: `artifacts/gameplay/monster-listen-south-20261015.json`, `monster-listen-other-positions-20261015.json`, their corresponding `-audit-20261015.json` files, and `monster-listen-comparison-20261015.json`. The original six-world/42-world evidence remains under the paths in CHAPTER5.md. The eight negative audit cases belong to that earlier run; they have not been repeated for this behavior change.

## Regression repairs and checks

The initial focused unit run correctly found that the old three-burst synthetic schedule entered hunt before exercising investigation. The coverage fixtures now space their bursts at ticks 0, 60 and 120 so both phases execute. The information-boundary fixture explicitly records that schedule and moves its own-second-burst interval to ticks 60–68. Its seeds, two ownership scenarios, silence control, 650-tick length, required phases, positive controls and assertions remain intact. A separate rapid-onset test preserves the early-hunt check.

A new synthetic test drives the physical head-speed limit from the returned intents, starting away from the home heading, and requires a rear source to resolve within 0.18 radians by the end of the second burst. An initial over-strict assertion required every transient estimate to meet that bound; the saved failure and corrected fixed scoring point are retained. The unchanged hearing implementation needs its normal observation window. Checkpoint tests cover the new anchor, corruption rejection, exact resumption and explicit legacy migration.

The first full unit run passes 232/235. Its three failures are preserved. The active-voice restore fixture moves its snapshot from tick 36 to tick 24 to keep an actual voice pulse in progress. The information-boundary fixture receives the coverage-schedule change above. The third failure is a real chapter-three replay regression: the original crossing begins before the longer listen/decoy investigation has cleared the corridor.

The chapter-three input log now waits 48 additional ticks (0.8 seconds) before the same crossing. Throw aim, physical impact, geometry, movement speed, source strengths and exit interaction are unchanged. The replay completes in 337 ticks with zero hunts/captures. The paired unit counterfactual still requires the same route without the throw to remain blocked, and the creature must enter the side room in the thrown-stone arm. The successful standalone candidate has complete-world hash `9c5bc91df52d5c92c9722ccd921aadee17b65a338a35e6ffa6007646ec89ab51`.

After these fixes, all **235 unit tests**, typecheck and lint pass. The complete A5 diagnostic passes all **5,200 paired brain-state comparisons**, all 15 rejected boundary payloads, positive reacting-ear controls and own-sound cases. These are separate individual checks, not a clean cumulative milestone or hardware result.

All nine shipped prototype rooms/chapters complete in two fresh CPU processes each, with identical complete-world hashes and no hunts/captures. Both separate chapter-four/seven drafts also complete paired replays without hunts/captures and with exact matching results. These are 22 complete replays across 11 levels, not nine finished chapters. The unchanged hundred-seed reckless corpus catches **100/100 in each of chapters two and three**, with no escapes/timeouts. The four 30-second frozen entry/world cases retain zero displacement, player-ear pressure, audibility receipt and captures. Their world-sound challenges exercise 1,288 hunt / 899 contact ticks in chapter two and 1,677 hunt / 431 contact ticks in chapter three. These finite controls do not establish all checkpoint/ambient or future-chapter fairness.

Reports are `artifacts/gameplay/monster-listen-solutions-20261015.json`, `monster-listen-drafts-20261015.json`, `monster-listen-reckless-100-20261015.json` and `monster-listen-frozen-20261015.json`. The two-seed reckless prefix is retained separately and is not substituted for the complete corpus.

The standard GPU suite passes R1/R2 and the integrated comparisons on WebGPU SwiftShader and WebGL2 ANGLE Microsoft Basic Render Driver. The revised chapter-three route completes without hunt/capture and the creature enters the side room. Reports live in `artifacts/acoustic-lab/monster-listen-20261015/`. These are software numerical/behavior checks, not GPU speed measurements. The verified build is 988,177 bytes with zero banned matches across 92 non-title strings.

Both new ordinary-input browser checks pass: desktop and 390×844 emulated touch clap, observe the stable turn, pause/resume with the same anchor, then restart to a fresh sleeping creature. The report is `artifacts/monster-listen-head-browser-20261015.json`. Local browser checks use fake audio output and cannot establish audible quality or real-phone behavior.

The longer regression completes **12 passed, one skipped, zero unexpected failures or retries**. Desktop and emulated-touch progression complete chapters 1–3; both ordinary chapter-four and chapter-seven draft routes complete and restart. Chapter four retains the existing small retreat/switch-side response to body contact, used once in each route. The listener encounter hears, moves, pauses and restarts on WebGL2. Noisy ordinary contact respawns in **1,036 ms**, including a 91.8 ms rebuild, in this local sample. The skipped WebGPU canvas case reproduces the same native `mapAsync` Instance failure in both encounter and quiet-room control; it is not a pass. Offscreen WebGPU numerical checks run independently.

Both GPU backends pass the complete independent chapter-four/seven worlds and all four restores per draft. Creature decisions and body positions agree exactly; neither route hunts or captures. Chapter-four maximum relative field/sensor/attribution errors are 6.49e-7 / 7.40e-7 / 7.44e-7. Chapter-seven errors are 9.72e-7 / 8.90e-8 / 8.97e-8, with matching door/glass decisions. The unchanged 0.001 criteria remain enforced. Chapter seven still has tiny floating-state differences: the first glass-energy difference is 2.92e-83 versus zero, and the first stored-ear difference is about 7.28e-12. This is numerical agreement within the existing criteria, not bitwise identity of every CPU/GPU field or filter state.

The complete report is `artifacts/monster-listen-regression-browser-20261015.json`; `monster-listen-browser-summary-20261015.json` extracts outcomes, skip evidence, detours and respawn. Four `monster-listen-chapter-{four,seven}-{webgpu,webgl2}-20261015.json` reports retain the full numerical/restoration results. Across the new head-turn and regression runs, **14 cases pass and one is explicitly unavailable**, not a full repository browser-suite result.

Fourteen changed regression captures are saved as `docs/shots/monster-listen-<original-name>` and the original historical captures are restored byte-for-byte. The two new head-turn captures are `monster-listening-{desktop,touch}-20261015.png`. Representative head-turn, chapter-three, folded-passage, gallery and listener captures were inspected: controls remain readable, the phone-sized layout has no clipped gameplay controls, and the response/exit states are visible. Darkness, simple silhouettes and small scene details still need final art and first-player readability review. The capture ledger is `artifacts/monster-listen-captures-20261015.json`.

The fresh read-only Sauce account audit authenticates successfully and reports 54 matching ended jobs, zero active (`artifacts/sauce/monster-listen-account-audit-20261015.json`). The last allocation failure remains zero public-device concurrency; this audit does not establish available allocation entitlement. No further phone request or subscription change was made. Real-phone verification of this behavior remains pending.

Retained unit reports: `artifacts/monster-listen-initial-units-20261015.json`, `monster-listen-focused-units-20261015.json`, `monster-listen-units-20261015.json` and `monster-listen-units-fixed-20261015.json`. The last contains the 235-test pass. `artifacts/perception/monster-listen-honesty-20261015.json` contains the full information-boundary result. The decoy trace and candidate replay remain under `artifacts/gameplay/monster-listen-decoy-probe-20261015.json` and `monster-listen-chapter3-candidate-20261015.json`.

## Evidence and next work

The ignored evidence manifest `artifacts/monster-listen-evidence-20261015.json` binds 350 source/test/report/capture files, SHA-256 `fd91fea8083e68fdd07984d85f02d033528f548f45947b4325736d9274eddcbe`. Measured base: dirty `e092cce4709405a98eedf6291484231e157af6ba`. Current gameplay-source fingerprint: `c206cf4e1544173e06f7a1945dc9913b9072265756d883065c1d63a0d2f02186`; build-source fingerprint: `48de956be94d00ac6b61f7cf80da7baecc15af2fefb9fc287e62ae0ec442cf5e`; asset fingerprint: `9ca5056ed7bf7321152e129e0d3e24ea6360b2117482da50fd5ebbdee288bcd5`.

The first six physical worlds precede only the chapter-three replay timing edit within their measured source set. Reconstructed earlier replay bytes reproduce their entire source fingerprint exactly (`fc0394e5abc880ca18130027f2f827dc6ba2f8558b7dc547c8b943e7e886233a`) and are saved separately. The remaining 36 worlds and bot/draft runs match current source. The evidence script checks those fingerprints, exact report/audit binding, final-build files and assets, all reported counts, and the unchanged original specification hash. Earlier failed unit reports remain retained; they are not represented as passing runs of the final source.

Next is a larger chapter-five layout with an ordinary escape route and matched material controls that demonstrate useful misdirection. Continuous-sound ambiguity, first-player discovery, chapter pacing, remaining campaign chapters, complete fairness/lifecycle coverage and physical-phone acceptance remain open. These individual local results do not close a cumulative milestone or the full game. Performance failures remain visible and further 60 fps optimization stays deferred under the user's instruction.
