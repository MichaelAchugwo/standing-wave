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

## Testing on a real phone

Written October 16, 2026 for the owner's own phone test. It describes the public production deployment, https://standing-wave-eta.vercel.app, which serves the latest `main`. Since merge `1b0cd70` (October 16) that includes this branch's gameplay through `ff3006c`. The merge did not change the stick or camera code. Vercel preview builds of branches need a Vercel login. Every point below was checked against `main`'s code at `cdc8945` and the live site by two independent reviews. The merge changed chapter 1–3 gameplay (maps, exit reveal, loose stones), not touch, and the exit-arrow point below was updated for it. Points marked (unverified) are general platform knowledge.

**Open the game**
- Open `https://standing-wave-eta.vercel.app/room.html`. The title page (`/`) leads to chapter 1 through "Enter the monastery".
- The game keeps an offline copy. If you have opened it before, the first visit may show the old version. If the footer says "An update is saved; close all game tabs and reopen to use it", do that. `/build-info.json` should then show the newest commit on GitHub's `main` (`1b0cd70` or a later docs-only commit). If it still shows `cdc8945…`, the phone is running the old copy. `"dirty": true` was also seen on the earlier Vercel build; it does not mean the served files differ from the commit.
- Use headphones. On an iPhone, turn Silent mode off (unverified).
- Tap **Enter room** first. This starts the sound, and the status reads "Room running. Headphones recommended." Before that tap, the room and the game buttons do nothing. The pitch slider still moves.
- The room is dark until sound lights it. You will see your pale dot. In `/room.html` and the drafts the exit arrow is always shown; in chapters 1–3 it appears only while sound reaches the exit, so clap to find it.

**Moving**
- Put a thumb anywhere on the black play area. A ring about 2 cm across appears under it. Nothing on screen says this yet.
- Push distance sets the gait:
  - A tiny push does nothing.
  - A light push inside the dashed inner ring sneaks. The knob turns green, and steps are about a fifth as loud as walking.
  - Past the dashed ring you walk, and the knob is pale.
  - Drag about a third of the ring's radius beyond the outer ring to run. The knob stops at the rim, so keep dragging; the ring and knob turn orange.
- Each gait has one fixed speed. Once you walk or run, easing back slightly does not drop the gait.
- Steer around the spot where the thumb landed. The finger may leave the play area.
- Android buzzes briefly when the gait changes between sneak, walk and run. iPhones do not (unverified).
- Use other fingers for Clap, Hum, Throw, Pick up and the held Sneak and Run buttons. Sneak always wins. A held Run only matters with a walk-sized push, because a light push is itself a sneak.
- Chapters 1–3 and the plain room show the whole room. Drafts 4, 5 and 7 zoom in (about 1.2–1.8×) and follow you.
- **To stop, lift the thumb.** Pause, switching apps, opening "Keyboard controls", and rotating the phone (in browsers with the screen-orientation API) pause the room. After **Resume**, touch again.
- **If you are caught.** In chapters 2–3 and the drafts, a creature that hears you can catch you. The status shows "Caught. Starting again…", and you restart at the entrance or a checkpoint. The stick drops the touch that was down, so lift your thumb and touch again. If the status says "Caught. Resume to start again.", tap Resume.

**Other phone controls**
- **Arrows:** the older buttons. They are ignored while the stick is in use.
- **Sneak, Run, Hum:** hold.
- **Clap:** tap; it fires on touch-down. Tapping the play area does not clap on touch.
- **Pick up / hide / use:** tap to leave by the exit, put on the cloak, pick up a stone or hide in moss or water.
- **Deep / sharp:** a slider for Hum only. In short landscape screens it has no label. A deep and a sharp hum currently sound alike (known: GAMEPLAY_HANDOFF.md, priority 9).
- **Throw:**
  - Hold, drag on the button to aim, then release.
  - A quick tap throws 2.5 m along your last movement. Before you have moved in this run, it throws 2 m to the right. The longest throw is 3.5 m.
  - You carry one stone: after a throw, walk onto it and tap Pick up. Chapter 1 and draft 4 have no stone.
  - In hand-bell rooms (`?handbell=1`, draft 7) the button reads "Place bell", and the bell is set down at most 0.9 m away.
- **Pause/Resume and Restart:** top right.

**Where to test**
- `/room.html`: no creature. Learn the three gaits, and clap and throw while moving.
- `/room.html?chapter=2`: a listening creature. Compare sneaking, walking and running near it. Entering a chapter room saves it as the title page's Continue point.
- `/room.html?chapter=3`: throw the stone while moving.
- `/room.html?draft=5` ("5 · The echo hall — draft"): camera zoom and follow.

**What only a real phone can answer**
- Can you find and hold each gait? Is the ring a comfortable size, and are the thresholds too close or too far apart?
- Is it comfortable in portrait and in landscape, and do the play area and buttons fit without scrolling?
- Does the player ever keep moving after lifting the thumb, rotating, switching apps or Resume?
- Does a double tap or long press zoom the page, select text or show a magnifier?
- Does an edge swipe trigger "back" while you move?
- Does one tap on Clap or Pick up ever count twice?
- Does the sound start, and does it return after Resume? Does Android buzz? Does rotation pause on your phone?

**What to report:** phone model, OS and browser version; the URL and the `build-info.json` commit; portrait or landscape; headphones or speaker; what the thumb did, the knob colour and the exact status text; expected versus actual. A screen recording helps. On Android, turn on Developer options → Show taps first (enable Developer options by tapping Settings → About phone → Build number seven times).

**Production and this branch:** since merge `1b0cd70`, production runs this branch's gameplay. Chapters 1–3 hide the exit until sound reaches it, the creature slides around a player leaning on it, and the chapter 2–3 loophole fixes are live. A phone whose `/build-info.json` still shows `cdc8945…` is running the old copy.
