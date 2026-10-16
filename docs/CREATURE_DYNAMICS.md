# Creature behaviour v3: beliefs, listening pauses and search

October 15, 2026, branch `codex/gameplay-dynamics`, commit `33f5702`. This changes how the blind brain uses its own observations. Hearing (`src/monster/perception.ts`), every `HEARING` threshold, the creature's voices and footsteps, the solver, the three source classes and the world-side capture veto are unchanged. The creature still receives only its two ear streams, its own pose, its own-sound flag and replies to its own route requests.

## Why it changed

A read of the v2 brain and its archived traces found that encounters were shallow for structural reasons, not tuning:

- **Last-tick beliefs.** Memory was overwritten on every tick with a bearing, including quiet trailing ticks after the sound had ended. Distance came from that tick's loudness, so beliefs saturated at the 10 m clamp and often lay off the map. "Investigate" meant "walk along a jittery bearing to the nearest wall".
- **Deaf pursuit.** A moving body masks its own ears (the own-sound flag and the stable-axis window both reset), and at hunt speed the creature never stopped. Hunts were ballistic dashes to a stale point.
- **Static search.** Search stood still and swung its head faster than the head motor could settle, so it gathered nothing.
- **No cooling.** Alert never decayed except at the end of a full search/return cycle.
- **No variety.** The seeded generator was drawn once, so different seeds rarely changed anything.

## What it does now

| Behaviour | v3 rule (acoustic steps at 840 per simulated second) |
| --- | --- |
| Belief | One belief per heard **episode** (eligible sound with gaps under 168 steps). Distance is the nearest loudness estimate in the episode; the bearing is the most trustworthy one (resolved front/back beats ambiguous, then highest correlation), taken with the pose it was heard from. An unresolved bearing also keeps its front/back **mirror** point. |
| Listening | Unchanged: hold the entry heading 168 steps, turn 0.65 rad, hold until 1,008 steps, then investigate. A renewed listen (from search or return) draws a fresh turn direction from the creature's own seeded generator. |
| Investigation | Walks to the belief in 1,344-step legs, then stops for 462 steps (the 210-step self-noise tail plus a full stable hearing window) before continuing. On arrival it listens for 588 steps (with one head turn) and then searches. A newer sound episode sends it on again once that sound has a bearing; until then it keeps listening where it stands. A quiet investigation that cannot arrive still ends after 5,040 steps. |
| Hunt | Unchanged trigger (three separated eligible onsets) and attack tell (294 steps). Moves in 1,008-step legs at 2.6 m/s with the same 462-step listening pause, so it can re-acquire and redirect mid-chase. |
| Search | Walks to up to three probes: the belief (if more than 0.5 m away), the mirror point (if unresolved), and seeded points 0.8–1.6 m around the belief. At each it holds still for 588 steps and turns once to listen. Ends after the probes or 4,620 steps, then returns home as before. |
| Alert | Still +1 per separated eligible onset and still reset when search ends. Additionally decays by one after 5,040 steps without an onset. |
| Return | Walks home as before. It ends at home (within 0.25 m) or at a deadline set when it turns back: max(6,720 steps, twice the straight walking time home + 3,360 steps). That bounds a return blocked, for example, by a player in a doorway, by elapsed time alone; the creature then settles asleep where it is (no touch sense). The fixed 6,720-step bound came after `33f5702` (`cd56446`); the distance-scaled deadline came at `fad795b`. Restored version 1/2 saves get modeStep + 6,720. |

**Body contact (world side).** When the creature is touching the player and its step pushes into them, it now slides around the player instead.
- **The fix.** The body travels around the player's centre at the same distance, by the step's tangential length.
- **The bug it fixes.** Before, movement was blocked axis by axis, and a step that pointed even slightly into the player on both axes froze the body. In the chapter-5 chapel, a runner leaning on the creature's back held it at the corridor mouth for a whole return; it then slept there, 1.2 m from home (`chapel-run-2.json`). Now it gets home (`chapel-run-4-slide2.json`), and the runner still cannot get past.
- **Rules.**
  - Touching means tangent to within 1e-9 m. A body still closing a real gap, even a sneaking player's 0.77 mm per substep, closes it first.
  - The slide is taken only where the body fits and its cell stays open on its own route grid. Otherwise the step is blocked as before.
- **A first version was rejected by adversarial review.** It removed the inward part of the step anywhere within the 1 mm capture band and still applied the rest axis by axis. That version had three faults:
  - It stopped closing on a player sneaking straight away.
  - It let a pressing creature drift just outside the capture band at the end of a tick.
  - It could slide the body into a turn's cut-off corner, where its next route request threw and ended the run.

  All three are regression tests in `tests/unit/contact-slide.test.ts`.
- **Real-body sweep.** In 240 hunts into still players beside walls (chapters 2–3, drafts 4 and 7) there were no route failures, and tick-end contact stayed within 0.4–2.6 % of the old code. Contact is slightly lower because a creature whose target lies beyond the player now moves around it instead of pressing forever.
- **Scope.** This is body physics, not perception. The brain still sees only its own pose, and the A5 honesty audit passes. No shipped or draft solution presses into the player, so their final hashes are unchanged. The player's own movement against the creature is unchanged.

The route service is unchanged: it receives a requested origin and a belief or probe destination and returns the next straight-run waypoint over static walkability. Probes and mirrors are computed only from the creature's own memory, pose and seeded generator.

Brain snapshots are version 3. Version 1 and 2 saves remain readable: their hearing, memory, timers, route and generator survive; the new episode, cadence, arrival and search fields start empty (a restored v2 search plans fresh probes). Strict validation rejects inconsistent v3 state (search plan without search mode, misaligned clocks, invalid probes, episode clocks out of order).

## Evidence

All CPU, Float32 reference, fresh processes, at clean commit `33f5702` (source fingerprint `8816d8436559676b…` for the bot runs). These are development diagnostics, not cumulative milestone or release acceptance.

| Check | Result |
| --- | --- |
| Unit suite | 237/237 after the arrival-and-listen fix (the first v3 run failed `decoy.test.ts`; see below). Creature, checkpoint and honesty units 17/17. |
| A5 information boundary (`npm run test:honesty`) | Passed: zero forbidden imports or privileged inputs, counterfactual brain invariance, 15 rejected payload channels. |
| G1/G4 shipped solutions (`tools/gameplay/run.ts`, two fresh processes each) | Passed: 9 levels, zero hunts/catches, paired hashes identical (94 s). Chapter 2 final hash `94b520a4…`, chapter 3 `cf06609c…`; the six prototypes and chapter 1 are unchanged. |
| Drafts 4/5/7 replays (twice each) | All complete without hunt or capture; paired hashes `069f6ad4…`, `e22227c8…`, `9d975676…`. |
| Reckless corpus, chapters 2–3 (100 frozen seeds each) | **100/100 caught in each chapter**, no escapes or timeouts. Capture ticks: chapter 2 all at 263 (v2: 203), chapter 3 all at 144. |
| Frozen corpus (2 seeds × entry/world × chapters 2–3) | 8/8 never caught; zero player movement, player-attributed ear pressure and receipts. The world challenges exercised 1,677 hunt and 1,725 contact ticks in each chapter. |

Reports (ignored): `artifacts/gameplay/v3/solutions.json` (SHA-256 `fca4295f…`), `reckless-100.json` (`64ccb659…`), `frozen-2.json` (`ae143ff8…`), `honesty.json` (`f9340209…`) and `draft{4,5,7}-{1,2}.json`.

### Failures found and retained

- The first v3 build investigated until 3 s after the last sound, so a creature that paused mid-walk gave up at the mouth of chapter 3's side chamber, then searched back into the corridor and pressed against the player. `decoy.test.ts` failed (236/237; `artifacts/units-v3-first.json`). The fix is behavioural, not a test change: investigation now walks to the belief and listens there before searching. Chapter 3's existing input log then completes again, and the no-throw counterfactual stays blocked.
- The A5 honesty fixture's synthetic world gives route replies that never arrive, so the slower v3 cycle did not return to sleep within its 650-tick window (`Exercise sleep`). The window is now 900 ticks; every assertion is unchanged and the comparison count grows. **This fixture change needs owner acknowledgement.**

## Limitations

- At `33f5702`, seeds changed little in the short chapter 2/3 encounters (identical capture ticks). On the redesigned maps at `05c4141`, chapter 2 reckless captures spread over ticks 203–264 and chapter 3's are still identical (144). Variety shows in longer encounters (search probes, renewed turn direction).
- The creature can still press against a player who blocks its route; time limits end investigation and search, but there is no touch sense by design.
- The GPU parity checks for drafts 4, 5 and 7 and the chapter 3 encounter now compare the v3 decision state (`tools/acoustic-lab/brain-decisions.ts`); their browser runs are recorded where they were rerun.
- Earlier v2 measurements (`MONSTER_LISTENING.md`, `CHAPTER5.md` large-hall comparisons, direction/echo corpora that drive the brain) describe the v2 policy at their recorded revisions; their tools now run v3.
