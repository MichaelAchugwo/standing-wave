# Reckless and silent-player diagnostics

October 16 (review fixes, `05c4141`, `codex/gameplay-dynamics`): a clean 100-seed reckless corpus on the shipped chapter 2 and 3 maps catches **100/100 in each chapter**, with no escapes, timeouts or crashes. Chapter 2 catches at ticks 203–264; chapter 3 all at 144 (`artifacts/gameplay/final/merged3/reckless-ch23.json`, SHA-256 prefix `e56cb674453d988d`). The frozen corpus stays at 2 trials per mode: 8/8 never caught, and the world challenges drove about 1,680 hunt ticks with zero receipts. This is development evidence. The bot never takes the routes that skip chapter 3's stone; see the next paragraph and DECOYS.md.

October 15 opening fix (commits `31d6acb` and `dc7d313`, after merging `codex/gameplay-dynamics` at `a0d76b2`): chapters 2 and 3 have new maps again ([CAMPAIGN.md](CAMPAIGN.md), [DECOYS.md](DECOYS.md)), so the part 2 corpora and prefixes below describe superseded geometry. `BOT_PROTOCOL`, the bot driver, the seed corpus (`1267f6b9…5dfa`), hearing, physics and capture rules are unchanged. Only sanity prefixes were run, from a clean tree at `dc7d313` (source fingerprint `6efe6dca8678d4d9c4bd28ccc2cf55e78e44cbbd5516cd55a4d8c0e6305c35a9`, `dirty: false`). **The 100-seed reckless and frozen corpora are pending (owner).**

| Prefix | Result | Ignored report SHA-256 |
| --- | --- | --- |
| `--trials=3 --modes=reckless` | chapter 2: 3/3 caught (ticks 264, 264, 202); chapter 3: 3/3 caught (tick 144); no crashes | `artifacts/gameplay/opening3-bots-reckless-prefix-20261015.json` `41e09cfb6c38e110776f0628c0cac522795106fe74bf7ac85afdbff57e182429` |
| `--trials=1 --modes=frozen-entry,frozen-world` | four 30 s timeouts; zero captures, receipts, player displacement and player-attributed ear pressure; the world challenges spent 1,678 hunt / 1,691 contact ticks (chapter 2, start (4.10, 2.38) m in the creature's bed) and 1,677 / 1,725 (chapter 3, start (6.21, 3.87) m in the hall) | `artifacts/gameplay/opening3-bots-frozen-prefix-20261015.json` `f30551cb96b52c8eca0c6e073904d5d92d6fe6c26345ccabe6e99a9ccd7fbcdb` |

After chapter 3's thicket was extended (`9f5ae98`, source fingerprint `b71e31a0e9c573858948ea71ff14a98817a5d26735630a17d775bbb05eceb6ea`) both prefixes were rerun with the same outcomes: reckless 3/3 caught in each chapter (chapter 2 at ticks 264, 264, 202; chapter 3 at 144), frozen 4/4 timeouts with zero captures, receipts, displacement and player ear pressure, and world challenges at 1,678 / 1,691 and 1,677 / 1,725 hunt / contact ticks. Those reports are marked dirty because the docs were being edited during the run; the fingerprint covers `src/` and `tools/gameplay/`, which were committed. Reports `artifacts/gameplay/opening3-bots-reckless-prefix-b-20261015.json` (`74fb09d0…6172`) and `opening3-bots-frozen-prefix-b-20261015.json` (`37052cf4…0a78`).

After chapter 2's alcove north wall was bared (`da64688`) and `codex/gameplay-dynamics` merged again (`741040c`), both prefixes were rerun on a clean tree (source fingerprint `3fe19ff135b82b2977a02a708398ab062578f43da679bb7f01136e91873138e5`, not dirty): reckless 3/3 caught in each chapter (chapter 2 at ticks 264, 264, 202; chapter 3 at 144), frozen 4/4 timeouts with zero captures, receipts, displacement and player ear pressure; the world challenges spent 1,678 / 1,721 hunt / contact ticks in chapter 2 and 1,677 / 1,725 in chapter 3; no crashes. Reports `artifacts/gameplay/opening3-bots-reckless-prefix-c-20261015.json` (`01055424…d4d9`) and `opening3-bots-frozen-prefix-c-20261015.json` (`b843fc40…c59b`).

**Why the bots are caught now.** In chapter 2 the shortest static route is the short lane, which ends at the creature's bed; the bot runs into the body and its claps every second raise the alert to a hunt. In chapter 3 the route runs from the tunnel mouth straight along the corridor into the sleeping body; the claps do the same.

**Every route, not only the bot's.** The merged `run` probe arm asks whether a player who runs a route without clapping gets through. The chapter 2 and 3 arms in `tools/gameplay/opening-arms.ts` answer that for these maps (tables in CAMPAIGN.md and DECOYS.md). Chapter 2's short lane stops every gait. Its long lane, run from the spawn without a clap, now passes in 334 ticks without being held: one of the documented non-sneaking exceptions. Clapping and then rushing the short lane, or throwing the stone into the gallery mouth first, is blocked: the exit moved to (55, 11) and stone jambs narrow the gallery mouth. Chapter 3 without a throw is held at the bed, and the hall bypass is blocked. A clap, though, sends the creature off its post. Clap-and-follow and clap-and-circle routes complete (DECOYS.md), so the stone is not necessary. With a throw, any crossing gait gets through. Neither result is a 100-seed statistic.

October 15 opening part 2 (commits `2fe8994`–`f4d7df5`): chapters 2 and 3 have new maps (see [CAMPAIGN.md](CAMPAIGN.md) and [DECOYS.md](DECOYS.md)), so every earlier chapter 2–3 corpus describes superseded geometry. `BOT_PROTOCOL`, the bot driver, the seed corpus (`1267f6b9…5dfa`), hearing, physics and capture rules are unchanged. Only the sanity prefixes were run, from a clean tree at `f4d7df5` with source fingerprint `2b2ff468146d83e37c42dc0398655720772aa9569da764af8582b365115deb31`. **The 100-seed reckless and frozen corpora are pending (owner).**

| Prefix | Result | Ignored report SHA-256 |
| --- | --- | --- |
| `--trials=3 --modes=reckless` | chapter 2: 3/3 caught (ticks 266–268); chapter 3: 3/3 caught (tick 145); status completed, 24.5 s | `artifacts/gameplay/opening2-bots-reckless-prefix-20261015.json` `6e22ebd27d3680dbffe96b268cbe37f972ff69e8808da46313c0e2c006aff6a7` |
| `--trials=1 --modes=frozen-entry,frozen-world` | four 30 s timeouts; zero captures, receipts, player displacement and player-attributed ear pressure; the world challenges spent 1,676 hunt / 1,725 contact ticks (chapter 2, start (4.10, 2.46) m on the grate lane beside the bed) and 1,677 / 1,725 (chapter 3) | `artifacts/gameplay/opening2-bots-frozen-prefix-20261015.json` `adc2bafa9d73a5e3e6f9562e4729a55bce7e02118db8cfb11c302cdd64e115a5` |

**Why chapter 2's bot is caught.** The shortest static route runs from the bars-side spawn through the far-west way out, along the thicket band and up the grate lane past the creature's bed. The tick-0 clap carries through the bars at about 18 times the hearing threshold, so the creature wakes. After its 1.2 s listen it walks toward the bars, into the lane, before the running bot gets there, and pins it.

**Exploratory, not protocol evidence:**

- Seeds 3–14 run in-process with the same driver and encounter path on the shipped chapter 2: 12/12 caught, ticks 208–325 (`artifacts/opening2/bot-shipped-ch2-seeds3-14.txt`).
- Earlier candidate maps escaped. Candidates B and C let every bot out in about 2–3 s, because their bar gaps had been left as stone, so the alcove claps never reached the creature (`bot-B1.txt`, `bot-C1.txt`). They are failures of those candidates, not of the shipped map.

A prefix does not establish the 100-run criterion, and nothing here covers human strategies such as running the grate lane without clapping.

October 15 opening follow-up (commits `4838a3d`–`b3dba49`): Arrival's redesign, the sound-revealed exit glyph and the atmosphere-only intros change no creature, hearing, bot or chapter 2–3 content. Chapter 1 has no creature and stays outside the corpora. `BOT_PROTOCOL` and the seed corpus (`1267f6b9…5dfa`) are unchanged. Only sanity prefixes were run; the owner runs the full corpora:

| Prefix | Result | Ignored report SHA-256 |
| --- | --- | --- |
| `--trials=3 --modes=reckless` | chapter 2: 3/3 caught (tick 264); chapter 3: 3/3 caught (tick 145); status completed, clean HEAD `b3dba49` | `artifacts/gameplay/opening-bots-reckless-prefix-20261015.json` `d8fe5d0e239aac3b88343889052df0cf80c8e396f490222eedbd668940f07a5f` |
| `--trials=1 --modes=frozen-entry,frozen-world` | four 30 s timeouts, zero captures, receipts, player displacement or player ear pressure; world challenges spent 1,677 hunt / 1,725 contact ticks in each chapter | `artifacts/gameplay/opening-bots-frozen-prefix-20261015.json` `071cc429edebfb969be311ca2e915ba1e60ffe8742f4f15b665f6a9ea8080bfc` |

Both share source fingerprint `4f84c4d20fb00a2b0a812eda80a7af2b305de80cb4739c61b67dfbf16e13c717`. The frozen report is marked dirty because this documentation was being edited during the run; the source fingerprint, which covers `src/` and `tools/gameplay/`, is identical. A prefix does not establish the 100-run criterion.

October 15 listening-policy follow-up: after adding stable head-angle holds, the unchanged 100-seed corpus again catches 100/100 in both chapters 2–3. Four 30-second frozen entry/world cases keep player movement, player-attributed ear pressure, receipts and captures at zero. World challenges exercise 1,288 hunt / 899 contact ticks in chapter 2 and 1,677 hunt / 431 contact ticks in chapter 3. [MONSTER_LISTENING.md](MONSTER_LISTENING.md) records these reports, the unchanged danger/fairness rules and the separate chapter-three solution timing correction. No full-campaign or universal fairness acceptance follows.

Development after `d11c997`, 2026-10-14. Successful solution replays do not prove that noisy play is dangerous or that silent play is safe. These checks exercise the complete CPU field, moving sources/ears, blind behavior, navigation, body contact and world capture veto with ordinary player inputs. They do not qualify perception, phone performance or the full campaign.

Later contact-rounding/ambient development after `870000a` reruns a bounded ten-seed prefix in each chapter (10/10 catches each) and all four thirty-second silent diagnostics (zero violations). It does not rerun the full hundred seeds. [AMBIENT.md](AMBIENT.md) records exact hashes, a repeatable changed final hash for one contact case, and the unchanged chapter solution hashes. The full-corpus results below belong to the earlier source revision.

## Fixed protocol

`tools/gameplay/bots.ts` declares the protocol before measurements: 100 route/monster seed pairs generated by xoshiro128** from `0x5245434b`, a 1,800-tick (30 simulated second) timeout, and claps at tick 0 and every 60 ticks. Corpus SHA-256 is `1267f6b9a4b8267a227a87fd822941755df21bc0979ab019ca1db3572c4e5dfa`. A requested diagnostic prefix never changes the generated corpus.

The reckless controller sees only static collision geometry, its own position and the ordinary exit. It follows a shortest clearance-aware grid route, with seeded BFS tie ordering, at full commanded running speed. It does not see monster positions, beliefs, modes or receipts, chase a monster, wait for hunt, throw a distraction, or deliberately linger. It uses ordinary interaction on reaching the exit. Physical walls or actors may block its commanded motion. A navigation-only test runs all 200 seeded routes through the actual player/collision code without a monster; each reaches its exit within ten simulated seconds. Its empty sensor backend tests navigation only, not acoustic correctness.

Seed variation currently changes route tie ordering and the creature's head-scan direction, not the authored map or spawn. Different seeds can therefore have identical physical outcomes, especially in Chapter 3's straight corridor. A 100-seed result is not evidence for 100 different layouts, human strategies, checkpoint positions or a statistical population of play styles.

Each measured trial runs in a fresh Node process with all three physical source classes and the original 840 Hz / fourteen-substep tick. Reports retain exact content/seed/source hashes, commands, the planned route, sampled poses/beliefs/timers, contact/hunt counts, completion/capture, and the final full field/player/monster hash. A JSONL journal retains completed trials if a later trial fails. Outputs refuse to overwrite an existing report. Earlier failures are never replaced by reruns. The runner checks source/revision identity before each trial and after the final trial; a change ends the run with its completed prefix retained and an explicit execution-failed status. It records Node/OS identity and includes the package manifests in its fingerprint. The first baseline predates that automatic guard; its unchanged source fingerprint was separately checked after all 200 trials completed.

`frozen-entry` sends no commands from the authored entry for all thirty seconds. `frozen-world` additionally starts at the closest legal cell outside the creature's body and injects a physical 30 Hz / 0.12 s / 0.12 amplitude world-class pulse there every second. This second case challenges contact safety during actual investigation/hunt; it is a synthetic test fixture, not a shipped ambient mechanism. It does not inject a belief, player target or hunt state. Neither frozen case issues movement or player-source commands. The test requires zero movement, zero player-attribution pressure at monster ears, no audibility receipt and no capture.

These diagnostics currently cover chapters 2–3. They do not yet include every shipped room/start/checkpoint or complete authored ambient cycles. The world fixture is not a substitute for that missing G3 coverage. A finite silent-player corpus also cannot prove universal fairness; the world-only receipt rule and privileged-state audit remain separate requirements.

## Initial observations

The first two reckless seeds **escaped Chapter 2 in 141–142 ticks with no hunt**, while both were caught in Chapter 3 at tick 143, after the hunt tell. The complete baseline confirmed **0/100 caught in Chapter 2 and 100/100 in Chapter 3**. Chapter 2 therefore failed the danger check. Its trace shows alert staying at one while later claps overlap own-action suppression and the player rapidly crosses the lower route. This is an observed interaction between the short route and provisional hearing/behavior; it does not establish the sole cause or justify weakening the catch requirement. An isolated alternate-exit probe also escaped and was not adopted. Neither hearing thresholds nor physics were changed to tune this result.

The first frozen seed completed both thirty-second variants in both chapters without any capture, player movement, receipt or nonzero player pressure. In the world challenge, Chapter 2 spent 1,057 ticks in hunt and 60 ticks at contact; Chapter 3 spent 1,677 ticks in hunt and 1,190 at contact. The challenge therefore exercised actual danger/contact, unlike a silent zero-field baseline. These four cases are finite diagnostics, not G3 acceptance.

| Initial ignored report | SHA-256 |
| --- | --- |
| artifacts/gameplay/bots-reckless-initial-20261014.json | `479304c1ea051174703c70cde87ac29cad3dca6241f0ea42b2e09448fa24456f` |
| artifacts/gameplay/bots-frozen-initial-20261014.json | `e135c7dd2df1c3de7333543ba6aeb595b3caaccd4e56125555089535482955d9` |

## Running the diagnostics

From the repository root:

```powershell
node --import tsx tools/gameplay/bots-run.ts --trials=2 --modes=reckless --out=artifacts/gameplay/new-reckless-prefix.json
node --import tsx tools/gameplay/bots-run.ts --trials=100 --modes=reckless --out=artifacts/gameplay/new-reckless-corpus.json
node --import tsx tools/gameplay/bots-run.ts --trials=1 --modes=frozen-entry,frozen-world --out=artifacts/gameplay/new-frozen-prefix.json
```

`npm run test:bots --` accepts the same arguments. Its default is 100 reckless trials in each current eligible chapter; frozen variants are requested explicitly. Use a fresh output path for every attempt. Exit 1 means a measured reckless catch fraction is below 0.9, a frozen invariant failed, or execution failed; inspect the completed report/journal to distinguish these. A prefix cannot establish the 100-run criterion. Exit 0 does not establish G2/G3 acceptance while their prerequisites/coverage are incomplete. No real-phone, audible-output or 60 fps result is implied.

**Silent process crashes (October 15, `codex/gameplay-dynamics`).**
- **What happened.** On this host, a trial's child process can die with a non-zero exit and no stderr or stdout. The 100-seed chapter-five corpus at `1d2ef2a` was lost that way after 44/44 catches.
- **Retry rule.** Such a crash is retried once with the same seed. Trials are deterministic, so the retry runs the identical trial.
  - A second silent crash stops the corpus.
  - So does any failure that prints anything, including a crash after partial output.
- **Where crashes are recorded.** Every crash goes into the report's `crashes` list (chapter, mode, seed, exit code and signal), into the JSONL journal as a `{"crash": …}` line, and into the printed summary.
- **What is not affected.** This rule covers only a trial that produced no result. A completed trial's result is never rerun or replaced, and pass criteria are unchanged.
- **Source scope.** The source fingerprint (`tools/gameplay/source-state.ts`) covers `src/`, `tools/gameplay/` and the package manifests. It is shared with the draft replay runner and the chapel probe.

## Revising the shared hall

Chapter 2's route now turns through the creature's reachable hall before the exit, instead of offering a quick bypass along the bottom. Physical stone and moss define the corridor; the safe barred alcove remains. The creature starts inside that hall. There is still enough space to sneak around its body, and an ordinary 977-tick solution uses the right edge before turning toward the upper exit. No forced wait, sound trigger, hunt override or bot-specific rule was introduced.

The first narrow candidate caught its initial reckless seed and passed the exact CPU quiet route. Browser input then exposed a real usability problem: a small overshoot at the lower corner left both desktop and emulated phone players outside the upward passage. Their failed report/traces are retained under `artifacts/gameplay/chapter2-wall-turn-*`. The wall now extends down to guide the turn, so holding right aligns the body before moving up. The earlier 100-seed candidate run was deliberately superseded after 32 completed trials; the source-change guard correctly stopped it and retained the prefix. Those 32 catches are not a completed corpus or evidence for the final layout.

The original replay metadata update initially used unsorted JSON hashing and was rejected by the ordinary runner. It now uses the repository's canonical `hashJson` function; the content-match assertion remains intact. Two longer CPU checks also reached Vitest's default five-second host timeout during concurrent workloads. The new 200-tick paired-world fixture has an explicit 60-second execution allowance; it does not change physical simulation time or any gameplay/numerical threshold. Existing tests retain their assertions and limits.

`tests/unit/fair-contact.test.ts` strengthens the silent-player check with a positive control. Two independent complete Chapter 3 worlds receive identical physical pulses assigned to world versus player attribution. For every one of 200 ticks their total sensor arrays, entire blind-brain state and physical body state must match. The world-origin case never receives a player receipt or capture; the player-origin control must produce a capture after the hunt tell. Neither player issues commands. The control is explicitly a fixture-injected player source, not a claim that a silent player emits sound. This rules out a blanket idle-input immunity or disabled capture as the explanation for the finite safety result.

## Final layout validation

The final complete reckless corpus catches **100/100 in Chapter 2 and 100/100 in Chapter 3**, with no escapes or timeouts. Capture ticks (zero-based) range from 203 to 264 in Chapter 2; all Chapter 3 trials capture at tick 143. An independent report audit checks all 100 unique indices per chapter against the frozen seed pairs and current canonical content hashes, verifies that every input tick commands unit-length running movement, and verifies a clap at exactly each multiple of 60 ticks. It also checks terminal capture/completion metadata. No sampled outcome is discarded. Source fingerprint: `7ce28d54023b3461f06768ef105e66584cc4b0081c305565760fadf5edc3571f`.

| Ignored corpus or failure report | SHA-256 |
| --- | --- |
| artifacts/gameplay/bots-reckless-100-baseline-20261014.json | `72515a617e238b56e23b9ba5078a094f9c58f7ff5cb0e66df6204a5223ff3e10` |
| artifacts/gameplay/bots-reckless-100-revised-20261014.json (superseded 32-trial prefix) | `532851de7169ba17a638001935c58e53365e89fe7938d010780df96064dbecb3` |
| artifacts/gameplay/chapter2-wall-turn-browser-failure-20261014.json | `df5435eb667a2d28a4dd347205eed9ef7da41d1b1b4287860d5077eee0d5ffd2` |
| artifacts/gameplay/bots-reckless-100-wall-final-20261014.json | `4ac68b292c4d87956533aa6846a60e75a77b931c24d5b166f95ac74650d39fc2` |

Strict typecheck, lint and production build pass. All **147 unit tests / 25 files** pass with `npm run test -- --maxWorkers=1`. Earlier overlapping runs also caused unrelated existing CPU tests to exceed their five-second host limit; a four-worker retry still timed out, while the final single-worker run passes without changing those tests or their limits. This is execution scheduling, not a simulation-rate or performance qualification.

All five shipped prototype/chapter solutions finish without hunt/capture and reproduce full state hashes in two fresh CPU processes each. Chapter 2's final solution is 977 ticks / 13,678 physical steps; its full-state hash is `6bb57470a2c8f5fe4c428168261ce3f0446cbd0eb069f80e3d2489f219c8907e`. Its content hash is `634e386f14c7b5d5b642ab7df84b524df1a0b53b63a393a9748c628c9f69ee99`. The other four solution hashes remain unchanged. Report `artifacts/gameplay/revised-hall-wall-final-solutions-20261014.json` has SHA-256 `365656fb70755e4c33c29e3a5a695d1449331300c21943529570275e9c94085c` and source fingerprint `2ed6dd05aea08d423a8814e90aba20bcfde2fdc3553faab980549d45b6d4cb77`.

The final browser suite reports **19 passed / one known Windows software WebGPU canvas skip**, no unexpected failures or retries. Desktop and touch-only Chrome emulation complete all three halls through ordinary inputs, then restart and continue in landscape. Fake audio output is explicit. Report `artifacts/gameplay/revised-hall-browser-final-20261014.json` has SHA-256 `ba954e09b5a97282ae90ef4770fc4d832c0b6ad79525c3083e820357fa15141d`. Inspected updated desktop and portrait barred-hall captures: the lit bars, nearby creature and upper exit are legible, and primary controls fit. Darkness beyond the current wave and simple procedural art still need human comprehension/accessibility review. Captures do not prove physical-phone usability.

The four final thirty-second frozen diagnostics also pass. Chapter 2's world challenge has 897 hunt ticks and 230 contact ticks; Chapter 3 has 1,677 and 1,190. None records a capture, player displacement, player-attribution ear pressure or receipt. Final report `artifacts/gameplay/bots-frozen-wall-final-20261014.json` has SHA-256 `9bd3551ae4657d67957a8611a898b1c416456ee83d030bf12470c58c1a1be51d`. The initial frozen report above belongs to the old Chapter 2 geometry and is not reused as evidence for the revision.

No new clean milestone, full G2/G3 acceptance, phone/Colab execution, subjective audio or 60 fps result is claimed. The incomplete perception prerequisites, complete ambient/checkpoint coverage and remaining six chapters remain required.


## October 15 — surface-source regression

After applying the existing floor gains to monster footsteps, the unchanged 100-seed reckless corpus was rerun in fresh processes. Chapters 2 and 3 each catch 100/100 runs, with no escapes or timeouts. The four 30-second frozen entry/world challenges also finish without capture, player displacement, player-attributed ear pressure or a capture receipt. The world challenges still include 897 hunt / 230 contact ticks in Chapter 2 and 1,677 hunt / 1,190 contact ticks in Chapter 3. These contact cases continue to exercise the fairness rule rather than merely staying out of reach.

Both reports pass source/HEAD guards and share source fingerprint ca9a7b34064cb39d543edaf1fc4640a5b9186c016971a558a0c206dc1b258608 on dirty base 34d89c3. The seed corpus hash remains 1267f6b9a4b8267a227a87fd822941755df21bc0979ab019ca1db3572c4e5dfa. Reckless execution took 739,401.9587 ms; frozen execution took 118,943.5901 ms. These are CPU test durations, not gameplay frame rates.

| Ignored report | SHA-256 |
| --- | --- |
| artifacts/gameplay/monster-floors-reckless-100-20261015.json | 619c99fbfcc728526e72f621d37c0b888beba48f0acaedae9137eaedeef2189a |
| artifacts/gameplay/monster-floors-frozen-20261015.json | 1304224323dcbc7220981612e67b196f91d59339dd842f233671f5d0943d4c70 |

No bot steering, corpus, duration, source strength, hearing threshold or fairness rule was weakened. This revalidates the existing development corpus for the corrected footstep sources. It does not complete the outstanding perception prerequisites, all checkpoint/ambient cases, later chapters or universal frozen-player acceptance.
