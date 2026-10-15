# Authored opening halls

The separate [echo-hall draft](CHAPTER5.md) is available at `room.html?draft=5`, alongside drafts 4 and 7. Its ordinary two-clap crossing now has matched physical material controls and repeated CPU completion. All drafts remain isolated from Continue and the chapters 1–3 sequence. See [VERCEL.md](VERCEL.md) for hosting a pushed build on a personal phone; a successful deployment does not qualify chapter completion.

October 15 listening update: the [new head-turn policy](MONSTER_LISTENING.md) passes fresh paired CPU solutions and ordinary desktop/emulated-touch progression through all three opening halls. Chapter three's authored replay waits 48 extra ticks (0.8 seconds) for the same stone decoy to clear the passage. Layouts, ordinary inputs, physics and progression are unchanged. The 100-seed reckless corpus still catches every bot in chapters two/three; four frozen controls remain uncaught. These results do not replace real-phone or later-chapter acceptance.

The separate [chapter-seven first chamber](CHAPTER7.md) is available at `room.html?draft=7`. Its data uses the chapter loader's validated doors, glass, feedback positions and carried-bell fields. It is a development draft, excluded from progression and Continue; chapters 1–3 remain the playable sequence. It does not complete the bell chapter or fill the unfinished intervening halls.

Development after `242aeb1`, extended after `ee3857c` and `d11c997`, 2026-10-14. The title screen has **Enter the monastery**, leading to `/room.html?chapter=1`. Ordinary exits link chapters 1, 2 and now [3: Fallen stones](DECOYS.md), with the selected graphics backend. These are playable opening drafts, not completed M5 acceptance or the finished nine-chapter campaign. The dated two-chapter evidence below remains tied to its original build. [BOT_TESTING.md](BOT_TESTING.md) records the later Chapter 2 route revision, danger measurements and fairness challenges; DECOYS.md records the preceding three-chapter/contact evidence.

## Content and physical rules

Chapter 1, **Arrival**, is a 96 × 64-cell vestibule with a broken partition, a clap-revealed route and no monster or carried item. Chapter 2, **Behind the bars**, is a 128 × 96-cell hall with an initially safe alcove, a nearby listening creature, an optional carried stone and a quiet route into shared space. Original short inscriptions and introductory copy live in the audited string catalog. The canvas scales to the level's aspect ratio; display size does not change acoustic resolution.

Both levels contain explicit per-cell material, walkability and floor maps in `src/content/chapters/`. The game and CPU runner use the same strict loader and existing versioned level schema. It validates physical cell size, dimensions, inaccessible air halo, floor IDs and actor/checkpoint clearance. Content hashes cover the maps, monster definition, item availability and all other authored state. Float32 state, all three attribution components, fourteen substeps and 840 Hz remain unchanged.

The second hall's bars are solid rods separated by two-cell air gaps: sound travels through the field, while the 0.36 m player body cannot fit through the 0.15625 m openings. A ten-cell passage out of the alcove admits the player but excludes the 0.84 m monster. A clearance-aware reachability test proves that the monster cannot enter the starting alcove and both actors can reach the later exit area. A separate real CPU clap test makes the creature listen through the bars. There is no scripted alert or player-position hint.

Physical moss linings absorb reverberation; the lower quiet route uses the existing moss material and floor gain. These are authored materials, with no detector threshold or source component change. The later Chapter 2 revision turns this route through a narrower shared hall to an upper exit, leaving room to sneak along its right side. A physical wall guides the turn for touch controls. The original quick lower bypass failed all 100 reckless trials; measured results and the replacement route's checks are in BOT_TESTING.md. Reachability and a passing ordinary solution alone do not establish sufficient danger or full fairness coverage.

The entry is the current restart checkpoint, using the existing complete field/player/monster restore. Continuing creates a new document and requires the normal Enter room gesture for audio. Persistent progression, later checkpoints and the eventual Listening Room unlock are not implemented. The third exit explicitly says that the next stairs are unfinished; it does not pretend to complete the game or link to a missing chapter.

## Historical two-chapter ordinary-input evidence

Each chapter has an authored command log bound to its full content hash. `npm run test:gameplay` runs both chapters and both prototypes in two fresh CPU processes each. It requires completion without hunt or capture, complete command consumption, the correct physical step/sensor count and identical full-state hashes. Monster, hearing, source cursors, RNG, navigation and receipts remain included where present. Coverage is exactly `[1, 2]`; M5 requires chapter 3 too, and release requires all nine.

| Level | Solution ticks | Total sensor values | Final state SHA-256 |
| --- | ---: | ---: | --- |
| Arrival | 159 | 6,678 | `190402e3e8d14ee2eb350aad3a9f6a207871970f3d03ba522c5ee756c89bd937` |
| Behind the bars | 889 | 62,230 | `a6cf222667ac0edb28ea5866b14f3c4649ac37961c4b03824496d2dcb7ba4505` |

Both prototype hashes remain unchanged. Report: `artifacts/gameplay/opening-chapters-20261014.json`, SHA-256 `d88c05963eeb2514d5970a4d20d438df9da3fab47afff236c245ee0edb4c0833`. Source fingerprint: `466438594623393f70d7ff29e6fcda1356ac54a154f51dd4cf689684c4dcc9a3`. Later display-sizing changes do not affect these CPU simulations. Quick known routes do not measure first-time comprehension, the 20–40-second opening discovery target or the required 60–90-minute full game.

Lint, typecheck and 139 unit tests pass. Browser tests use ordinary keyboard/button input and trusted Chrome touch injection, with no direct world-state mutation. The first run exposed a display issue: the taller hall put the lower movement buttons below the viewport. Display sizing now reserves room for controls; the test checks actual touch coordinates. Failure report: `artifacts/gameplay/opening-browser-layout-failure-20261014.json`.

A later desktop attempt overshot the exit because the test's default position polling grew to one second. Its trace shows the released player at (8.7374, 5.4966), outside the unchanged 0.45 m exit radius; there was no capture or game error. The input driver now samples position every 20 ms and explicitly checks exit proximity before using it. The failed report and trace are preserved as `artifacts/gameplay/opening-browser-input-overshoot-20261014.{json,zip}`. No game speed, collision or exit threshold was changed to accommodate the test.

The final full browser suite reports **19 passed, one skipped**, zero unexpected failures and no retries. Desktop and touch-only emulated Chrome both complete the two chapters via the title-screen/exit links and restart chapter 2. The phone-sized run also resumes after a landscape viewport change, elicits another listening response and checks that the whole stage and primary touch targets fit. The existing exact Windows SwiftShader WebGPU native-error case is the sole skip. This is unavailable canvas presentation, not a pass.

| Ignored evidence | SHA-256 |
| --- | --- |
| artifacts/gameplay/opening-browser-final-20261014.json | `827a355497ccd27defdd159f0b9d4df007889a558f170980f89d280eccd10e5a` |
| artifacts/gameplay/opening-browser-layout-failure-20261014.json | `c261bdd5ce1de984dc83705ab81ef90df0b12a90ba5bc90fc96da0ca6efcb558` |
| artifacts/gameplay/opening-browser-input-overshoot-20261014.json | `5f7a5159cd56d201327fbe2ab4eef3a1c235af8a5327390b5019a9be794b61f8` |
| artifacts/gameplay/opening-browser-input-overshoot-20261014.zip | `024c694b088dcffb3efd55ffa7977d97dcfb5b1017daf9646e6b284b265f8978` |

Desktop, portrait and landscape captures under `docs/shots/chapter-2-bars-*.png` were inspected. The bars, open passage and responding creature are visible after a clap, and controls remain separate from the play area. Landscape originally clipped the bottom of the stage; height-aware sizing and an explicit stage-bounds assertion correct that. The creature remains a simple oval with horns, the exit is a small arrow, and materials lack the intended monastery detail. These captures establish layout/reveal behavior, not final art or first-time readability.

Real-phone testing awaits the user's deferred Sauce reconnection. Audio uses explicit fake output on this host; actual worklet processing runs, but audible quality is unverified. Windows SwiftShader WebGPU canvas presentation retains the separately documented native failure. No new hardware performance, perception/bot qualification, clean M5 ledger or human playtest result is claimed.

Later October 14, [versioned save/continue](SAVES.md) adds automatic entrance saves and completion progress. Continue reopens the furthest reached authored hall with a fresh coherent world, while replay/restart preserves prior progress. Storage failures leave ordinary play and next-hall links available. This does not add intermediate checkpoints or complete the platform acceptance.

Current next work: perception and frozen/reckless qualification across the three opening chapters; intermediate checkpoints and real-phone persistence; chapters 4–9; final art/audio and real-phone end-to-end coverage. The campaign and release remain incomplete.

## Chapter 4 candidate — October 14, 2026

[Deep and sharp](DEEP_SHARP.md) records matched ordinary-source experiments, the explicit unshipped map and its topology checks. The final seven-pitch sweep detects none of the hums at any of five listeners, but detects claps at all five. The map therefore remains outside the campaign. Chapter 4 has no accepted ordinary-input solution or browser coverage yet; the successful bare-bend hum comparison does not establish the required clap distinction. Chapters 1–3 and their earlier evidence remain unchanged.

Subsequent enclosure/aperture and moss-lining comparisons also fail. Six new diagnostic layouts and a seven-pitch sweep complete 66 full worlds; saved-ear auditing reproduces 59,400 observations. No layout preserves the intended deep response while suppressing the actual clap across all five receivers. These tests add physical evidence, not a new playable chapter or evidence of visual comprehension.
