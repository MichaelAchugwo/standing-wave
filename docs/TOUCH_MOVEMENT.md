# Phone movement: the touch stick

October 15, 2026, branch `codex/gameplay-dynamics`. This replaces held arrow buttons as the primary phone movement control. Keyboard, mouse and the existing on-screen arrows keep working unchanged.

## Why the arrows were not good enough

The four arrow buttons (`[data-held="up|left|down|right"]`) gave only eight directions. A diagonal needed two fingers on two small buttons, and a finger could not slide from one direction to another, because each button captures its own pointer. Choosing between quiet, normal and loud movement needed yet another held button (Sneak or Run). Holding three buttons at once is impractical while also reaching Clap or Throw.

A second, real defect came to light while testing the stick: **Clap and Interact did nothing when pressed by a second finger while another finger was moving**. Browsers do not turn a secondary touch into a click, and these two buttons listened only for clicks. So a player could not clap or interact without first lifting the steering thumb. (The current chapter-5 route claps while standing still, so it did not depend on this fix.)

## What the player does now

- **Steer.** Put a thumb anywhere on the play area. A ring appears under it, and dragging steers in any direction. Directions are quantized to 5° steps, so a resting thumb does not jitter.
- **Choose how loud to be.**
  - A light push, inside the dashed inner ring, sneaks: slow and quiet.
  - A fuller push walks.
  - Dragging well past the outer ring runs; the knob turns warm.
  - The tiers have hysteresis, so a thumb resting on a boundary does not flicker, and Android devices give a short vibration when the gait changes.
  - The stick chooses a gait rather than a slower walk because footstep loudness depends on gait, not speed: a half-speed walk would be just as loud per step.
- **Keep other fingers free.** Clap, Hum, Throw and Interact work with other fingers while the thumb steers. Clap and Interact act on touch-down, which is also more immediate.
- **Combine with the buttons.** The Sneak and Run buttons, keys and arrows still work and combine with the stick. A held Sneak always wins, which matches the existing rule that sneak takes priority over run.
- **Safe release.** Lifting the thumb, a cancelled touch (system gesture, call or notification), lost capture, pausing, losing focus, rotating or hiding the page all stop movement immediately; nothing stays stuck.

The stick only produces ordinary normalized `move`, `sneak` and `run` commands. Simulation, replays and the creature are unchanged. Commands are sent only when the quantized reading changes, so long sessions do not flood the input log.

## Code

- `src/game/touch-stick.ts`:
  - `readStick(dx, dy, radius, previousGait)` is the pure mapping (dead zone 0.18, walk at 0.62/0.52, run at 1.35/1.18 radii, 72 directions).
  - `TouchStick` is the pointer adapter: it captures the steering pointer and ignores mouse input.
- `src/game/touch-stick.css`: the ring, quiet ring and knob. Colours are overridable through `--sw-stick-ring`, `--sw-stick-quiet`, `--sw-stick-knob` and `--sw-stick-run`.
- `src/game/room.ts`:
  - `controls()` merges the stick reading with keys and held buttons.
  - `release()` resets the stick.
  - `pressAction()` gives Clap and Interact touch-down handling without double counting a press-generated click.
- `src/ui/strings.ts`: `moveStickLabel`, which passes the vocabulary audit.

## UI integration (for the presentation owner)

- **Fixed pad.** A fixed pad is created inside any element marked `[data-move-stick]` and shown on coarse-pointer devices (`@media (pointer: coarse)`). Pressing anywhere on the pad steers relative to its centre. Recommended: put a `[data-move-stick]` host where the left thumb rests (where the arrows are today) so the scene stays uncovered. Then hide `.directions` on coarse pointers, but keep the arrows available (for example behind a setting) for players who prefer buttons or use switch access.
- **Floating stick.** The floating stick always works on `#stage`. `#stage` already has `touch-action: none`; keep it.
- **Help text.** The room's help text in `room.html` still describes the arrows. Suggested copy: "Touch: drag on the room to move; a light push is quiet, drag past the ring to run."

## Evidence and limits

- Unit tests: `tests/unit/touch-stick.test.ts` (5) cover the dead zone, gaits, hysteresis, quantization, valid ordinary commands and nonfinite input.
- Browser test: `tests/browser/touch-stick.spec.ts`. On a 390 × 844 emulated phone it uses trusted Chrome DevTools touch events, not synthetic DOM events. It checks:
  - walk, sneak and run;
  - a direction change;
  - a second-finger clap while steering;
  - lift, cancel and pause mid-drag;
  - no page scroll;
  - every stick event is trusted and of pointer type `touch`.
- A first version of this test failed because it lifted the wrong finger: in DevTools touch emulation, `touchEnd` lists the fingers being lifted. The pointer-event trace confirmed the stick itself was correct.
- This is Chrome emulation on Windows. **Real Android Chrome and iPhone Safari have not yet run the stick.** See GAMEPLAY_HANDOFF.md for the Sauce Labs attempt status. Thumb comfort, stick size and tier thresholds need a human playtest on real phones.

## Phone camera

A whole level squeezed into a 390-pixel stage left the player about 6 pixels wide in the chapter-five chapel. On coarse-pointer devices with a stage at most 760 CSS px wide, `src/game/phone-camera.ts` now does the following:

- **Zoom.** It scales the stage's three canvases (`#field`, `#surfaces`, `#actors`) to show about 9 m of the playable area. The zoom is capped at 2.6×, and rooms under about 10 m stay whole.
- **Follow.** The view follows the player smoothly.
- **Framing.** It keeps the view inside the walkable area plus 0.6 m, rather than showing the silent outer halo.
- **Scope.** It is a CSS transform only. Simulation, sensors, input commands and the stick overlay are untouched, and desktop keeps the whole level.
- **Diagnostics.** `roomPrototype.snapshot().camera` reports `{ active, transform, centre }`, and `#stage[data-camera]` marks an active camera for styling.

Evidence:
- `tests/unit/phone-camera.test.ts` (4) covers zoom, clamping to the playable area and smoothing.
- `tests/browser/phone-camera.spec.ts` checks the following. On a 390 × 844 emulated phone in the chapel, the field is drawn at more than 1.6× scale and the player stays on screen while the stick steers. On desktop there is no transform.
- The inspected capture is `docs/shots/phone-camera-chapel-20261015.png` (ignored).

The camera is presentation, so the UI owner may restyle or replace it. If so, keep the player on screen at a readable scale on phones.
