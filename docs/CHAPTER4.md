# Chapter four: folded-passage draft

## Danger gap and first redesign probe (branch `codex/gameplay-dynamics`)

Draft 4 had no reckless or frozen evidence; it is now admitted to the bot runner (`--draft=4`).

**Measured.**
- First prefix: 1 of 3 reckless trials caught, frozen 6 of 6 uncaught (`artifacts/gameplay/draft4-prefix-3.json`).
- Two escapes were heard runners pinned against an attacking creature. The gap closed asymptotically but stayed outside the old 1e-9 m contact test: about 0.004–30 µm in the sampled traces. The capture contact tolerance is now 1 mm ([CREATURE_DYNAMICS.md](CREATURE_DYNAMICS.md)).
- After that fix, 7 of 10 reckless trials are caught (`draft4-contact-prefix-10.json`). The remaining escapes are photo finishes at about tick 220: the exit sits 0.89 m from the sleeping creature, so a runner can reach it as the attack tell ends. So draft 4 has not shown it meets the 90/100 danger criterion; three escapes in ten make that doubtful.

**First redesign candidate (`d1`, failed, retained).** `tools/gameplay/draft4-plans.ts`, probed with `chapel-probe.ts --family=draft4` (`artifacts/gameplay/draft4/d1-1.json`). It moves the exit behind the creature in a 1.09 m corridor and adds a 0.23 m sound-only duct from the filter passage to the room's far corner.
- Reckless seeds 0 and 2 are caught (tick 205).
- The hum, clap and quiet routes all stay blocked:
  - Sneaking footsteps carry along the narrow passages and wake the creature from about 9 m.
  - The 6 Hz hum through the duct is not heard at all.
  - The returning creature pressed against the player in the doorway indefinitely. That deadlock led to the bounded return in behaviour v3: at least 8 s, or twice the straight walking time home plus 4 s if longer.

**Second probe series (`d2`–`d5`, October 15; creature as of `588fec9`, before the arrival-latch fix `b48cdc1` and the contact slide `00df01f`; outcomes that depend on pinning were not re-measured).** All are in `tools/gameplay/draft4-plans.ts` and keep d1's guarded exit: the creature sleeps in a 1.09 m corridor, and while it is home no player route reaches the exit (checked statically for each plan). Reports: `artifacts/gameplay/draft4/d{2,3,4,5}-*.json`.

| Plan | Change | Result |
| --- | --- | --- |
| `d2` | d1 without the duct; a second, player-only south-west mouth from the vertical passage into the antechamber; moss floors on the approach | Reckless 3/3 caught. Ordinary route blocked: sneak steps woke the creature from the spawn room (tick 85), and every passage sound produced a far west-south-west belief, so it searched at the south-west mouth itself |
| `d3` | d2 with moss instead of stone for the corridor fills | First wake moved from tick 85 to 192: the rigid stone fills had made the room ring. After the hum the creature went west correctly, but its search walked the front/back mirror probe east into the corridor, ahead of the player |
| `d4` | d3 with the creature sleeping facing north | A west sound now mirrors west, so the search stays west. But the antechamber is too small for two mouths: random probes reached the south-west mouth and pinned the player |
| `d5` | No second mouth. A moss-floored, player-only lower passage runs from the junction under the room and enters the corridor through a south gap beside the exit | Ordinary sneak route completes (tick 1,291, closest gap 0.88 m, no hunt). Reckless bot 10/10 caught (seeds 0–9, all at tick 265). Frozen player never heard (alert 0). **But running straight through the lower passage escapes** (exit at tick 235, never hunted; `d5-5-direct.json`). The bot was caught only because its shortest path is the vertical passage. **Failed, retained** |
| `d6` | The lower passage starts at the spawn leg, west of the filter, and is lined with moss, so that only a hum through the filter should lure | Reckless bot escapes 2/2 (ticks 214–215): its shortest path is now the lower passage, and its own noise draws the creature west. The quiet route completes anyway (its steps are the lure), and the hum route fails on timing. **Failed, retained** |

**What the series shows.** In this room the north-facing creature hears every passage sound as coming from the west or north-west. Sound from the south gap is front/back ambiguous and takes the northern reading. So any noise, including a runner's, draws it out of the corridor to the north mouth. A second entrance into the corridor is then an escape route for a noisy player, and the hum is never needed: in d5 and d6 the player's own steps are the lure (d5's hum and quiet arms are identical, `d5-2.json`). The danger rule has to hold for every route a player can take, not just the bot's shortest one. The `run` arm (`chapel-probe.ts --arms=run`) now tests that.

**Next.** The lever is the creature's facing. Facing west, a sound from the south gap lies on its ear axis and is unambiguous, so a noisy intruder there draws it to the gap, where it can catch them. But a west sound then mirrors east, and the d3 failure returns: the search walks the mirror probe back into the corridor. A layout that works needs both:
- noise at the second entrance localized to that entrance;
- a lure whose mirror points away from the corridor.

The shipped draft 4 is unchanged, and **the full corpus confirms it fails the danger criterion.** Results at `00df01f` (clean run worktree; reports in `artifacts/gameplay/final/drafts-00df01f/`):

- **Reckless, 100 seeds: 69 caught, 31 escaped.** Every escape is a photo finish at ticks 214–221, as the 0.89 m exit-to-creature distance predicted. Catches came at ticks 213–263. Prefix of `reckless-draft4.json`: `5c217acf10c2f0be`.
- **Frozen, 2 seeds × entry/world: 4/4 never caught.** The world challenges drove 1,589 hunt ticks and 1,600 contact ticks each, with zero receipts or player movement, so fairness was genuinely exercised. Prefix of `frozen-draft4.json`: `d23a7e5e04aad829`.


October 15 listening-policy regression: both ordinary desktop/emulated-touch routes and both independent CPU/GPU comparisons with four complete-world restores pass after the [stable head-turn change](MONSTER_LISTENING.md). The fresh CPU draft solution also repeats exactly in two processes without hunts/captures. The route and geometry are unchanged. These current local checks remain separate from the initial measurements below and do not establish a finished chapter or real-phone acceptance.

Updated October 15, 2026. Open `room.html?draft=4`. This draft is separate from Continue and the playable chapters 1–3. It demonstrates the intended deep-hum/clap contrast with a moving listener and an ordinary-input exit route. It is not a finished chapter or release acceptance.

## Physical design and scope

The 152×96 field uses the eleven narrow expansions measured in [CORNER_FILTER.md](CORNER_FILTER.md), with the same materials and both bends. The matched control removes only those expansions. Cell spacing remains 5/64 m, propagation speed 30 m/s, with 840 physical updates per second and three Float32 source classes. Player sounds, hearing thresholds, body collision and interaction distance are unchanged. The creature receives its own ears, pose and permitted route information; it never receives the player position.

The narrow passage admits the player and blocks the larger creature, allowing experimentation from the entrance. Deep humming reaches the listener; its physical reply and footsteps reveal the destination. A clap from the same entrance does not wake it. The player then crosses the passage and enters the listener's room. The worn inscription suggests singing without explaining the underlying simulation.

This is an information/discovery demonstration, not a forced hum puzzle: the measured route also completes without humming. That route's footsteps eventually wake the creature. The current authored solution is only 26.67 simulation seconds, so it does not establish chapter pacing, human discovery or the required overall game duration. The art remains provisional and the destination is faint. Continuous position robustness, reckless-bot danger, frozen-player fairness, complete checkpoint coverage and physical-phone/human listening remain open.

## Full-world measurements

All arms use the production player, freely moving creature and complete CPU fields, with five total-pressure sensors and all three attributed classes. Six stationary arms run for eight seconds each; two route arms run for 1,600 gameplay ticks each. The held deep hum lasts two seconds; the clap is the ordinary finite source. Sources and hearing are not retuned between arms.

| Geometry / action | First listen tick | Maximum creature travel from home | Result |
| --- | ---: | ---: | --- |
| Matched control / quiet | none | 0 m | Sleeps |
| Matched control / deep | 24 | 0.7913 m | Responds |
| Matched control / clap | 25 | 0.7600 m | Responds |
| Expanded passage / quiet | none | 0 m | Sleeps |
| Expanded passage / deep | 26 | 0.7913 m | Responds |
| Expanded passage / clap | none | 0 m | Sleeps |

No stationary arm hunts or captures. The first deep-route script failed to finish because it demanded walking to the exact exit center while the creature stood nearby, even though the player had entered the normal interaction radius. That failed report is preserved. Centering the movement waypoints and interacting inside the existing exit radius produces completed deep and no-hum routes with zero hunts/captures. The no-hum route first listens at tick 260; both routes produce approximately 0.7991 m maximum creature displacement and end asleep. No runtime collision or exit rule changed to obtain the result.

The independent saved-ear audit reproduces all 9,280 moving-pose hearing observations, self-sound eligibility, final hearing states and recorded outcome summaries across the initial and corrected reports. It validates content/replay binding but does not independently repropagate fields or replay pathfinding/collision. Two subsequent fresh production replays of the generated draft match exactly: completed, zero hunt entries/captures, 22,400 physical steps and 112,000 total sensor samples. Their complete-world final hash is `9adcd503d259663e79e8c352bcbf4a93e0b08f1e8e077ac7cec06b444c665f47`. That hash, like the other reports in this section, was recorded at commit `e4c0641` against the pre-checkpoint content (`1ce219ef…c943`). It does not reproduce at the current branch head, for two reasons. The final hash covers the complete creature state, and the creature changed after `e4c0641` (`665634b`, `33f5702`). The final hash also covers the authored content, and the October 15 `passage-end` checkpoint changed that. Fresh `listening-room.ts --draft=4` replays on October 15, at the runtime merge, used the simulation code of that time. It has changed since (`cd56446`, `fad795b`, `7c35c32`, `b48cdc1`, `00df01f`). The current draft-4 final hash is `f9d92fa3…` (unchanged since `fad795b`; reconfirmed at `05c4141` in `artifacts/gameplay/final/merged3/drafts.json`). The table below gives the hashes recorded then:

| Content | Final hash |
| --- | --- |
| Pre-checkpoint, as at `33f5702` | `069f6ad429451ee50ce687176c2ec83646be34a2a8dadf8d6162944cae21ef5d` |
| Current checkpoint content (`be8fcbf4…7d60`) | `dfd0f8d53ca1921a481843e56be01fdd27bd7ca36b7fd558093a32f2e7315ffc` |

Both complete with zero hunt entries and captures, 22,400 physical steps, 112,000 sensor samples and 1,757/1,757 commands consumed (`artifacts/runtime-worktree/gameplay/fixer-{base-,}draft4-replay-20261015.json`, copied from the runtime worktree).

Draft content hash: `1ce219efc2223faefd5c08990665c71acc3282de2485f80e598a65669478c943` before the October 15 mid-level checkpoint `passage-end` at cell (100, 40) was added; it is now `be8fcbf4d4d7c16012ef868e068da611c0343bdf26a8761a47d8120a2e647d60` with unchanged solution commands ([CHECKPOINTS.md](CHECKPOINTS.md)). The original failed `chapter-4-draft.json` remains unchanged. The new content and bound solution are `chapter-4-filter-draft.json` and `chapter-4-filter-draft-solution.json`.

## Verification record

The full unit suite passes 231 tests, including replay binding, campaign isolation and player/creature clearance. An initial test fixture incorrectly passed extra point properties into the strict route schema; its 230/231 report is retained, and the fixture now supplies only x/y coordinates. Typecheck and lint pass.

Both full CPU/GPU comparisons pass under the local Chrome software-GPU test profile. Each backend simulates its own player and creature from its own ears for 22,400 physical steps, checks 112,000 total and 336,000 attributed samples, and compares all five complete fields at nine measurement points. Both worlds complete with no hunts/captures; player states and creature decisions agree, and creature positions differ by zero. World-class pressure remains zero in this non-ambient draft while player and creature classes are active.

The GPU world is restored from its own saved state at steps 392, 1,680, 9,814 and 18,494. These cover listening with an active voice/hum, investigation while humming, a later listening voice, and sleep before completion. It is never replaced with the CPU state to force agreement. Maximum normalized errors are identical across the tested backends: fields 5.2903e-7, total ears 6.1265e-6, attribution 6.1235e-6 and rattle energy 8.4213e-10, all below the unchanged 0.001 criterion. WebGPU uses offscreen rendering. The WebGPU case takes 4.3 minutes and WebGL2 1.9 minutes; these instrumented comparisons are not gameplay frame-rate measurements.

The first four-case browser run passes desktop ordinary controls and both numerical backends, but the touch route fails at the final approach. Its trace shows the player and returning creature pressing against each other beside the exit. A second two-case run waits for sleep before crossing the lower side, but touch still blocks: a resting creature can leave insufficient clearance below. A third upper-side route likewise passes desktop and blocks on touch. All three failed JSON reports, screenshots and traces remain retained. Neither fixed side is a robust solution across these input timings.

The first reactive test backs all the way to the room entrance before switching sides. It also passes desktop and fails touch after three blocked crossings: the long detour gives the creature time to reach the new approach. Its report and trace remain retained too. The final test retreats only 0.22 m from the blocked position before taking the opposite side, with at most four crossing attempts. It detects stalled movement from the player's own position; it does not read creature coordinates to choose a route, teleport actors, overwrite the field or change collision/thresholds. The wait for the creature to sleep is a test observation; the exported replay retains only ordinary player commands and their actual times.

Both final ordinary-control cases pass in 154.25 seconds, with no skips/retries/errors. They check clap/deep response, keyboard or simultaneous touch movement/sneak, completion, no captures, restart and draft isolation from Continue. Desktop completes in 1,724 simulation ticks without a detour; touch completes in 2,587 ticks after two short detours. The response/exit captures were inspected: controls fit the portrait layout, but the small scene and creature remain visually provisional. Four distinct browser scenarios have passing evidence across the initial numerical run and final UI run; this is not a full-browser-suite result. These tests cannot replace human discovery, physical-phone coverage or fairness review.

Both exported browser routes then complete in two fresh production CPU processes each. All four runs have zero hunt entries/captures and consume every command; each pair matches its full output and complete-world final hash. Desktop: 24,136 physical steps, 120,680 total samples, final hash `426844a0a9a41083a781207769abb239d08922866ee54a40e0dfb58e9550eb4c`. Touch: 36,218 steps, 181,090 samples, final hash `7eb4ae3e491afe83c0a36b7bb3f691cce5a903cb376a6e7322ae5f497df5b4b7`. The runner verifies the same build source before and after each replay. This establishes these concrete command sequences, not success for every timing or human strategy.

Local browser runs use fake audio and cannot establish physical audio quality, phone compatibility or 60 fps. The authenticated Sauce inventory request succeeds and finds zero active matching jobs among 54 matching entries in the latest 100. The preceding phone allocation was rejected for zero public-device concurrency; no new phone allocation is claimed for this draft.

## Reproduce

Use unused report paths from the repository root:

```sh
node --import tsx tools/gameplay/chapter4-filter.ts artifacts/gameplay/new-filter-world.json
node --import tsx tools/gameplay/chapter4-filter-audit.ts artifacts/gameplay/new-filter-audit.json artifacts/gameplay/new-filter-world.json
node --import tsx tools/gameplay/listening-room.ts --draft=4
npm run build
npx playwright test tests/browser/chapter4-draft.spec.ts tests/browser/chapter4-parity.spec.ts
```

The full-world runner also accepts selected arm names after the output path. It saves content, all ordinary commands, per-tick total/class ears and actor state, final fields' hash, and source/HEAD guards. `chapter4-filter-layout.ts` can generate new content/replay paths from a completed, content-matching route report. Its outputs are validated and bound by content hash; it refuses existing files.

Retained ignored reports are `artifacts/gameplay/chapter4-filter-world-20261015.json`, `chapter4-filter-routes-fixed-20261015.json`, `chapter4-filter-world-audit-20261015.json`, and `chapter4-filter-replay-{1,2}-20261015.json`. Unit reports are `artifacts/chapter4-filter-units-20261015.json` and `chapter4-filter-units-fixed-20261015.json`.

Browser reports are `artifacts/chapter4-filter-browser-20261015.json`, `chapter4-filter-browser-route-{fixed,upper,detour,local-detour}-20261015.json`. The first four reports contain retained touch failures; the final report passes both UI cases. Failure captures/traces are preserved under `artifacts/chapter4-filter-{first,wait,upper,detour}-browser-traces-20261015/`. Current captures are `docs/shots/chapter4-{response,exit}-{desktop,touch}-20261015.png`.

The browser command exports and paired CPU results are `artifacts/gameplay/chapter4-browser-{desktop,touch}-replay-20261015.json` and `chapter4-browser-{desktop,touch}-cpu-{1,2}-20261015.json`. `artifacts/chapter4-filter-browser-replay-check-20261015.json` records the checked pairs and exact source provenance. The ignored `chapter4-filter-replay-browser-routes-20261015.mjs` driver retains the extraction/verification procedure; reproduce a single result with `node --import tsx tools/gameplay/listening-room.ts --draft=4 --replay=<saved-replay.json>`. These exports are bound to the pre-checkpoint content hash `1ce219ef…c943`. `--replay` requires the current content hash, so at the checkpoint content they are rejected with `Replay was recorded for different level content`. This was checked with the base solution file, which is bound to the same hash. Their recorded results belong to commit `e4c0641`; reproduce them from that commit, because later creature changes alter the final state. There is no rebinding step, by design.

The verified development build uses source fingerprint `78114db23620f021e5bce12214ec84de3d0f4ea430de063118938bc4bfeb0ef3` and asset fingerprint `836d7bea9bc8f49d2d107ebe67d850d1645028792f2de5d06e5524be358ef0d4` at dirty base `e9907a9e5da93d1189367c154a2702b069786ae0`. `artifacts/chapter4-filter-build-audit-20261015.json` records the full build metadata and text audit: 987,716 bytes, 92 non-title strings, zero banned matches. No runtime source changed between the browser runs.

`artifacts/chapter4-filter-evidence-20261015.json` binds 56 source, test, report, capture and failure-trace files; SHA-256 `82463fad08932a5e8824460d21e3347fcbd2c561f5ecbb9a895fe94e2b5825d7`. Its ignored Python builder asserts the final unit/UI/GPU results, fresh-process replay equality and unchanged SPEC before writing the manifest. The final typecheck/lint pass after the last test-route change. These are development checks at a dirty base, not a clean cumulative verifier run. No release gate or milestone is marked complete.
