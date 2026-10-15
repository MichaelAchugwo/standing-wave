# Authored opening halls

## October 15 — Arrival redesigned, exits revealed by sound

**Layout generator.** `tools/gameplay/opening-layout.ts` describes chapters 1–3 as painted rectangles (chapter 3 as halls carved from rock and lined with one moss cell wherever they meet it), with walkability derived from the stone shell. Its output is deep-equal to the committed JSON, has the same canonical `hashJson` and reproduces the committed one-row-per-line text byte for byte (`tests/unit/opening-layout.test.ts`). The first commit (`4838a3d`) reproduced the original three maps; later commits bind the test to the generator's current design. `node --import tsx tools/gameplay/opening-layout-cli.ts --chapter=N` checks a chapter; `--out=unused.json` writes one without overwriting.

**Arrival (chapter 1).** Still 96 × 64 cells, halo 8, no creature and no carried stone, now carved from rock (cell coordinates, inclusive):

| Space | Cells | Floor | Walls |
| --- | --- | --- | --- |
| First chamber, spawn (16, 44) | x 9–34, y 9–54 | metal (loud) | two-cell moss on north, south and east; west wall bare stone |
| Dead-end recess on the spawn row | x 35–50, y 40–48 | metal | one moss row top and bottom; bare back wall at x 51 |
| Doorway and passage | x 35–51, y 9–18 | stone | moss along the top |
| Far room | x 52–86, y 9–54 | moss (muffled) | two-cell moss lining |
| Partition hanging from the north wall | stone core x 67–70, y 9–44 inside a moss block x 65–72, y 9–46 | moss | — |
| Exit | (81, 13), far top-right corner | moss | — |

Holding right from the entrance walks into the recess and stops at its back wall. The real doorway is the chamber's top-right corner, the passage opens into the far room's left half, and the exit is reached down that half, under the partition and up the right half. The spawn row, doorway rows and exit row differ (44 / 9–18 / 13). Design measurements on the CPU field (ignored `artifacts/opening/`):

- The first clap lights the chamber, the recess and the passage within 0.25 s (mean displayed reveal 0.9, emulating the GPU reveal shader's 45× gain, neighbour maximum, 0.4 s persistence and exposure curve on the CPU field) and they fall to about 0.25 after 2 s.
- Walking on the first chamber's metal keeps about 0.68 mean displayed reveal within 1 m of the player; the same walk on the far room's moss gives about 0.36 (`artifacts/opening/footsteps-final.txt`).
- A first candidate with a completely bare stone first chamber kept the whole map lit for more than four seconds after one clap, and a bare recess clapped from inside stayed lit at 0.5–0.9 for over ten seconds. Both were rejected as permanent light rather than a reveal; only the west wall and the recess back wall stay bare, so claps echo along the spawn row.

The ordinary solution (`tools/gameplay/arrival-route.ts` records it; `tests/unit/arrival.test.ts` checks the shipped log is its output) claps, looks for 30 ticks, holds up, right, down, right, claps again in the exit's half, holds up and uses the exit: **513 ticks (8.55 s)**, levelHash `e920ee5677c0665fee78f69f964efd978dfb360999c5065e277c71973e0a7a16`, final full-state hash `22b99112c296e43d1e497d0da8bf9ca64f63c9699e7d50f8193f4535ee2f4b5a` in two fresh processes, completed with no hunt or capture. This is walking play by someone who knows the room; a player who already knows it and runs (3.4 m/s) could finish in roughly half the time or less, and nothing here measures first-time play.

The paired regression (`tools/gameplay/run.ts`, two fresh processes for each of the nine shipped levels) passes G1 and G4 with chapter 1's new hash; chapters 2 and 3, whose content and logs this work does not touch, complete with final hashes `94b520a4…80d9` and `cf06609c…c291` under the base commit's v3 creature. Report `artifacts/gameplay/opening-paired-solutions-20261015.json`, SHA-256 `8505df44f90687b2787991f8305b1e079183f299dae0bbccf0da33a1adc94b3c`, fixture hash `71827d4f…dc43f`.

**Exit revealed by sound.** In chapters 1–3 the exit glyph used to be drawn every frame, so clapping in Arrival only decorated the room. `src/game/exit-reveal.ts` now sets the glyph's alpha from the rattle sensor's running mean square at the exit cell (the third sensor sits on the exit unless a chapter authors `rattle`): it rises at once to `min(1, rms × 1500)` and fades by e every 40 ticks. Draft 7 (authored rattle point) and the prototype rooms keep the exit always visible; drafts 4/5 measure their exit like chapters. It is presentation only: no content hash, physics, hearing, replay or checkpoint state changes, and `room.ts` changes by one import and the glyph line in `draw()`. Measured peaks at Arrival's exit after one clap: from the spawn 0.01, from the far room's left half 0.06–0.13, from under the partition 0.79, from the exit's half 0.67–1.0; walking on moss in the exit's half 0.17–0.28. Two seconds after a clap in the exit's half only a trace (< 0.15) remains.

**Intros.** `chapter1Intro`, `chapter2Intro` and `chapter3Intro` are now atmosphere only (no directions or recipes); the found notes are unchanged. The built player-text audit reports 0 banned words over 95 strings.

**UI integration needs (for the presentation redesign).** Keep the exit glyph's alpha coming from `exitGlyphAlpha(chapter?.roomData, state.step, rattle.energy)` wherever the glyph moves; it must be read after the frame's `rattle.update(...)` and keyed by the player's step so extra redraws do not age it. Intro copy should stay atmosphere-only, with no instruction overlays. The alpha is not exposed on `window.roomPrototype`; browser tests rely on the unit tests for it.

**Browser coverage.** `tests/browser/arrival-route.ts` holds the same wall-ended legs with keyboard or trusted emulated touch and requires the exit within 0.45 m before Interact; it replaces the old "hold right past x = 6.05" in `campaign.spec.ts`, `progress.spec.ts` and `offline.spec.ts`. The campaign test's budget rose from 90 s to 150 s and the storage-failure tests got 60 s, since the hall is now about nine simulated seconds instead of three. Failed runs are kept: the first campaign run (90 s budget, host shared with other jobs) passed the phone variant in 87.6 s but the desktop variant stalled in chapter 3 at x = 5.52 m, blocked for 15 s by the creature at the corridor (`artifacts/gameplay/opening-campaign-desktop-ch3-blocked-20261015/`); a desktop rerun hit the 90 s budget at the start of chapter 3 (`opening-campaign-desktop-timeout-run2-20261015/`). With the new budget both variants passed (66 s / 75 s, `opening-campaign-run3-pass-20261015.json`). Chapter 3's content and route did not change; its real-time browser crossing appears load-sensitive under the v3 creature and remains a watch item.

The other specs that open chapter 1 (`progress`, `offline` desktop and touch, `audio-flow`, `settings`) then reported 13 passed and 1 failed (`opening-browser-chapter1-specs-20261015.json`, SHA-256 `4923fcf422202b96441f601bf52ac9fe3e94c4af5971e51e3857bb6b1f24be19`): under the same load, "bad saves keep the menu usable" timed out after 30 s waiting for the title screen's Enter button to become clickable, before any chapter loaded (`opening-progress-bad-saves-timeout-20261015/`); it passed alone on rerun in 5.5 s. That test does not touch Arrival's layout.

The separate [echo-hall draft](CHAPTER5.md) is available at `room.html?draft=5`, alongside drafts 4 and 7. Its ordinary two-clap crossing now has matched physical material controls and repeated CPU completion. All drafts remain isolated from Continue and the chapters 1–3 sequence. See [VERCEL.md](VERCEL.md) for hosting a pushed build on a personal phone; a successful deployment does not qualify chapter completion.

October 15 listening update: the [new head-turn policy](MONSTER_LISTENING.md) passes fresh paired CPU solutions and ordinary desktop/emulated-touch progression through all three opening halls. Chapter three's authored replay waits 48 extra ticks (0.8 seconds) for the same stone decoy to clear the passage. Layouts, ordinary inputs, physics and progression are unchanged. The 100-seed reckless corpus still catches every bot in chapters two/three; four frozen controls remain uncaught. These results do not replace real-phone or later-chapter acceptance.

The separate [chapter-seven first chamber](CHAPTER7.md) is available at `room.html?draft=7`. Its data uses the chapter loader's validated doors, glass, feedback positions and carried-bell fields. It is a development draft, excluded from progression and Continue; chapters 1–3 remain the playable sequence. It does not complete the bell chapter or fill the unfinished intervening halls.

Development after `242aeb1`, extended after `ee3857c` and `d11c997`, 2026-10-14. The title screen has **Enter the monastery**, leading to `/room.html?chapter=1`. Ordinary exits link chapters 1, 2 and now [3: Fallen stones](DECOYS.md), with the selected graphics backend. These are playable opening drafts, not completed M5 acceptance or the finished nine-chapter campaign. The dated two-chapter evidence below remains tied to its original build. [BOT_TESTING.md](BOT_TESTING.md) records the later Chapter 2 route revision, danger measurements and fairness challenges; DECOYS.md records the preceding three-chapter/contact evidence.

## Content and physical rules

Chapter 1, **Arrival**, is a 96 × 64-cell pair of rooms (see the October 15 section above): a ringing first chamber whose spawn row ends in a closed recess, a doorway off that row and a muffled far room hiding the exit, with no monster or carried item. Its original single-vestibule layout and 159-tick evidence below are historical. Chapter 2, **Behind the bars**, is a 128 × 96-cell hall with an initially safe alcove, a nearby listening creature, an optional carried stone and a quiet route into shared space. Original short inscriptions and introductory copy live in the audited string catalog. The canvas scales to the level's aspect ratio; display size does not change acoustic resolution.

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
