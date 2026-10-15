# Runtime checkpoints, respawn and default aim

Development after `33f5702`, October 15, 2026 (branch `codex/gameplay-runtime`). This covers in-room respawn robustness, mid-level checkpoints, respawn cost and keyboard/touch default aim. Physics, hearing, capture permission, bot protocols and replay schemas are unchanged. Persistent saves still store reached entrances only ([SAVES.md](SAVES.md)).

## Capture respawn survives interruptions

A capture used to arm a 650 ms timer that any `suspend()` cleared. Blur, a hidden page, an orientation change, page hide or opening the key panel during that beat left the room paused with Pause disabled and the caught text; only Restart recovered.

The respawn is now pending state (`respawnPending`, with its origin, due time and kind of hold) rather than only a timer. `suspend()` still clears the timer, but keeps the plan, shows `Caught. Resume to start again.` and enables **Resume**. There are two kinds of hold:

- **Lifecycle hold** (blur, hidden page, page hide, orientation change, or a capture whose tick completed while the window had no focus). It completes automatically, with the rest of the beat, on `focus`, `visibilitychange` to visible, `pageshow` or an orientation change, but only when the page is visible **and** `document.hasFocus()`. Ordinary play never runs in an unfocused window (blur pauses it), so neither does a respawn.
- **Resume hold.** Opening the key panel during the beat makes the hold wait for Resume, exactly like an ordinary pause: no return signal completes it, so the room never starts behind an open key panel. A failed automatic open (below) also leaves a Resume hold.

Resume (or the pause key) completes either kind immediately, inside that gesture. Nothing completes a hold while the page is hidden. A newer Start/Restart replaces the plan. The timer callback only runs if the same plan is still pending and no open is in progress; `openRoom()` keeps its lifecycle-epoch check, so a stale completion cannot touch a newer room. Ordinary pauses are still never resumed automatically.

The timer's open runs outside a user gesture, so a browser may refuse to resume audio there (for example after a mobile interruption). `FieldAudio` then rejects after its own 5 s readiness timeout. An automatic respawn whose open fails this way, or any other way, does not stop the room. It cleans up, records the error in `snapshot().respawnFailure` and returns to the held caught state as a Resume hold, with Resume and Restart enabled. Resume is a gesture and retries the same respawn. Returning to the page does not retry it.

## Failures keep checkpoint progress

A graphics device or context loss, an audio failure or a failed open still stops the run (`failure` is set). Checkpoint progress is CPU-side data and is no longer discarded with it:

- With an active checkpoint, the status reads `The room stopped. Resume to return to the last checkpoint, or Restart the chapter.` and Resume stays enabled. Resume reopens the latest active checkpoint on a fresh solver, device, canvas and audio graph. This is not a capture, and `catches` is unchanged. If the loss happened while a respawn was held, that catch was already counted, and the checkpoint is the same origin the respawn would have used.
- Restart remains the full chapter restart from the entry and clears checkpoint progress.
- Without an active checkpoint nothing changes: `The room stopped. Restart to try again.`, with Pause disabled and Restart enabled.

`tests/browser/respawn.spec.ts` (listener room, ordinary noisy captures) has two cases:

1. **Interruptions.** Each caught beat is interrupted synchronously from a status observer:
   - synthetic blur, then focus;
   - an overridden hidden `visibilityState`, then visible;
   - the key panel. After it, blur, focus, visible, `pageshow` and orientation-change events are all dispatched, and the respawn must still be held one second later with the panel open. Closing the panel and pressing Resume completes it.
   - an overridden `document.hasFocus() === false` during the capture. The respawn is held through visible and `pageshow` events and completes on focus.

   Each case checks the held state, the hold kind, enabled Resume, unchanged run count after one second and recovery to `Room running. Headphones recommended.` without Restart.
2. **Audio refusal.** `AudioContext.resume` is patched to stay pending outside a trusted click. That models an autoplay refusal; it is not a WebKit test. The automatic open fails after 5 s and the respawn is then held for Resume, not stopped. A later focus does not retry it, and the Resume click completes it.

Against the previous runtime (`27bc4f0`), the key-panel case ran the room behind the panel (`Room running…` while it should be held), and the audio-refusal case stopped the room (`The room stopped. Restart to try again.`). These are synthetic events in desktop SwiftShader Chrome, not a phone lifecycle test.

## Mid-level checkpoints

`src/game/checkpoints.ts` is pure and world-side. Authored `level.checkpoints` other than `entry` become sites at their cell centres, in authored order. A site is activated when:

- the player's centre is within 0.6 m of the site and the player has not completed;
- no tick is in flight, no player source is still emitting and no stone is in flight. Player sources are the pulse envelopes (clap, footstep, impact) and the continuous hum. A hum blocks while held and while its gain is still ramping down after release (`hum || humGain > 0`, reported as `hum`), which is the same condition under which the player injects it;
- the creature, if any, is in `sleep` or `return` (read from the world body, never written back).

Inside the zone but not calm, the site stays pending and activates on the first calm tick inside the zone. The latest overlapping site wins, and once a later site is active, earlier ones are ignored.

On activation `room.ts` captures a complete `RoomCheckpoint` with the entry's version and content: `solver.snapshot()` readback of all fields/materials at the committed step, plus copies of the player, creature, glass, doors, hand bell and rattle energy (`captureRoomCheckpoint`). This runs inside the frame that just committed the tick, so no further tick can start and an open waits for that frame. The capture is read-only. It is validated immediately with `restoreRoomCheckpoint`. A failed capture or validation keeps the previous checkpoint, records `{id, step, error}` in `roomPrototype.snapshot().checkpointFailures`, and is not retried in that run.

A capture respawns from the latest active checkpoint, or from the entry when there is none. Restart (and Start) remains a full chapter restart from the entry and clears checkpoint progress. `roomPrototype.snapshot()` adds the following fields:

- `checkpoint: {id, step, x, y, mode} | null`, where `mode` is the creature's mode at the activation tick, read from the captured value;
- `checkpointPending`, `checkpointFailures` and `runOrigin`;
- `respawnPending`, `respawnHold` (`'return' | 'resume' | null`) and `respawnFailure`.

**These are diagnostics, not presentation data.** `checkpointPending` is non-null while the player stands in a zone whose activation is blocked. On the authored routes, that block is almost always the creature: draft 7 is pending through `investigate`/`search` from tick 478 until the player leaves at about tick 865, and draft 4 from tick 871 (until tick 1218 when the player waits there). A visible pending indicator would therefore tell the player, tick by tick, whether the creature is alert or calm, even when it is silent or out of earshot. That is privileged state the player cannot hear. `checkpoint.mode` has the same problem. Neither may drive player-facing UI. The activation moment also coincides with the creature turning calm (tick 876 in draft 7, 1218 in draft 4). The creature does emit an audible return tell then, but a cue shown at activation still adds certainty that sound alone does not give. The safe cue data is `runOrigin` after a respawn (`entry` or a checkpoint id), when the player has already been caught; see the integration notes below.

### Replay export after a checkpoint

`core/replay.ts` has no base-state field, so a log recorded after a checkpoint respawn would replay from the entry and silently describe another run. `roomPrototype.replay()` therefore throws `This run resumed at checkpoint "<id>". Replays start at the level entry only; Restart to record a complete run.` whenever the current run began at a non-entry checkpoint. Runs that began at the entry, including one that has activated a checkpoint but not yet respawned, export as before.

### Authored placements

| Draft | Id | Cell | Placement |
| --- | --- | --- | --- |
| 7 | `gallery-approach` | (99, 71) | Corridor before the glass gallery, after the latched door and outside the creature's chamber. Its zone covers the bell/hum position. |
| 4 | `passage-end` | (100, 40) | Junction just past the narrow filter passage, below the listener room. The creature's body cannot enter this corridor. |

Both positions pass the loader's body-clearance check. The layout generators (`chapter7-draft-layout.ts`, `chapter4-filter-layout.ts`) add them; the chapter-7 generator reproduces the committed content and solution byte for byte. Only the solution `levelHash` changed (draft 7 `e35d213a…a47c`, draft 4 `be8fcbf4…7d60`); commands are unchanged. `listening-room.ts --draft=7` and `--draft=4` still complete with zero hunt entries and zero catches. Their final-world hashes do change, because the hash covers the authored content: draft 7 is now `3ac4825d…c4ea` and draft 4 `dfd0f8d5…5ffc`. Earlier recorded hashes and browser exports for these drafts belong to the pre-checkpoint content, and to older creature code; [CHAPTER4.md](CHAPTER4.md) and [CHAPTER7.md](CHAPTER7.md) mark them and say where they reproduce. Chapters 1–3 and draft 5 are unchanged and have no mid-level checkpoint.

`tools/gameplay/checkpoint-route.ts` replays an authored route with the runtime rule (CPU, diagnostic):

- Draft 7, authored route: the zone is entered at tick 478 and stays pending (`investigate`, then `search`; also `hum` while the route hums at the bell from tick 511 to its release at 720) until the player leaves at about tick 865; the creature turns homeward at tick 876. It is not activated. Holding still from tick 850 (`--hold=850`, which releases every held control) activates it at tick 876 (14.6 s), in `return`. These results were rerun with the hum block and are unchanged.
- Draft 4, authored route: pending from tick 871 (`investigate`/`search`), not activated. Waiting at the first pending point (`--wait`) activates it at tick 1218 (20.3 s), after 5.8 s of stillness, in `return`.

So the authored solutions pass through both zones, but activation needs the creature to have calmed down. On the slower browser route the draft-7 checkpoint has activated either as the player arrived, with the creature asleep, or after a pending period (`search`) once the creature turned homeward (`return`), as in the passing run during the review fixes.

### Evidence

- `tests/unit/checkpoints.test.ts` covers the pure rule and a CPU continuity case.
  - **Rule:** reach boundary, each blocker including a held or ramping hum, calm modes, authored order, failure skip and reset, checkpoint versions, draft sites and clearance.
  - **Real hum:** a `PlayerSimulation` humming in a zone with a sleeping creature stays pending (`hum`) while it hums and after release until its gain is exactly zero, then activates.
  - **CPU continuity:** the draft-7 authored route to tick 849 is followed by stillness until activation, using the runtime's capture helper. At activation the creature is calm and the hum is off with zero gain. The checkpoint is validated. A second world is restored **directly from the retained value**, as the runtime does on every respawn. The original and restored worlds then run the authored exit walk to completion, and every sensor block, the final complete world and its canonical hash match. The retained value is then compared with an independent deep copy (`structuredClone` plus a canonical hash) taken at activation, not with itself. A third world is restored from the same retained value and replays the restored world's first twelve sensor blocks exactly. After that, the retained value still equals the copy.
- `tests/browser/checkpoint.spec.ts` (desktop keyboard, SwiftShader WebGL2):
  - **Activation.** The ordinary draft-7 route only passes through the zone, so the player then waits there until `gallery-approach` activates. The creature's mode at the activation tick (`checkpoint.mode`, from the captured value) must be `sleep` or `return`.
  - **First capture.** Running back and clapping at the creature causes an ordinary capture. The room respawns at the checkpoint within 2 s with the exact checkpoint position, the opened door and the bell state, and `replay()` rejects for that run.
  - **Second capture.** The respawn from the same retained checkpoint restores the same world: position, carrying, impacts, door, glass, bell, origin and checkpoint.
  - **Third capture.** The caught beat is interrupted by blur, and the WebGL context is lost while the respawn is held. The status offers Resume to the checkpoint, and focus alone does not reopen the room. Resume restores the same world again, with no extra catch.
  - **Restart** returns to the entry, clears the checkpoint and closes the door.

The specification's limits (checkpoints at most 90 s of play apart, respawn at most 2 s) are not established in general. Both drafts take under 30 simulated seconds. Respawn timing was measured only in software Chrome on a loaded six-core host, not on phones.

### Known route failures seen while verifying (not from this change)

`chapter7-draft.spec.ts` is not reliable on this host at `33f5702` or after this work. Every failure below also reproduced on a pure build of the base commit:

- Touch: the scripted route stalls holding right at about (15.7, 72.0) cells. The creature, in `return` at about (17.5, 64.5), stays in body contact (0.60 m) for more than 20 s.
- Desktop, in some runs: the gallery pane broke at steps 7637–8284, before the bell and hum, so the route's intact-glass assertion failed. No checkpoint was active and the creature was far from the pane.
- Desktop, separately: a slow-poll overshoot below the opened latch stalled the walk. The spec now corrects this; assertions are unchanged.

The final desktop run passed and the touch run failed with the creature contact above. During the review fixes, the first run of the extended `checkpoint.spec.ts` stalled in the same way on the desktop keyboard route, before any checkpoint or capture. The player was holding right at (16.4, 72.1) cells; the creature was in `return` at (17.5, 64.5), in body contact at 0.60 m, from tick 1240 to at least 2377. The trace is kept under `artifacts/fixer-traces/checkpoint-run1-route-stall/`, and the immediate rerun passed. These need gameplay or route follow-up (creature return pathing or body contact, outside this workstream) and are not counted as passes.

## Respawn cost, pitch and aim

The level content hash is computed once per document (`levelHash()`) instead of on every `openRoom()` and `replay()`. A respawn or restart keeps the hum pitch control instead of resetting it to 0.35, and keeps a chosen aim instead of resetting it to the spawn (a cursor aim at the cursor, a drag or earlier cursor aim at its offset from the player; a heading aim does not outlive its run, see below). Hum commands already carry pitch, so replays are unaffected.

Measured `restartMs` (open to installed world) in desktop SwiftShader Chrome, WebGL2, fake audio output. The six-core host was 80–90% busy with unrelated processes, so these numbers are noisy and are not phone evidence:

- Encounter capture respawn (`encounter.spec.ts`, noisy contact), before the change on a quieter host: 86.6, 90.0, 86.6 and 80.9 ms.
- Same case, old and new builds interleaved on the loaded host. Old: 372, 151, 83, 81 and 120 ms (median 120). New: 99, 426 and 173 ms (median 173); two new rounds produced no result (one failed, one recorded nothing). Three direct reruns of the new build then passed. Observed capture-to-running time was 1037–1447 ms old and 1100–1526 ms new, all under the test's 2 s limit.
- Draft-7 Restart button, four restarts per round, interleaved. Old median 224 ms over 20 (145–1594). New median 305 ms over 16 (146–841).

There is no measurable improvement. The audio-worklet restart, graphics rebuild and host contention dominate and swamp the hash saving. Hashing the draft-7 content costs about 21 ms median (7–89) in Node on this host, draft 4 about 19 ms and the encounter room about 0.4 ms. That is the work removed from each later open and `replay()`. In the draft-7 browser case the capture-to-running time at the mid-level checkpoint was 765 ms, with `restartMs` 136. In the passing run of the extended spec, it was 759 ms. The three checkpoint opens (first capture, second capture, and Resume after the context loss) had `restartMs` of 97.5, 109.2 and 94.3 ms.

## Directional default aim

Adapter-only; commands still carry an absolute world aim.

- The mouse cursor moving over the room marks a fresh cursor aim. A release clears it. A fresh cursor aim survives Restart and respawn at the cursor's absolute position, because the cursor has not moved. It is not shifted by the player's old offset.
- A keyboard throw with a fresh cursor aim uses the cursor, as before. Otherwise it aims 2.5 m along the last nonzero movement direction issued by the movement controls **in the current run**. Before any movement in the run it keeps the room's existing default. While held, the aim line follows the player.
- Each open (Start, Restart, a capture respawn, a checkpoint reopen) clears the heading. An aim that came from the previous run's heading does not carry over either: it returns to the room default (+2 m in x). Other chosen aims, such as a drag or an earlier cursor point, keep their offset from the player, as before.
- Diagonals: two keys or buttons are almost never released in the same event, so the first release briefly leaves one axis held. A single remaining axis of a diagonal heading replaces it only after being held for 120 ms (`HEADING_SETTLE_MS` in `src/game/throw-heading.ts`). Any other change of direction applies at once. Walking up-right and letting go of both keys therefore throws up-right. Walking up-right, releasing up and walking on to the right throws right. This is adapter-only wall-clock state; it never enters a command except as the absolute aim a throw already carries, so replays are unaffected.
- Throw button: a drag of more than 6 px aims exactly as before. A press without a drag aims 2.5 m along the run's movement heading, recomputed at release, or 2 m to +x before any movement in the run (the old default).
- The hand bell uses the same throw command and so the same defaults.

`tests/unit/throw-heading.test.ts` covers the heading rule: staggered releases with gaps of up to 119 ms, settling of a held remaining axis, immediate direction changes and reset. `tests/browser/throw-aim.spec.ts` covers four keyboard cases and three touch cases:

- **Keyboard:**
  - a keyboard-only throw after moving down lands down;
  - after Restart, an unmoved throw lands at the old default;
  - a down-right walk released one key at a time throws along the diagonal;
  - a fresh cursor aim beats the heading, and survives a keyboard-activated Restart after walking (the throw lands at the cursor).
- **Touch:**
  - a tap after moving up lands up;
  - after Restart, an unmoved tap lands at the old default;
  - a drag still lands at `player + drag / 35 px`.

Against the previous runtime (`27bc4f0`):

- the unmoved throw after Restart landed 2.69 m from the default, keyboard and touch alike;
- the staggered diagonal threw due east (`dy = 0`);
- the kept cursor aim landed 0.49 m away.

## Strings

Gameplay status and inventory copy from `room.ts` moved into `src/ui/strings.ts` with identical text: running, paused, stopped, preparing, Pause/Resume, caught, exit and stone/hidden inventory. The new `caughtHeld` and `roomStoppedCheckpoint` strings are audited too. `roomStoppedCheckpoint` keeps the `The room stopped.` prefix that existing failure tests match.

## Integration notes for presentation

- **No new DOM.** Existing ids, data attributes and button semantics are unchanged.
- **Held respawn.** While a respawn is held, `#status` shows `strings.caughtHeld`, and `#pause` reads "Resume" and must stay reachable and enabled. The same applies after a failure with an active checkpoint (`strings.roomStoppedCheckpoint`). There, Resume reopens the checkpoint and Restart restarts the chapter, so both buttons need to stay visible in the stopped state.
- **No live checkpoint cue.** `checkpointPending` and `checkpoint.mode` are diagnostics and must not drive any player-facing indicator (see above). A live cue on activation would reveal that the creature just became calm. To tell the player where they returned, a cue after a respawn may use `runOrigin`, which says nothing new because the player was just caught. That needs a new element and string; none is added here.
- **Restart copy.** Restart is a full chapter restart. Resume is the way back to the checkpoint after a failure.
- **Focus listeners.** `room.ts` listens to window `focus` and `pageshow` and checks `document.hasFocus()` to complete a lifecycle hold. An overlay that moves focus out of the document blocks completion until focus returns. A key-panel hold ignores these events.
