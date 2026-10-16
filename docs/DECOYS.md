# Fallen stones and physical actor contact

## October 16 — loophole reviews: what is closed, what is not

Two adversarial passes on `codex/gameplay-dynamics` looked for ways through chapter 3 without a throw. Each route they reported was replayed in a fresh process. The layout below is the result; the October 15 description further down is otherwise still accurate.

**Changes to `fallenStones()`.**

- **Rock between the hall and the corridor east of the bed's centre** (x 82–102, y 47–49), lined with moss. The hall now opens onto the corridor only above and west of the bed.
- **A narrowing before the exit.** East of x 97 the corridor shrinks to a 0.47 m passage (rows 52–57) that holds the exit. The player fits; the creature does not.
- **Thicket on the corridor's top row** at x 64–72.
- **The recorded solution sneaks the crossing.** It is 548 ticks long, with no hunt (levelHash `f3f695f2…f555`). On the rock-only map (`8de3229`) a walked crossing was heard and started a hunt. On the shipped map it completes unhunted (`walkCrossing`, 346 ticks).

| No-throw route | Found by | Now |
| --- | --- | --- |
| Sneak up into the hall, across it above the bed, down its east side (`hallSneak` / `hallWalk` / `hallRun` / `hallSneakAfterSleep`) | first review | **closed** by the rock |
| Clap, let it walk off east, follow it (`clapTailgate` / `mouthClapTailgate`) | loophole hunt | **still open**: 473 and 505 ticks, no hunt (`ch3-arms-audit-1.json`). Facing east, it hears the clap from behind as in front. Before the narrowing it walked to the corridor's end past the exit; with the narrowing it climbs into the hall's east part instead, and the corridor opens either way. (An earlier run of these arms waited only until x > 80, which was already true at the bed, so it never showed this.) |
| Walk the solution route without throwing (`noThrow`) | — | held at the bed (1,701 ticks pressed against it, not caught) |
| **Clap in the tunnel mouth, wait until it comes west under the hall's opening, go up into the hall and down behind it** (`mouthClapCircle`) | this pass | **still open**: completes in 610 ticks, no hunt (`ch3-arm-circle.json`) |

**Why these routes stay open, and what was tried.** For the clap-and-follow routes, see the table: the creature leaves its post for a mislocalized clap. For the circle: The hall's opening runs from x 64 to 81. When the creature stands in the corridor west of about x 76, a player can go up one side of it and come down the other. Closing that needs an opening narrower than about 17 cells; the creature needs at least 11 to climb in. Three variants were measured, and each was rejected (reports in `artifacts/opening4/`):

- **A 14-cell opening with the bed beneath it** (bed at x 71): every sound from behind, a clap included, sent the creature up into the hall and east inside it, because its nearest point to the far-east belief was now in the hall. The corridor opened without a stone.
- **The same, with the creature facing west:** claps were localized correctly and the circle was closed. But returning from the hall, the creature settled up to 0.25 m short of its bed, drifted up into the opening, and left a 0.37 m gap under it.
- **The bed under rock beside a 14-cell opening** (bed at x 70 or 72, facing west): this closed the circle, the spawn-clap tailgate and the bypass, but not a clap-and-follow from the tunnel mouth. But a player sneaking into the corridor and pressing against the creature woke it, and its search probes then led it up into the hall (`noThrow` completed in 677 ticks, a clap-and-follow in 774). Lures also had to be aimed through the opening, and a step heard just before the throw spoiled them from the tunnel's lower row. The claims in this bullet and the previous one come from scratch runs, not retained reports, except `ch3-arms-redesign-{1,2,3}.json`.

The common cause is that whenever the creature wanders into the hall on its own (to search after any sound), the corridor opens. Making the stone strictly necessary therefore needs a design decision about how the creature searches, or a different chapter concept, not more geometry. **Owner decision.**

## October 15 (fix) — a hall above the bed; the decoy is the lesson, sneaking is not

Two review findings against part 2 held up on the CPU:

- **The lure depended on clipping the opening's lip.** The shipped aim (68, 38) never reached the bay; it stopped on the diagonal opening's lower lip. Throws that really landed in the bay, or were aimed at its middle, mostly left the creature in the corridor. The part 2 text below cites "`route3` traces" for this; no such output existed under `artifacts/opening2/`, and `route3.ts` built a different candidate. That citation was wrong.
- **The crossing did not need sneaking.** After the throw, walking or running across the grate finished faster than the recorded sneak with no hunt. The old `decoy.test.ts` walking case stopped after 70 ticks and only checked that the alert rose, never whether the walker got through. The claims below that chapter 3 "combines the decoy with sneaking" and that a walk is "one heard sound short of a hunt" are withdrawn.

**New layout** (`fallenStones()` in `tools/gameplay/opening-layout.ts`; inclusive cells):

| Space | Cells | Notes |
| --- | --- | --- |
| Starting alcove, spawn (55, 55) | x 10–59, y 20–62 | moss floor; loose stones at (50, 58) and (46, 52), as before |
| Low tunnel (too low for the creature) | x 60–63, y 51–60 | thicket, as are the corridor's first cells x 64–72 |
| Exit corridor | x 64–117, y 50–61 | plain floor, moss along its far end and south wall |
| Bed, creature facing east | (84, 55) | its body fills the corridor |
| Hall above the bed | x 64–102, y 22–49 | moss floor, five-cell moss lining; open interior x 69–97, y 27–49 |
| Exit | (109, 55) | |

There is no diagonal opening, bay or grate any more. The throw is made from the tunnel mouth, from which every part of the hall's open interior is within the 3.5 m throw; an over-long aim falls short inside the hall. Since the review fix, rock below the hall's south-east part (x 82–102, y 47–49) stops low throws aimed there: they drop just above the bed.

**Why it holds now.** The creature faces along the corridor, so its ears sit north and south of its head. A landing anywhere in the hall therefore arrives from the side: its bearing is unambiguous, and its belief, the mirror probe and the seeded probes all fall inside the hall. It searches there and leaves the corridor open for the whole search. Facing north (as in the previous fixer's candidate `c3c`), the front/back mirror pointed back into the corridor and the creature came down mid-search. The thicket tunnel matters too. With an air tunnel, a sneaking approach along the tunnel's top or bottom edge was heard (rows 52 and 58), and the throws that followed mostly failed. A narrower thicket tunnel (rows 52–58, corridor end left open) sent the creature east or west along the corridor after throws from rows 53.5 and 56.5 even though nothing was heard before them; that was not traced further and the variant was dropped.

**The throw must be preceded by silence.** A sound the creature hears in the 12 ticks before the stone lands opens the same sound episode, and the stone does not override its bearing. The first browser run found this on desktop: the player stopped 5 cm further east (x 62.6) before throwing, one sneaking step there was heard, and the creature searched east down the corridor. On the CPU, throws from x 62.63, 63 and 63.4 failed the same way while throws from x 61–62.3 worked (`artifacts/opening3/experiments/fix2/desk2.mts`, copied from the fixer's scratch area after a review found the citation dangling; its output was not saved). The corridor's thicket was then extended from x 67 to x 72. Throws from anywhere between the tunnel mouth and x 68 are now unheard beforehand and all lure. On a fresh build of the extended map the campaign browser spec passes on desktop and emulated phone, throwing from x 62.5 and 62.4 (`artifacts/gameplay/opening3-browser-c-20261015.json`; an 18:01 pass recorded during the fix served the older build and does not count, see CAMPAIGN.md).

**Lure tolerance** (`node --import tsx tools/gameplay/opening-arms.ts --chapter=3 --lure --out=…`; report `artifacts/opening3/ch3-lure-b-20261015.json`, SHA-256 `f2c43692…fdb6`; the first report, `ch3-lure-20261015.json`, is the 40-throw grid on the x 67 map):

- 49 throws: a 5 × 4 grid over the hall's open interior (x 72–96, y 30–46) from the middle of the tunnel mouth (62, 55); every other grid point from its two ends (62, 52) and (62, 58); and the middle and two opposite corners from x 63.4, 66 and 68. None was heard before the throw and none caused a hunt.
- 48 throws landed on their aim. Each drew the creature off the corridor (centre north of row 45) within 2.3–5.8 s and kept it there for 3.9–8.4 s at a stretch.
- The 49th, (72, 30) from (62, 52), clipped the corner above the tunnel mouth at (63, 50.5). It still drew the creature up, but only after 8.7 s and for 2.4 s.

**Arms on the final map** (`opening-arms.ts --chapter=3`; reports `artifacts/opening3/ch3-arms-20261015.json` and, on the final map, `ch3-arms-b-20261015.json`, identical outcomes, SHA-256 `5bca287b…3d99` for both):

| Arm | Outcome |
| --- | --- |
| Solution: sneak into the tunnel mouth, throw at the hall's middle (84, 38), wait until it is up in the hall, **walk** past the bed | completes, 351 ticks, no hunt, closest 0.92 m |
| The same with the crossing sneaked | completes, 553 ticks, no hunt |
| The same with the crossing run | completes, 297 ticks, no hunt |
| The same without the throw | never passes the bed: the walker is heard pressing into the sleeping body, hunted and caught (130 capture ticks) |

**Review fix (October 16).** As first merged, the chapter could be finished with no throw: sneak up into the hall, across above the bed and down its east lining past the sleeping body (797 ticks). Rock now separates the hall from the corridor east of the bed's centre, so the hall opens onto the corridor only above and west of the bed. The arms `hallSneak`, `hallWalk`, `hallRun` and `hallSneakAfterSleep` are all blocked at the rock (`artifacts/opening4/ch3-arms-final.json`, the `8de3229` map; still blocked on the shipped map). With the opening now right over the crossing, a walked crossing is heard and starts a hunt (the walker still gets out first). So the recorded solution sneaks the crossing (548 ticks, no hunt); a run still passes unhunted (292 ticks). Without a throw, the same route is held at the bed (1,506 ticks pressed against it on the `8de3229` map, and 1,701 on the shipped map; not caught). The lure grid with the rock: 47 of 49 throws lure (`ch3-lure-wall-1.json`).

So the chapter teaches the decoy: with a stone landing in the hall's open interior, the corridor opens. On the rock map's lure grid (`ch3-lure-wall-1.json`) the creature stayed in the hall for about 7–12 s after on-aim landings, and 4–12 s overall; that grid was not rerun after the narrowing. A stone is not the only way to open the corridor: a clap also sends the creature off its post (October 16 section above). **Sneaking is not strictly required**: a run gets through. Before the rock, the recorded solution walked. Making a walk across fail did not work in any candidate: the creature is deaf while it walks up into the hall, and while it searches, its own footsteps and calls raise its noise floor above an ordinary step. Five candidates that tried (an iron grate under the hall or along the whole corridor, and a version entered from the corridor's far end so the walk ran head-on toward the hall) are recorded in `artifacts/opening3/ch3-failed-candidates-20261015.txt` with their builders under `artifacts/opening3/experiments/`.

**Solution and tests.** `chapter-3-solution.json`: 548 ticks with a sneaked crossing, levelHash `f3f695f2…f555`, on the shipped map (the rock-only map at `8de3229` was `49f67959…cc76`). Before it: 351 ticks walked, levelHash `3468e53d…cc34`, final hash `87f708de…74aa`. `tests/unit/decoy.test.ts` replays it with and without its throw (`{ completed: false, impacts: 0, hunts: 0, inHall: false }` and `{ completed: true, impacts: 1, hunts: 0, inHall: true }`). It also throws at the hall's middle and its inner corners (the low south-east one is now (96, 40), above the rock) from the tunnel mouth, plus the middle from both ends of the mouth and from x 66 inside the thicket. Each throw must land within a cell of its aim, be unheard beforehand, put the creature in the hall within 7 s and keep it there at least 3.5 s. `tests/unit/fair-contact.test.ts` moved its fixed position to (6.05, 4.61) m, legal corridor floor beside the new bed; its assertions are unchanged.

What this does not cover: no human, first-time-player or real-phone check; no GPU parity run of the new encounter; no 100-seed corpora.

## October 15 (part 2) — loose stones, a shallow bay and an iron grate

Superseded for chapter 3's map, solution and claims by the section above; the loose-stone rules below still apply.

**Loose stones.** A chapter may author `groundStones`: one to four `{x, y}` cells. `parseChapter` requires each to be distinct, open floor (walkable, not stone, inside the halo) and a place the player can stand, and rejects them beside a hand bell.

- **Pickup.** The ordinary interact picks up the nearest loose stone within 0.6 m (`STONE_REACH`, the same reach as the thrown stone) when the hands are empty. Priority is exit, cloak, the thrown stone, then loose stones, then hiding.
- **Throwing again.** If a landed stone is still on the floor when another is thrown, it becomes a loose stone, so nothing vanishes. Only one stone flies at a time: a release while one is in the air keeps the stone in hand and launches nothing.
- **State.** The floor stones are optional player state (`PlayerState.groundStones`, metres), present only in rooms that author them, like the cloak. Every other room's player state, final hashes and checkpoints are unchanged; the paired regression reproduces all seven other levels' final hashes.
- **Restore.** `PlayerSimulation.restore` requires the key exactly when the room authors stones and checks every stone is on playable floor. It also checks that floor stones + held + thrown equals authored + carried in. In a room without floor stones the old rule (nothing in hand while a stone is out) still applies.
- **Checkpoints.** The checkpoint version did not change. The level hash binds the authored stones, and restore rejects a player state whose stones do not match the room (`tests/unit/ground-stones.test.ts`).
- **Callers.** The page, `listening-room.ts`, `trace-solution.ts` and the new tools pass the stones through `chapterPlayerRoom`. `tools/gameplay/bot-trial.ts` and `tools/acoustic-lab/encounter.ts` still build their player without them. Neither interacts away from the exit, so their behaviour is the same, but their player state omits the loose stones.

**Chapter 3 now combines the decoy with sneaking.** The deep side hall became a shallow, moss-floored bay (x 64–80, y 35–48) that opens straight onto the corridor. An iron grate (metal floor, x 64–82) runs under it. The alcove, diagonal opening, low passage and creature-blocked corridor are unchanged. Loose stones lie at (50, 58) and (46, 52) in the alcove. Full layout table: [CAMPAIGN.md](CAMPAIGN.md).

- **The solution** throws at (68, 38). The stone stops on the opening's lip at about (62.5, 45.2), and the creature walks up into the bay to (67, 40). The player sneaks into the low passage and waits until the creature's centre is north of y 46 (tick 242), sneaks across the grate to x 86 and walks to the exit: 475 ticks, no hunt, alert never above the landing's 1, closest approach 0.65 m.
- **Walking versus sneaking** (measured with the same log, only the grate leg changed; `tests/unit/decoy.test.ts` and `artifacts/gameplay/opening2-contrast-20261015.json`). The recorded sneak is never heard. Walking that leg is heard at ticks 266–269 and 288 and raises the alert to 2, one heard sound short of a hunt.
- **Why the grate.** On a plain floor the first candidate walked past unheard: the creature's own footsteps had just raised its noise floor. The moss floor in the bay keeps its own steps quieter, and the grate doubles the player's.
- **Counterfactual.** The same log without the throw stays blocked at the creature's body with no hunt, no capture and no move into the bay. The test asserts exactly the earlier outcomes, `{ completed: false, impacts: 0, hunts: 0, sideRoom: false }` and `{ completed: true, impacts: 1, hunts: 0, sideRoom: true }`. It also keeps the 0.6 m separation floor and the no-capture check on every tick. Its timeout rose from 60 to 120 s for the longer log.
- **Fairness.** `tests/unit/fair-contact.test.ts` passes unchanged: its fixed position (6.367, 4.727) m is still legal corridor floor beside the creature's bed, now on the grate.
- **Two throws.** A wasted first throw onto the alcove floor, then the loose stone at (50, 58) and a second throw, also finishes (1,114 ticks, two impacts, no hunt; `artifacts/opening2/twothrow.txt`). Nine aims within a cell of (68, 38) all bring the creature into the bay (`aimsweep-1.txt`). The aim matters, though. Throws that land in the bay's top-left corner, or into its middle from (50, 50), left the creature in the corridor or sent it east, because it misjudges the bearing.
- **Chapter 2's carried stone** lands in a bare niche when thrown flat through the bars, but does not lure the creature off the grate lane; see CAMPAIGN.md.

Rejected chapter 3 candidates and their traces are listed in CAMPAIGN.md and kept under `artifacts/opening2/`. This is CPU evidence; no GPU parity run of the new encounter, no human or first-time-player check, and no real phone.

October 15 presentation follow-up (before part 2): chapter 3's introduction no longer describes the throw; it is an atmosphere-only line, and the safe alcove, the carried stone and the diagonal opening carry the lesson. The exit glyph now appears only when sound reaches the exit cell (see [CAMPAIGN.md](CAMPAIGN.md)). The map, creature, solution and hashes below are unchanged; `tools/gameplay/opening-layout.ts` reproduces the map exactly.

October 15 follow-up: the [stable listening sequence](MONSTER_LISTENING.md) requires 48 additional waiting ticks in the chapter-three solution before the unchanged crossing. The 337-tick replay exits without hunts/captures; the no-throw counterfactual stays blocked. The physical level, throw, source strengths and movement speed are unchanged. Historical timings and hashes below belong to their recorded revisions.

Development after `ee3857c`, 2026-10-14. Chapter 3, **Fallen stones**, follows Behind the bars through the ordinary exit link. It is an authored decoy draft, not completed M5/campaign acceptance. Physics, hearing thresholds and the three-class acoustic field are unchanged.

The measurements below describe that revision. Later [danger/fairness work](BOT_TESTING.md) revises Chapter 2's route and rechecks progression. Chapter 3's content and successful solution are unchanged; use the later record for current Chapter 2 hashes and catch measurements.

## Why body contact was needed

The first open-room experiment showed a real flaw: with or without a stone, the player could walk straight through the creature. Hearing responded to the impact, but there was no physical reason to leave the corridor. Actor separation now belongs to the world transaction. At each of the original 840 Hz substeps, the monster's proposed x/y motion clamps against the player's current circle and static geometry; the player then slides against the accepted monster circle and geometry. No body pushes or teleports the other. Both actors' actual paths produce their sources and ear positions for that same substep.

Circle contact uses an analytic axis intersection, with the existing deterministic x-then-y wall slide. Radius remains 0.18 m for the player and 0.42 m for the creature. Capture's geometric test permits a 1e-9 m floating-point contact tolerance; hearing receipt, hunt and the 0.35-second tell remain mandatory. An untouched player is not granted an acoustic receipt by touching a body. Proposed body/player state is committed only after the completed sensor block; a deliberately failed backend test leaves both states unchanged. Checkpoint restoration and authored starts reject overlapping actors. Old overlapping in-memory snapshots are no longer valid; persistent campaign saves are not yet implemented.

The brain still receives only its own pose/action state, total ears and restricted belief-route replies. Player position is used by world collision only. Static pathfinding never receives the player as a target. The allowed-dependency/counterfactual tests remain required. Physical blocking may change the monster's own resulting pose, which is legitimate self-state; it does not add visual or positional player detection.

## The authored lesson

The 128 × 96-cell map has a starting alcove, a narrow passage into the shared corridor, a side chamber and a creature occupying the route to the exit. A physical diagonal opening permits a direct throw from the alcove toward the side chamber. Clearance-aware reachability checks prove that the creature cannot enter the alcove, while both actors can reach the later exit area. Physical moss boundary cells absorb reverberation; the walking floors remain separately authored. Every map cell, actor definition and ordinary solution input is stored in JSON and shared by browser/replay.

The stone travels through ordinary collision geometry and emits one actual landing pulse. There is no attraction script, source-coordinate hint, invisible door or replay-only permission. The solution releases toward (5.5 m, 2 m), waits for investigation, walks through the freed corridor and uses the normal exit. A counterfactual runs exactly the same command log with the two throw commands removed: the player stays blocked and does not finish. With the throw it finishes without a hunt/capture. Both runs preserve at least 0.6 m center separation to numerical precision. This proves this specific route's meaningful decoy effect; it does not prove that every conceivable strategy requires a stone.

An earlier layout required approaching before throwing. Its CPU solution passed, but one desktop browser test waited for the monster to reach y < 3.5 m and failed. The retained trace shows a real heard impact, an updated belief and movement to y = 3.7311 m: the 4.3359 m corridor was already clear by approximately 5 mm. It was not evidence of a missing acoustic response. The browser assertion now measures actual body clearance and still requires an ordinary successful exit. The revised safe starting alcove also supports a direct first throw without mandatory approach footsteps. It keeps the physical source/material rules unchanged.

The trace/report for that failure remain under `artifacts/gameplay/decoy-browser-side-room-assertion-20261014.{json,zip}`. The open-room result after adding solid contact and the first/revised T-hall diagnostic results remain separate. The original pre-contact open-room report was overwritten during exploration; only its console observation is retained, so it is not presented as reproducible raw evidence. No failed attempt is counted as a pass, and no test alone establishes human understanding of the lesson.

## CPU/GPU checks

The final solution is 289 ticks / 4,046 physical substeps, with 20,230 total and 60,690 source-attribution sensor values. `tools/acoustic-lab/encounter.ts` runs independent complete CPU and GPU worlds using the same ordinary log. GPU ears drive the GPU world's brain; CPU data never substitutes for them. Both local APIs complete with one impact, no hunt/capture, matching player/behavior decisions and zero measured difference in body position.

| Local backend | Max total/class sensor error / fixed CPU peak | Max final five-field error / fixed CPU peak |
| --- | ---: | ---: |
| WebGPU, software/offscreen | 1.29011e-8 | 6.07763e-8 |
| WebGL2, software | 1.29011e-8 | 6.07763e-8 |

The fixed corpus CPU pressure peak is 0.0360946953. The existing 0.001 numerical limit is unchanged. The original three 1,000-step scenes, moving-player and 96-tick listener tests remain required and pass alongside this new full encounter check. Fixture fingerprint: `4eda3b642324406a0c8bde484b54ef598408567a541d477dafa2bfbc29b19733`.

| Ignored evidence | SHA-256 |
| --- | --- |
| artifacts/gameplay/decoy-gpu-20261014/ledger.json | `64167114a70f77bab15cc8dc44294ae47d8d97815c4e08be7a55314eacc6e03e` |
| artifacts/gameplay/decoy-gpu-20261014/webgpu-parity.json | `946c464e9101d736280074dd95def74e1345480540d215e4d73b972263307983` |
| artifacts/gameplay/decoy-gpu-20261014/webgl2-parity.json | `9ab40b3abd46416ba8bdbd02374ffbc6c70fe295d97cff5f3beeddd667047835` |

## Replay, browser and visual checks

The final five-level CPU runner uses two fresh processes per level. All five ordinary routes finish without hunt/capture and produce matching full-state hashes. The original four hashes remain unchanged. Chapter 3's final hash is `cf8a2913a5e250a9604c121a9dcf867825305e7a517a81e9cece1f9151427765`. Report `artifacts/gameplay/three-chapters-final-20261014.json` has SHA-256 `1822eedc5a9edc32ba06bbcceb71e78497eef7b534eb2fb9cd9ef5498aace727`, with fixture hash `8b91c54e67323a665b74128a508fe351e80c9b71b06fa2f5d4d330fe0c1a5903`. The earlier report without `final` belongs to the superseded 401-tick layout.

Strict typecheck, lint, production build and all 143 unit tests across 23 files pass. The full local browser suite reports **19 passed, one known presentation skip**, zero unexpected failures and no retries. Both desktop and touch-only emulated Chrome complete all three halls through ordinary title/exit links, throw the stone, pass the moved creature and restart. Landscape resume, renewed listening and stage/control bounds are checked. Audio uses explicit `SW_AUDIO_OUTPUT=fake`; the real worklet executes, but this cannot establish audible output or quality. Final report `artifacts/gameplay/decoy-browser-final-20261014.json` has SHA-256 `0ff0cd9850c95975d41b39590efd7069a5a0a8780f74765c1df4613afce5b94e`.

Inspected `docs/shots/chapter-3-decoy-desktop.png`, `chapter-3-decoy-portrait.png` and `chapter-3-decoy-landscape.png`. The stage and primary controls fit; portrait stacks controls below the stage, while landscape places them alongside it. The decayed field leaves the hall and creature very faint in the desktop/portrait captures. The landscape clap makes the corridor legible, but this remains simple prototype art and does not establish first-time navigation or accessible contrast. Optional disclosures below the primary controls can require scrolling. Captures remain ignored local evidence.

WebGPU canvas presentation retains its separate Windows native failure; offscreen numerical success does not erase it. No phone or Colab session ran. Further 60 fps optimization and Sauce reconnection remain deferred. Perception qualification, full frozen/reckless corpora, human listening/comprehension, art, progression/checkpoints and chapters 4–9 remain unfinished. This turn does not complete M4/M5 or the game.
