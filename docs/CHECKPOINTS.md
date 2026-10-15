# Runtime checkpoints, respawn and default aim

Development after `33f5702`, October 15, 2026 (branch `codex/gameplay-runtime`). This covers in-room respawn robustness, mid-level checkpoints, respawn cost and keyboard/touch default aim. Physics, hearing, capture permission, bot protocols and replay schemas are unchanged. Persistent saves still store reached entrances only ([SAVES.md](SAVES.md)).

## Capture respawn survives interruptions

A capture used to arm a 650 ms timer that any `suspend()` cleared. Blur, a hidden page, an orientation change, page hide or opening the key panel during that beat left the room paused with Pause disabled and the caught text; only Restart recovered.

The respawn is now pending state (`respawnPending`, with its origin and due time) rather than only a timer. `suspend()` still clears the timer, but keeps the plan, shows `Caught. Resume to start again.` and enables **Resume**. The plan completes:

- automatically, with the rest of the beat, on `focus`, `visibilitychange` to visible, `pageshow`, or after an orientation change while the page stays visible;
- immediately when the player presses Resume (or the pause key), inside that gesture;
- never while the page is hidden. A newer Start/Restart replaces it; a failure clears it and leaves Restart.

Opening the key panel during the beat holds the respawn until Resume, as it pauses ordinary play. The timer callback only runs if the same plan is still pending and no open is in progress; `openRoom()` keeps its lifecycle-epoch check, so a stale completion cannot touch a newer room. Ordinary pauses are still never resumed automatically.

`tests/browser/respawn.spec.ts` produces three ordinary noisy captures in the listener room and interrupts each caught beat synchronously from a status observer: synthetic blur then focus, an overridden hidden `visibilityState` then visible, and the key panel then Resume. Each time the held state, enabled Resume, unchanged run count after one second and recovery to `Room running. Headphones recommended.` without Restart are checked. The same test fails on the previous runtime (status stays `Paused. Held controls released.`). These are synthetic events in desktop SwiftShader Chrome, not a phone lifecycle test.

## Mid-level checkpoints

`src/game/checkpoints.ts` is pure and world-side. Authored `level.checkpoints` other than `entry` become sites at their cell centres, in authored order. A site is activated when:

- the player's centre is within 0.6 m of the site and the player has not completed;
- no tick is in flight, no player source envelope (clap, footstep, impact) is still emitting and no stone is in flight;
- the creature, if any, is in `sleep` or `return` (read from the world body, never written back).

Inside the zone but not calm, the site stays pending and activates on the first calm tick inside the zone. The latest overlapping site wins, and once a later site is active, earlier ones are ignored.

On activation `room.ts` captures a complete `RoomCheckpoint` with the entry's version and content: `solver.snapshot()` readback of all fields/materials at the committed step, plus copies of the player, creature, glass, doors, hand bell and rattle energy (`captureRoomCheckpoint`). This runs inside the frame that just committed the tick, so no further tick can start and an open waits for that frame. The capture is read-only. It is validated immediately with `restoreRoomCheckpoint`. A failed capture or validation keeps the previous checkpoint, records `{id, step, error}` in `roomPrototype.snapshot().checkpointFailures`, and is not retried in that run.

A capture respawns from the latest active checkpoint, or from the entry when there is none. Restart (and Start) remains a full chapter restart from the entry and clears checkpoint progress. `roomPrototype.snapshot()` adds `checkpoint: {id, step, x, y} | null`, `checkpointPending`, `checkpointFailures`, `runOrigin` and `respawnPending`.

### Replay export after a checkpoint

`core/replay.ts` has no base-state field, so a log recorded after a checkpoint respawn would replay from the entry and silently describe another run. `roomPrototype.replay()` therefore throws `This run resumed at checkpoint "<id>". Replays start at the level entry only; Restart to record a complete run.` whenever the current run began at a non-entry checkpoint. Runs that began at the entry, including one that has activated a checkpoint but not yet respawned, export as before.

### Authored placements

| Draft | Id | Cell | Placement |
| --- | --- | --- | --- |
| 7 | `gallery-approach` | (99, 71) | Corridor before the glass gallery, after the latched door and outside the creature's chamber. Its zone covers the bell/hum position. |
| 4 | `passage-end` | (100, 40) | Junction just past the narrow filter passage, below the listener room. The creature's body cannot enter this corridor. |

Both positions pass the loader's body-clearance check. The layout generators (`chapter7-draft-layout.ts`, `chapter4-filter-layout.ts`) add them; the chapter-7 generator reproduces the committed content and solution byte for byte. Only the solution `levelHash` changed (draft 7 `e35d213a…a47c`, draft 4 `be8fcbf4…7d60`); commands are unchanged. `listening-room.ts --draft=7` and `--draft=4` still complete with zero hunt entries and zero catches. Chapters 1–3 and draft 5 are unchanged and have no mid-level checkpoint.

`tools/gameplay/checkpoint-route.ts` replays an authored route with the runtime rule (CPU, diagnostic):

- Draft 7, authored route: the zone is entered at tick 478 and stays pending (`investigate`, then `search`) until the player leaves at about tick 865; the creature turns homeward at tick 876. It is not activated. Holding still from tick 850 (`--hold=850`) activates it at tick 876 (14.6 s), in `return`.
- Draft 4, authored route: pending from tick 871 (`investigate`/`search`), not activated. Waiting at the first pending point (`--wait`) activates it at tick 1218 (20.3 s), after 5.8 s of stillness, in `return`.

So the authored solutions pass through both zones, but activation needs the creature to have calmed down. On the slower browser route the draft-7 checkpoint activated as the player arrived, with the creature asleep.

### Evidence

- `tests/unit/checkpoints.test.ts`: the pure rule (reach boundary, each blocker, calm modes, authored order, failure skip/reset, checkpoint versions, draft sites and clearance). It also runs a CPU continuity case. The draft-7 authored route to tick 849 is followed by stillness until activation, using the runtime's capture helper. The checkpoint is validated, restored with `restoreRoomCheckpoint`, and the original and restored worlds then run the authored exit walk to completion. Every sensor block, the final complete world and its canonical hash match. The retained checkpoint is unchanged.
- `tests/browser/checkpoint.spec.ts` (desktop keyboard, SwiftShader WebGL2): the ordinary draft-7 route activates `gallery-approach`. Running back and clapping at the creature causes an ordinary capture, and the room respawns at the checkpoint within 2 s with the exact checkpoint position, the opened door and the bell state. `replay()` rejects for that run; Restart returns to the entry, clears the checkpoint and closes the door.

The specification's limits (checkpoints at most 90 s of play apart, respawn at most 2 s) are not established in general. Both drafts take under 30 simulated seconds. Respawn timing was measured only in software Chrome on a loaded six-core host, not on phones.

### Known route failures seen while verifying (not from this change)

`chapter7-draft.spec.ts` is not reliable on this host at `33f5702` or after this work. Every failure below also reproduced on a pure build of the base commit:

- Touch: the scripted route stalls holding right at about (15.7, 72.0) cells. The creature, in `return` at about (17.5, 64.5), stays in body contact (0.60 m) for more than 20 s.
- Desktop, in some runs: the gallery pane broke at steps 7637–8284, before the bell and hum, so the route's intact-glass assertion failed. No checkpoint was active and the creature was far from the pane.
- Desktop, separately: a slow-poll overshoot below the opened latch stalled the walk. The spec now corrects this; assertions are unchanged.

The final desktop run passed and the touch run failed with the creature contact above. These need gameplay or route follow-up and are not counted as passes.

## Respawn cost, pitch and aim

The level content hash is computed once per document (`levelHash()`) instead of on every `openRoom()` and `replay()`. A respawn or restart keeps the hum pitch control and the aim's offset from the player instead of resetting the pitch to 0.35 and the aim to the spawn. Hum commands already carry pitch, so replays are unaffected.

Measured `restartMs` (open to installed world) in desktop SwiftShader Chrome, WebGL2, fake audio output. The six-core host was 80–90% busy with unrelated processes, so these numbers are noisy and are not phone evidence:

- Encounter capture respawn (`encounter.spec.ts`, noisy contact), before the change on a quieter host: 86.6, 90.0, 86.6 and 80.9 ms.
- Same case, old and new builds interleaved on the loaded host. Old: 372, 151, 83, 81 and 120 ms (median 120). New: 99, 426 and 173 ms (median 173); two new rounds produced no result (one failed, one recorded nothing). Three direct reruns of the new build then passed. Observed capture-to-running time was 1037–1447 ms old and 1100–1526 ms new, all under the test's 2 s limit.
- Draft-7 Restart button, four restarts per round, interleaved. Old median 224 ms over 20 (145–1594). New median 305 ms over 16 (146–841).

There is no measurable improvement. The audio-worklet restart, graphics rebuild and host contention dominate and swamp the hash saving. Hashing the draft-7 content costs about 21 ms median (7–89) in Node on this host, draft 4 about 19 ms and the encounter room about 0.4 ms. That is the work removed from each later open and `replay()`. In the draft-7 browser case the capture-to-running time at the mid-level checkpoint was 765 ms, with `restartMs` 136.

## Directional default aim

Adapter-only; commands still carry an absolute world aim.

- The mouse cursor moving over the room marks a fresh cursor aim. A release clears it.
- A keyboard throw with a fresh cursor aim uses the cursor, as before. Otherwise it aims 2.5 m along the last nonzero movement direction issued by the movement controls. Before any movement it keeps the room's existing default. While held, the aim line follows the player.
- Throw button: a drag of more than 6 px aims exactly as before. A press without a drag aims 2.5 m along the last movement direction, recomputed at release, or 2 m to +x before any movement (the old default).
- The hand bell uses the same throw command and so the same defaults.

`tests/browser/throw-aim.spec.ts` checks a keyboard-only throw after moving down and a touch tap after moving up; both land in the movement direction (both failed on the previous runtime). It also checks that a fresh cursor aim still lands at the pointer and that a touch drag still lands at `player + drag / 35 px`.

## Strings

Gameplay status and inventory copy from `room.ts` moved into `src/ui/strings.ts` with identical text: running, paused, stopped, preparing, Pause/Resume, caught, exit and stone/hidden inventory. The new `caughtHeld` string is audited too.
