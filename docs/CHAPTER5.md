# Chapter five: echo encounter development

October 15, 2026. Chapter five is not playable yet. The [qualified direction fixture](ECHO_LAYOUTS.md) passes A2, but transferring its reflector to the ordinary moving creature has not yet demonstrated a useful escape. This document separates that gameplay investigation from the scripted perception gate.

The baseline below uses the original 0.4-second listening policy. The subsequent [stable head-angle change](MONSTER_LISTENING.md) improves ordinary two-clap direction estimates and retains separate fresh physical/regression evidence. It does not retroactively change these recorded failures or complete the chapel.

## Full-world transfer

`tools/gameplay/chapter5-echo-fixture.ts` authors a small 128×128 development room with the qualified north reflector and central four-cell moss section. The matched control replaces the reflector with moss. Both use the same collision map, player position, creature home/heading/seed, floor and ordinary inputs. The 32-cell halo remains inaccessible. The playable interior is only about 4.7 m across; this is not the specified large chapel.

Every arm runs six simulation seconds with the production player, freely moving creature, navigation, physical voices/footsteps and all five acoustic fields in all three Float32 classes. Physics, hearing thresholds, behavior and sounds are unchanged. The creature turns its own head. It receives only its ears, own pose, own-sound flag and replies to its own route requests. A second blind brain independently checks every decision during the physical run.

The actions are silence, two ordinary claps at ticks 0 and 60, or the production 24 Hz hum held for one second. The hum command uses pitch `18/26`; it exercises the ordinary source but is not an exact setting of the UI's 0.001-step slider. A playable route must use a selectable setting and be retested. Nothing teleports the creature or prescribes its bearing. Each position runs all three actions in both materials; the runner requires identical player source steps/cells/values and player positions between each pair. Quiet controls must remain completely silent and asleep, and the unused world-source field must remain zero. Reports retain the exact material/collision maps, input replay, source ledger, total/attributed ears, hearing observations, beliefs, body/head poses, complete final state hash and guarded source provenance.

## Initial four positions

The south, southeast, southwest and east positions complete 24 independent CPU worlds. Every quiet control stays silent/asleep, and every audible arm wakes the creature. No arm enters hunt or catches the player in this finite stationary-player interval. This does not qualify campaign frozen-player fairness or reckless-play danger.

Seven of the eight audible material pairs produce exactly the same creature body positions throughout. Southwest humming produces a maximum 0.091667 m separation; the closest approach to the player is unchanged. Some head angles, beliefs and detection counts differ. Thus it would be incorrect to say the worlds are identical, or to infer a useful escape from their absence of catches.

The first substantial difference in the recorded player-class ears occurs at ticks 10–13 while the bodies are still stationary. These comparisons may include different head headings; they are not fixed-sensor impulse responses. For the directly south source, the initial detection happens before the substantial reflection arrives. The ordinary listening voice subsequently occupies part of the self-sound interval. All audible arms have zero resolved bearings on ticks where sound is both detected and eligible for behavior. Other hearing observations can still contain bearings; this statistic is not a claim that no direction estimate ever exists.

The full saved-ear audit reproduces 8,640 blind-brain decisions, including the recorded route replies and own-sound eligibility, and independently recomputes bearing-error and outcome summaries. Eight altered reports are rejected: wrong schema, missing trace row, changed ears, changed brain hash, false summary, mismatched source ledger, altered command and changed map. The auditor does not independently repropagate fields, check the final-field hashes, validate collision/pathfinding, or derive the own-sound flag from sound emission.

## Near-reflector follow-up

Three further positions (north, northeast and northwest) complete another 18 worlds. These positions are development follow-ups chosen after the first result, not an independent random validation corpus. The substantial player-ear difference now appears at ticks 6–8. It changes some beliefs but still does not establish an escape advantage.

| Position / sound | Maximum paired body separation | Closest player approach, both materials |
| --- | ---: | ---: |
| North / claps | 0.103627 m | 0.600000 m |
| North / hum | 0.018333 m | 1.718750 m |
| Northeast / claps | 0 m | 0.600000 m |
| Northeast / hum | 0.000617 m | 0.600000 m |
| Northwest / claps | 0 m | 1.988738 m |
| Northwest / hum | 0.055000 m | 1.988738 m |

Across all **42 worlds**, every quiet control is silent/asleep, every audible arm wakes the creature, and all arms have zero hunt/capture ticks. All audible arms still have zero resolved eligible detections. The audits reproduce **15,120 full blind-brain decisions**. The physical runs execute 211,680 acoustic substeps and deliver 1,058,400 total sensor samples, with all three attributed classes; these counts do not imply a performance result.

The next investigation is the ordinary listening sequence: the creature can steer its head toward an ambiguous first cue, reset its stable-axis sample window while turning, and start investigation after 0.4 seconds. Its own delayed response also masks part of that interval. The fixed A2 experiment supplies a different head motion and burst schedule, so its passing ratio cannot establish this gameplay behavior. Any behavioral correction must be measured against this preserved baseline and regressed against existing chapter routes/danger/fairness; neither detector thresholds nor physical propagation should be relaxed to make the fixture pass.

A robust layout, ordinary escape route, larger chapel, visual/audio tells, reckless/frozen/checkpoint coverage, browser and real-phone completion all remain required. No chapter draft is added to the game on the strength of these results.

## Reproduce

Use unused output paths:

```sh
node --import tsx tools/gameplay/chapter5-echo.ts artifacts/gameplay/new-chapel-worlds.json south southeast southwest east
node --import tsx tools/gameplay/chapter5-echo-audit.ts artifacts/gameplay/new-chapel-audit.json artifacts/gameplay/new-chapel-worlds.json
```

The runner also accepts `north`, `northeast` and `northwest`; omitting positions runs all seven. Exit 0 means the experiment completed and its invariants held, not that the chapter passes. Physical timing in this diagnostic is not a performance measurement.

Retained reports under ignored `artifacts/gameplay/` are `chapter5-echo-south-20261015.json`, `chapter5-echo-other-positions-20261015.json`, their corresponding `*-audit-20261015.json` files and `.json.jsonl` journals. `chapter5-echo-first-comparison-20261015.json` retains the paired trajectory comparison, and `chapter5-echo-negative-20261015/results.json` retains all eight rejected corruptions.

The follow-up is `chapter5-echo-near-reflector-20261015.json`, with its journal and `chapter5-echo-near-reflector-audit-20261015.json`. `chapter5-echo-complete-comparison-20261015.json` covers all seven positions. Production runtime, physics, rendering and browser assets are unchanged; no new GPU/browser/phone or clean cumulative qualification is claimed.

Typecheck, lint and all 232 unit tests pass; the unit report is `artifacts/chapter5-echo-units-20261015.json`. The ignored evidence manifest `artifacts/gameplay/chapter5-echo-evidence-20261015.json` binds 166 files, SHA-256 `52c889c65c62e8a1516474ba2c8cb6c897bb195f903962ce3726120bfed55dd5`. Initial source fingerprint: `637d73ea83df820407aad0f45cb79765f3a7b0e251ced9f018191570dc29265f`; after adding the three follow-up positions: `c3fea190d452193d0b68452732049f0ef9ddca4afdbe15974a39ee1bc3458b1a`. Both run at dirty base `47badc62dbc8a278313e14a3c49510bdf7fec3f8`. The two earlier changed files are retained as reconstructed snapshots whose combined measured-source fingerprint exactly matches the initial reports; all other measured files remain unchanged.
