# Gameplay handoff — branch `codex/gameplay-dynamics`

Base: `831db9a` (main, October 15, 2026). Worktree: `D:\standing-wave-gameplay`. This branch deepens existing content only, as requested: creature dynamics, chapters 1–3, the chapter 4/5/7 drafts, phone movement, items, checkpoints and recovery. **No new chapter was added, and the campaign is not complete.** Development evidence below is local CPU and software-Chrome evidence. It does not establish release acceptance, real-phone behaviour, human comprehension or 60 fps.

## What a player can do now

- **Phone movement.** On phones, large halls are now shown zoomed in, following the player. Drag anywhere on the room to steer with an analog stick. A light push sneaks (quiet), a full push walks, and dragging past the ring runs. Clap, hum, throw and interact with other fingers while steering; clapping while moving previously did nothing on phones. Narrow doorways no longer snag on their corners. See [TOUCH_MOVEMENT.md](TOUCH_MOVEMENT.md).
- **A creature that listens and searches.** It goes to where it believes a sound came from, not to a wall 10 m along a jittery bearing. It stops to listen between strides, so freezing when it pauses matters. It searches nearby on foot, slowly calms down, and shows a distinct posture for each behaviour. The hunting cry is captioned as "Creature cry". See [CREATURE_DYNAMICS.md](CREATURE_DYNAMICS.md).
- **Chapter 1 (Arrival).** The exit is hidden in the dark until sound reaches it, and the first room's way out must be found by clapping. Intros set the scene without instructions. See [CAMPAIGN.md](CAMPAIGN.md).
- **Chapter 5 draft (echo chapel).** Start in a safe narthex. Make a sound at the east gap so it leaks into the nave and draws the guard out of its choir corridor, then slip up the quiet west aisle. Running in gets you caught. See [CHAPTER5.md](CHAPTER5.md).
- **Checkpoints and recovery.** Captures in drafts 4 and 7 can respawn at a mid-level checkpoint, taken only while the creature is calm. A capture beat interrupted by focus loss, rotation or the key panel no longer leaves the room stuck. Keyboard-only and tapped throws go along your last movement. See [CHECKPOINTS.md](CHECKPOINTS.md).
- **Hand bell.** It can no longer be placed where it would permanently wall the player off from the exit. The check uses the player's actual body, so a placement that leaves a passable diagonal gap is still allowed.
- **Fair capture.** A heard runner pinned against a hunting creature is now actually caught; before, they stood untouched micrometres away. A silent player still cannot be caught.
- **No pinning the creature.** A player leaning on the creature can no longer freeze it in place: it slides around them and goes on, for example home after a search. This fixed draft 7's touch route, which used to stall.

## Commits

See `git log 831db9a..codex/gameplay-dynamics`. Summary, oldest first:

| Commit | Change |
| --- | --- |
| `bd0d1d0` | Carried forward the preserved chapter-five bot patch |
| `33f5702` | Creature behaviour v3: episode beliefs, listening pauses, active search, alert decay (brain snapshot v3, v1/v2 migration) |
| `1d2ef2a` | Chapter-five chapel draft (generator, probe, exporter); v3 GPU-parity comparator |
| `329d7e9` | Touch stick, press-acting Clap/Interact, doorway assist, Sauce stick check |
| `dabf0c9` | Paired draft regression runner |
| `db01fe3` | "Creature cry" caption from received pitch |
| `9a64e4f` | Hand-bell soft-lock guard |
| `1fafe33` | Listening Room unlock and replayable-hall helpers |
| `d0bd0c7` | Creature postures per behaviour |
| `8ac9bad` | Draft 4 admitted to bot diagnostics |
| `7c35c32` | 1 mm capture contact tolerance |
| `330e5ab` | Merge of `codex/gameplay-runtime` (respawn, checkpoints, aim) |
| `226bf11` | This handoff (first version) |
| `e5fa5ca` | Phone camera: zoom and follow on narrow touch screens |
| `cd56446` | Bounded creature return; draft-4 `d1` probe (failed, retained) |
| `8992a57` | Merge of the runtime review fixes (hum-aware checkpoints, held respawns, scoped throw heading) |
| `fad795b` | Review fixes: a new sound during an arrival hold, the leg timer, distance-scaled return deadline, camera aim, bell-audit tolerance |
| `cb00782` | Hand-bell soft-lock guard judged by the body on a half-cell lattice |
| `588fec9` | An arrived creature re-routes once the newer sound has a bearing |
| `dd61ea7` | Probe arm validation, draft-replay source guard, chapter 4/5 and touch doc corrections |

Merges after these are listed under "Final verification".

## Integration needs for the UI/presentation owner

The DOM and event contracts were preserved. No `index.html`, `room.html`, `main.ts`, `style.css` or `room.css` file was edited. Please integrate:

1. **Movement pad.** Add an element with `data-move-stick` where the left thumb rests; `TouchStick` creates a fixed pad there, shown on coarse pointers. Consider hiding `.directions` on coarse pointers, but keep the arrows reachable (a setting) for switch/accessibility users. Keep `touch-action: none` on `#stage`. The colour tokens are `--sw-stick-ring`, `--sw-stick-quiet`, `--sw-stick-knob` and `--sw-stick-run`.
2. **Help text.** `room.html` still describes held arrows. Suggested copy: "Touch: drag on the room to move; a light push is quiet, drag past the ring to run."
3. **Title page.** Use `listeningRoomUnlocked(progress)` and `replayableChapters(progress)` from `src/game/progress.ts` for the Listening Room link and per-hall replay links. Drafts stay out of Continue.
4. **Creature drawing.** `src/game/creature-tells.ts` (`creaturePosture`, `drawCreature`) is the single place to restyle creature art. It must stay gated by `state.visibility` so an unlit creature is never shown.
5. **Exit glyph.** Keep calling the exit-reveal helper after `rattle.update` in each frame, as documented in CAMPAIGN.md.
6. **Status/inventory text.** These are now in `src/ui/strings.ts` (`caughtInventory`, `stoneCarried`, `respawnHeld`, …), so the vocabulary audit covers them.
7. **Phone camera.** `src/game/phone-camera.ts` scales the stage canvases on narrow touch screens; adopt or replace it in the layout redesign, keeping a readable player scale. See TOUCH_MOVEMENT.md.
8. **New snapshot fields.** `roomPrototype.snapshot()` adds `checkpoint`, `checkpointPending`, `checkpointFailures`, `runOrigin` and `respawnPending`. Do not build a player-facing cue on `checkpointPending`: it encodes the creature's hidden calm state.

## Test commands

From the worktree root (Node 24.19, npm 11.17). This host has 6 cores, and other agents use ports 4173/5173. Use a free `SW_BROWSER_PORT` and run heavy jobs one at a time.

```sh
npx tsc --noEmit -p . && npm run lint
node --import ./tools/windows-realpath.mjs node_modules/vitest/vitest.mjs run --maxWorkers=1 --testTimeout=120000
node --import tsx tools/gameplay/run.ts --out=artifacts/gameplay/<unused>.json
node --import tsx tools/gameplay/drafts-run.ts --out=artifacts/gameplay/<unused>.json
node --import tsx tools/perception/honesty-run.ts --out=artifacts/gameplay/<unused>.json
node --import tsx tools/gameplay/bots-run.ts --trials=100 --modes=reckless --out=<unused>        # chapters 2-3
node --import tsx tools/gameplay/bots-run.ts --draft=5 --trials=100 --modes=reckless --out=<unused>
node --import tsx tools/gameplay/bots-run.ts --draft=4 --trials=100 --modes=reckless --out=<unused>
node --import tsx tools/gameplay/bots-run.ts [--draft=4|5] --trials=2 --modes=frozen-entry,frozen-world --out=<unused>
npm run build && SW_BROWSER_PORT=4191 SW_AUDIO_OUTPUT=fake npx playwright test <specs>
node --import tsx tools/gameplay/chapel-probe.ts --plan=chapel --arms=claps,sneak,quiet,moss,reckless:0 --out=<unused>
node --import tsx tools/gameplay/trace-solution.ts --draft=5 --every=15
```

Bot runs refuse to continue if `src/` or `tools/gameplay/` changes mid-run. Run corpora from a separate clean worktree (this work used `D:\sw-runs`).

## Verification

Filled in at the end of the session; see "Final verification" below.

## Remaining priorities

1. **Draft 4 danger (not shown).** After the contact fix, 7 of 10 reckless trials are caught (`artifacts/gameplay/draft4-contact-prefix-10.json`). Escapes are photo finishes, because the exit sits 0.89 m from the creature. Six guarded-corridor layouts were probed (`d1`–`d6`, [CHAPTER4.md](CHAPTER4.md)); none is adopted.
   - **d5 nearly worked.** It used a quiet lower passage into the corridor: the ordinary route completed and the bot was caught 10/10. But running straight through that passage escapes, because in this room every passage sound is heard from the west, so a runner's noise draws the guard out.
   - **Next lever.** The creature's facing, analysed in CHAPTER4.md.
   - **New check.** The new `run` probe arm tests every route a player could run, not just the bot's.
2. **Draft 7.** In the authored solution the creature sleeps through the bell and glass phase, so the puzzle has no pressure. The touch browser route's stall is fixed by the contact slide (3/3 passes). The desktop route still fails about 1 run in 3, because the hunting creature's cry reaches 97 % of the gallery pane's break threshold (see CHAPTER7.md; owner decision). Glass breaking and doors latching are silent and should become physical world-class sounds.
3. **Real phones.** The Sauce Labs runner needs PowerShell 7 and the encrypted Sauce credential, and neither exists in this session's Windows profile; I did not attempt a workaround. With the credential's owner, run `npm run room:build` and then `pwsh -NoProfile -File tools/sauce/run-phone.ps1 --workload=room --device=Samsung_Galaxy_S23_FE_free --out=artifacts/room/android-stick.json` (and `iPhone_15_free`). The harness now includes a native stick drag.
4. **Items.** Stone impact loudness should follow the landing floor. Add re-striking a placed bell, wearing the cloak later instead of on pickup, and needle feedback that persists after humming.
5. **Audio.** The field-to-audio mapping erases pitch (240 Hz ring modulation). A pitch-preserving mode would let deep/sharp and the creature's calls be heard as different pitches.
6. **Performance.** The full-game 60 fps target remains unmet; optimisation was deferred as allowed.

## Decisions that need the owner

- **Honesty fixture window.** The A5 window grew from 650 to 900 ticks because the v3 cycle is slower to return to sleep; every assertion is unchanged.
- **Capture contact tolerance.** Raised to 1 mm (was 1e-9 m) to fix pinned-but-untouched captures; hearing is still required.
- **Caging with the hand bell.** Walling the creature in with the bell is still allowed, because the chapter-seven draft's solution relies on it. Decide whether that is intended play.
- **Chapter 5 lesson.** Measurement shows the lure works through the screen gaps in both stone and moss halls. Stone's echo masks repeated claps but is not what makes the crossing work. Decide whether the chapter should teach "openings carry your voice" or needs a measured reflector to make echoes decisive.
- **Stick tuning.** The thresholds (quiet at 62 % of the ring, run past 135 %) need a real-phone playtest.
