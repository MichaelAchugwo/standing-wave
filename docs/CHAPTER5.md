# Chapter five: echo encounter development

October 15, 2026. A large echo-hall development draft is now available at `room.html?draft=5`, separate from campaign progression and Continue. Two ordinary claps send the creature east in the stone hall while a matched moss perimeter brings it west into the crossing. This is the first useful full-world escape contrast. The draft does not complete the chapel: architecture, teaching/pacing, danger/fairness and physical-phone acceptance remain open. The [qualified direction fixture](ECHO_LAYOUTS.md) is a separate scripted A2 measurement.

The baseline below uses the original 0.4-second listening policy. The subsequent [stable head-angle change](MONSTER_LISTENING.md) improves ordinary two-clap direction estimates and retains separate fresh physical/regression evidence. It does not retroactively change these recorded failures or complete the chapel.

## Large-hall physical comparison

The candidate uses a 256×224 field and a 32-cell inaccessible air halo. Its interior floor measures 14.6875×12.1875 m. The first comparison freezes three player positions (southwest, south and northeast), the same creature home/heading/seed, and two ordinary claps at ticks 0 and 60. Each position also has a completely quiet control. Each arm runs 600 ticks (ten simulation seconds) with all five fields, all three source classes and the production freely moving creature. No head trajectory, sound-memory target or source label is supplied to the brain.

The paired material choice is the entire stone perimeter versus a moss perimeter; collision geometry, floor, spawn and commands remain identical. Unlike the earlier small north-reflector fixture, this tests stronger reverberation throughout a much larger room. The hypothesis is that it changes the creature's acoustic beliefs and route enough to create an escape opportunity. A difference in detection count or bearing alone will not qualify that lesson. Quiet controls, complete saved-ear decisions and matched player-source ledgers remain required.

`tools/gameplay/chapter5-hall-fixture.ts` freezes this initial candidate. `chapter5-hall.ts` records full physical worlds with guarded source provenance and a journal; `chapter5-hall-audit.ts` independently replays saved-ear brain decisions and validates summaries/commands/material fixtures. Its audit does not independently repropagate fields, check final-field hashes, prove navigation/collision or derive the own-sound flag.

All twelve worlds complete and the saved-ear audit reproduces 7,200 decisions. Every quiet world stays completely silent/asleep; every clap world wakes the creature without hunt/capture during the stationary interval. The unused world-source field remains zero. Matched player source ledgers, motion and collision geometry agree.

| Source position | Maximum paired creature separation | Resolved eligible detections, moss / stone |
| --- | ---: | ---: |
| Southwest | 5.245009 m | 3 / 0 |
| South | 2.218541 m | 4 / 0 |
| Northeast | 1.980000 m | 3 / 0 |

These counts are not an accuracy pass for moss. Southwest moss has two initially wrong resolved transients, then a correct direction before investigation; northeast moss also has large errors. The useful result is the resulting physical route. At southwest, moss sends the creature west while stone sends it east. The first substantial material-dependent ear difference occurs while the bodies are stationary (ticks 21, 18 and 18 respectively). Full trajectories and the annotated plot are retained in `artifacts/gameplay/chapter5-large-hall-comparison-20261015.json` and `chapter5-large-hall-trajectories-v2-20261015.png`. The first plot's overlapping caption remains preserved separately.

## Ordinary crossing and playable draft

After observing the southwest result, the route probe moves only the exit marker to cell (88, 40). It uses two claps at ticks 0/60, a northeast walk from tick 90, a northward walk from tick 201, and stop/interact at tick 451, within 480 ticks. The production player, freely moving creature, all physical footsteps/voices and complete fields remain active. Four controls share this input route: moss/stone with claps, and moss/stone with the claps removed.

| Route arm | Exit | Hunt / capture ticks | Closest separation |
| --- | --- | --- | ---: |
| Stone + claps | Yes | 0 / 0 | 5.204964 m |
| Moss + claps | No; creature blocks the crossing | 0 / 0 | 0.600000 m |
| Stone, no claps | Yes | 0 / 0 | 4.312321 m |
| Moss, no claps | Yes | 0 / 0 | 4.312321 m |

The quiet controls establish that clapping is optional, not a prerequisite secretly imposed by the level. The observed lesson is a safe crossing after revealing the room. This post-observation route is development evidence, not a blind validation corpus or chapter acceptance. The closed stone hall rings for a long time; whether repeated reckless noise remains sufficiently dangerous is unresolved and must be measured before promotion. No absorption, hearing threshold, physical rate or gameplay rule was reduced for this result.

`chapter5-hall-route.ts` is the maintained four-world route probe. `chapter5-hall-layout.ts` validates its exact fixture, paired commands and observed route outcomes before exporting the stone layout and bound solution. The draft level hash is `5eff1e378980bc0fb735d2d5e0301ebd62dbbf6fef5f3878dbc75d7cf3847427`. Two fresh production draft replays complete without hunt/capture and repeat exactly, including full final hash `ebf6f4d4e26ff93aad9999753f271eb44e8580cbaa65401005709ffed9487e57`.

Typecheck, lint, all 236 unit tests, the production build and its source/asset provenance check pass. The build audit records 1,539,106 bytes and zero banned terms across 95 non-title strings. All four focused browser cases pass: ordinary desktop/emulated-touch play and independent CPU/GPU worlds on both local backends. The live development server on port 5173 displays this draft. [VERCEL.md](VERCEL.md) explains hosting a pushed build for testing on a personal phone. Its first observed deployment failed on the older commit's exact engine pins; configuration commit `4975678` fixes the hosted install command. No successful Vercel deployment or new phone run has yet been verified.

The initial stationary/route reports used source fingerprint `00739e5449f5b4aaf569d703ccc0f46a9866cc8e3d8500bfc84fb00393f3d4e2` at base `665634b47e87e260cb3881335a73909041c08b7a`. Their exact 134 source files are preserved under `artifacts/gameplay/chapter5-large-hall-initial-source-20261015/`; runtime/UI integration came afterward. The tested build uses source fingerprint `6d9b235e50dedc3ead7092c6c10132bc45fe3328477760256dba1d6cf2a0482d` and asset fingerprint `49e5140758a4553283c1273cc855b3a33446bd3e38c4317703833551ef445574`.

To reproduce with unused output paths:

```sh
node --import tsx tools/gameplay/chapter5-hall.ts artifacts/gameplay/new-large-hall.json southwest south northeast
node --import tsx tools/gameplay/chapter5-hall-audit.ts artifacts/gameplay/new-large-hall-audit.json artifacts/gameplay/new-large-hall.json
node --import tsx tools/gameplay/chapter5-hall-route.ts artifacts/gameplay/new-large-route.json
node --import tsx tools/gameplay/listening-room.ts --draft=5
```

## Browser and GPU checks

`chapter5-draft.spec.ts` completes the crossing with ordinary keyboard/buttons and, separately, emulated two-finger touch. Both require the creature to move aside, actual exit interaction, zero captures, no horizontal overflow, a fresh asleep restart and untouched campaign progression. Exported routes contain 473 desktop ticks and 511 touch ticks; their timing differs from the authored 480-tick replay. Full-page crossing/exit captures are preserved under `docs/shots/chapter5-*-20261015.png`; the touch crossing and desktop exit were visually inspected. These captures show a sparse development hall, not completed chapel art.

`chapter5-parity.spec.ts` runs two independent full worlds per backend, each listening to its own numerical ears. Both finish the fixed route with exactly matching player states and gameplay decisions, zero creature-position difference and no hunt/capture. Each backend executes 6,720 substeps, checks 33,600 total and 100,800 attributed sensor samples, and restores its own GPU state at steps 392, 1680, 3514 and 6314. These include listening/voice, investigation, search and returning/footstep states. No CPU field is substituted at restoration.

Both local backends report maximum relative errors of approximately `5.44525e-7` for fields, `5.74020e-7` for total sensors, `6.05784e-7` for attributed sensors and `1.28259e-9` for rattle energy, below the unchanged `0.001` criterion. All five fields and all three classes are retained. This run uses Chrome software rendering, offscreen WebGPU presentation for numerical checks and fake audio output. It establishes neither audible quality nor real-phone behavior/performance. Windows software canvas limitations from earlier evidence are not waived by the offscreen pass.

The browser report is `artifacts/chapter5-large-hall-browser-20261015.json`; decoded results and route paths are in `chapter5-large-hall-browser-summary-20261015.json`. The tests served the verified build frozen at base `665634b`; only Vercel configuration/docs were committed while they ran. Runtime bytes stayed unchanged. Those hosting changes therefore do not retroactively change the tested build's recorded commit.

Both exported browser routes also complete in fresh CPU processes with all 32 commands consumed, zero hunts and zero captures. The desktop route delivers 6,622 substeps / 33,110 total sensor samples; touch delivers 7,154 / 35,770. Their respective full-state hashes are `f9f21d6a7bac9a3971b38903888401db99d62f4f66d87704449f72d58a1eb71e` and `6b800dce718647b717b8f833764b0552cba69d1432e4d0e6f0dd5a6d5d92ab35`. These are different input timings, so the hashes are not expected to match each other. Each UI route was replayed once; the fixed authored route separately has exact paired repetition.

The ignored evidence manifest `artifacts/chapter5-large-hall-evidence-20261015.json` binds 321 source, snapshot, report, driver and capture files (SHA-256 `ee7ec472f15dd6e42538ba4fcf7c2f3d7369802a455822c00ab28418fcc86b96`). The original brief's hash remains unchanged. The manifest is scoped local evidence with `qualified: false`; it does not close a cumulative milestone or the remaining chapters.

## Historical small-room experiments

The following reports predate both the stable listening change and the large-hall integration. Statements about unchanged runtime or no playable draft apply to those dated experiments only.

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
