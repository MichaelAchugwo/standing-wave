# Authored opening halls

**Review fixes after the merge into `codex/gameplay-dynamics` (October 16).** Two adversarial passes on the merged chapters (a review, then a loophole hunt) found ways through that skipped the lesson. The reviewers' fresh-process replays and traces are kept in `artifacts/opening4/loophole-replays/`. A static check, `tools/gameplay/opening-reach.ts`, samples every position the creature's body can occupy, not just positions near its home; reports are `artifacts/opening4/static-ch{2,3}-05c4141.json`. The tick counts quoted for the pre-fix maps come from those replays.

- **Chapter 2: closed.**
  - **Old exit (48, 15).** Its 0.45 m reach extended into the top of the creature's bed, so clapping and going straight up the short lane reached it (447 ticks).
  - **Interim exit (49, 11).** A stone thrown into the gallery mouth drew the creature's body into the mouth. That left a 0.40 m strip on the hall's west side, enough for the player (the short lane completed in 286–1,262 ticks).
  - **Fix.** The exit is now (55, 11), at the hall's top-east corner. Stone jambs narrow the gallery mouth to rows 13–18 (0.47 m), so the body cannot bulge into it.
  - **Static evidence.** With the gallery closed, no route from the spawn reaches the exit for any of the 282 positions the creature fits in the hall or its bed.
  - **Dynamic evidence.** All 10 short-lane arms are blocked, including `shortClapWalk`, `shortClapRun`, `shortClapWalkMiddle` and `laneFootThrowGallery`. The solution is 1,424 ticks with no hunt (levelHash `6c161bbf…d893`).
  - **Long lane.** The documented non-sneaking exceptions still pass (5 of 8). A run from the spawn now passes without being held first (334 ticks).
- **Chapter 3: the stone is not yet necessary.** Rock (x 82–102, y 47–49) separates the hall from the corridor east of the bed, and the corridor narrows to 0.47 m before the exit, which is too narrow for the creature. These close:
  - **The hall bypass:** up into the hall, across above the bed and down past it.
  - **Walking past the creature beyond the exit:** the narrowing keeps its body out of the passage that holds the exit. It does not stop clap-and-follow, though (below).
  - **The no-throw walk:** held at the bed.

  **Still open: the stone is not needed.** On the shipped map, a clap at the spawn sends the creature up into the hall's east part. Facing east, it hears the clap from behind as in front, and the hall is its nearest point to that belief. The corridor then opens: clap and follow completes in 473 ticks, a clap in the tunnel mouth in 505. A clap in the mouth followed by a circle through the hall also completes (610 ticks). Reports: `artifacts/opening4/ch3-arms-audit-1.json` and `static-ch3-05c4141.json`. Before the narrowing, the same clap sent it along the corridor past the exit. Variants that closed these routes opened others. Why this needs a design decision about the creature's hearing or search is in [DECOYS.md](DECOYS.md). The solution now sneaks the crossing: 548 ticks with no hunt (levelHash `f3f695f2…f555`).
- **Smaller fixes.**
  - The corridor's top row at x 64–72 is thicket.
  - `bars-lanes.test.ts` counts an arm as blocked only when a held leg runs out its whole 30 s cap (or the player is caught).
  - The hand-bell browser spec asserts that the bell is solid, not that it blocks, because the doorway assist steers round a free-standing bell.
  - `campaign.test.ts`'s guard invariant now accepts chapter 3's narrowing mouth as the place the creature guards.

Final arms: `artifacts/opening4/ch2-arms-redesign-final.json` and `ch3-arms-final-narrowing.json`. The latter's `clapTailgate`, `mouthClapTailgate` and `mouthClapCircle` rows used superseded arm definitions: a wait that ended at once at the bed, and a circle that came down too far east. For those three, the authoritative results are `ch3-arms-audit-1.json` and `ch3-arm-circle.json`. The opening branch's evidence was copied from `D:/sw-opening/artifacts` into this worktree's ignored `artifacts/` before cleanup. All of this is CPU development evidence; there was no human, first-time-player, real-phone or chapter-3 GPU-parity check.

## October 15 (fix) — chapter 2's short lane closed, chapter 3's lure made robust

This follows a review of part 2 (below) and a merge of `codex/gameplay-dynamics` (the arrival-latch fix, the contact slide and the `run` probe arm; merged again at `741040c`, which brought only docs and a chapel-plan tool). Part 2's chapter 2 and 3 maps, solutions and claims are superseded here; Arrival is unchanged.

**What a player can do now.**

- **1 · Arrival**: unchanged. The exit glyph's sound reveal now applies only to the campaign chapters; drafts keep an always-visible exit (see the exit reveal paragraph further down).
- **2 · Behind the bars**: clap at the bars and the creature climbs out of its moss bed into the exit hall behind them, searches it and lies down again. Two ways lead on from the overgrown way out:
  - the **short lane**, an overgrown passage straight up from the band, ends in the creature's bed. Its body fills the bed, and awake it is only ever in the bed or the hall, so the lane never reaches the exit at any pace (since the review fixes: exit at (55, 11), stone jambs at the gallery mouth);
  - the **long lane**: a thicket band (quiet at a walk), then about 9 m of echoing band end, corridor and gallery leading into the hall. Walking there is heard by a creature that has slept undisturbed for a while, sneaking is not; heard, the creature climbs into the hall and blocks the gallery. Walking it during the search after a clap or just after the creature lies down, or running it, can still get through (arms below).
- **3 · Fallen stones**: sneak into the mouth of a low thicket tunnel, throw a stone into the hall above the sleeping creature, and cross the corridor past its empty bed while it searches the hall. Low aims at the hall's south-east part strike the rock and fall short. The rock between the hall and the corridor east of the bed closes the way round on that side. The stone is not strictly needed, though: a clap also sends the creature up into the hall (see the review fixes above). Details in [DECOYS.md](DECOYS.md).

**Behind the bars layout** (`behindTheBars()` in `tools/gameplay/opening-layout.ts`; inclusive cells):

| Space | Cells | Material / floor |
| --- | --- | --- |
| Barred alcove, spawn (30, 36) | x 9–43, y 9–49 | air, plain floor; bare north wall; thicket on its west and south sides (y 40–49) |
| Overgrown way out (0.78 m) | x 13–22, y 50–54 | thicket |
| Bars, onto the exit hall only | x 44–45, y 9–20 | two-cell rods, two-cell air gaps; stone below y 20 |
| Exit hall, exit (55, 11) (was (48, 15) before the review fixes); stone jambs narrow the gallery mouth to rows 13–18 | x 46–59, y 9–20 | moss floor, thicket y 9–10 |
| Creature's bed, home (52, 38), facing west | x 46–58, y 21–43 | thicket |
| Short lane | x 46–55, y 44–52, foot x 46–51, y 53–54 | thicket, too narrow for the creature |
| Thicket band | x 9–89, y 55–72 | thicket |
| Echoing band end | x 90–105, y 55–72 | air, moss floor |
| Echoing east corridor | x 106–118, y 21–72 | air, moss floor |
| Echoing gallery | x 60–118, y 11–20 | air, moss floor, too low for the creature |

About 1.3 m of moss lies between the creature's ears and the hall, so the hall's sneaking steps stay under its hearing even when it lies down up to 0.25 m short of its bed (in the solution it settles at (52, 34.9)). A first version with the bed ending at row 40 heard the solution's sneak at the gallery mouth (1.04 of threshold) for exactly that reason, and was deepened.

**What the creature hears on each stretch** (`tools/gameplay/opening-contrast.ts`, fresh creature asleep at home, stopping once it stirs; ratio = loudest player-attributed tick at its ears over its threshold, heard above 1; report `artifacts/opening3/opening3-contrast-d-20261015.json` on the map with the bare north wall, SHA-256 `f2307a25…2182`; with moss on that wall, `opening3-contrast-20261015.json`, the alcove floor read 0.13 / 0.65 and the corridor sneak 0.28):

| Stretch | Sneak | Walk | Run |
| --- | ---: | ---: | ---: |
| Open alcove floor | 0.18 | 0.69 | – |
| Moss along the alcove's south side | 0.03 | 0.03 | – |
| Thicket band past the short lane's foot | 0.11 | 0.49 | 1.03 (heard by the foot) |
| Echoing band end | 0.14 | 0.78 | 0.93 |
| Echoing east corridor | 0.27 | 1.02 (heard) | – |
| Gallery into the hall | 0.42 | 1.46 (heard 5 m from the exit) | – |

**Arms on the 741040c map** (superseded by the review fixes: exit (55, 11) and gallery jambs since `05c4141`; current arms are in `artifacts/opening4/ch2-arms-redesign-final.json`, where neither long-lane runner is held any more). Ordinary held inputs, `node --import tsx tools/gameplay/opening-arms.ts --chapter=2 --out=…`; report `artifacts/opening3/ch2-arms-e-20261015.json`, SHA-256 `b09cf4ed…a95e`, on the map with the bare north wall; the earlier report `ch2-arms-20261015.json` (`b2925be4…71ad`) is the same table with moss on that wall). "Held" counts ticks spent within 2 cm of contact with the creature.

| Arm | Outcome |
| --- | --- |
| Solution: clap, sneak out, walk the thicket band, wait for sleep, sneak the echoing part | completes, 1482 ticks, no hunt, closest 1.52 m |
| Short lane walked or run from the spawn, no clap | never past the bed: held 1768 / 1783 ticks, never in the hall |
| Short lane after a quiet approach, walked, run or sneaked | held 1709–1784 ticks, never in the hall |
| Clap, wait at the short lane's foot until it sleeps, walk up | held 1760 ticks, never in the hall |
| Long lane walked from the spawn, no clap | stopped in the gallery, held 1665 ticks |
| Long lane walked after a quiet approach | stopped in the gallery, held 1666 ticks |
| Long lane run after a clap | stopped in the gallery, held 1729 ticks |
| Long lane run from the spawn, no clap | held 422 ticks (7 s), then gets past as it goes back to bed; 763 ticks (with moss on the north wall: 620 ticks held, 961 ticks) |
| Long lane run after a quiet approach | held 423 ticks (7 s), then gets past; 1054 ticks |
| Long lane walked after a clap, without waiting | completes unheard, 646 ticks |
| The solution's clap and wait, then walking or running the echoing part | completes unheard, 847 / 680 ticks |

No arm was hunted or caught. The short lane is closed for every gait and approach tried, which is what the review asked: walking and running it without a clap fail. The long lane needs sneaking only while the creature is asleep and undisturbed. Five of the eight long-lane arms get through without sneaking. Three are never heard: the creature is deaf to an ordinary step while it walks, and its own calls and footsteps raise its noise floor for several seconds after it wakes and after it lies down, so a walker or runner who goes during the search after a clap, or just after it lies down, passes. Two runners are heard and held at the gallery mouth for about 7 s, but the creature never reaches a hunt (alert 2) and slips back to bed, and they walk on. Both causes are creature behaviour in `src/monster/**`, outside this work. The finding that sneaking is never required is therefore only partly fixed in chapter 2. Even the two walks that are stopped are fragile: in the three nearby variants listed below, the same walk from the spawn was not stopped.

**Candidates tried** (builders and battery outputs under `artifacts/opening3/experiments/`, summary `artifacts/opening3/ch2-candidates-20261015.txt`):

- The shipped room narrowed to the lane, body across it: the short lane was closed, but the long lane could be walked in 7 s with no consequence.
- A plugged den under the exit hall with a 13 m echoing approach: the short lane was closed, but walkers were heard too early (by the band) or not at all.
- A chamber at the end of a head-on gallery: an alcove footstep drew the creature into the gallery and the short lane opened behind it.
- A nook north of the gallery: an east-facing creature heard alcove sounds as coming from the gallery. Facing north fixed that, but a noise in the alcove drew it west, and runners passed. A grate strip meant to catch walkers was loud enough to catch sneakers (1.19).
- Moving the band six rows down moved the walker's first detection deep into the gallery, and walkers passed again.
- To carry the creature's sounds back to the spawn (see captions below): bare exit-hall walls, a spawn at (30, 25), and bars along the bed with an air pocket behind them. Each let a walker through the long lane from the spawn without being stopped (`artifacts/opening3/ch2-arms-b|c|d-20261015.json`; the pocket map is kept as `ch2-pocket-failed-*`). Baring only the alcove's north wall did not change any arm's outcome and shipped.

**Solutions** (`tools/gameplay/opening-route.ts --chapter=2|3 --out=…`; re-recording reproduces both committed logs):

- **Behind the bars**, 1,424 ticks (23.7 s) since the review fixes. Clap at the bars; sneak down into the moss, west and down the way out; walk east along the thicket band to x 86; wait until it sleeps; sneak east to x 112, up the echoing corridor and west along the gallery to x 56.5; use the exit at (55, 11). levelHash `6c161bbf…d893`, final hash `c9e3e399…` (`artifacts/gameplay/final/merged3/solutions.json`). Before the fixes it took 1,482 ticks on levelHash `a32b3365…a03b` (final hash `f3528172…b773`), with the exit at (48, 15).
- **Fallen stones**, 548 ticks (9.13 s) since the review fixes: sneak into the tunnel mouth, throw at (84, 38), wait until the creature's centre is north of row 45, **sneak** to x 106, use the exit. levelHash `f3f695f2…f555`, final hash `dc924454…` (merged3). The rock-only map at `8de3229` used levelHash `49f67959…cc76`. Before the fixes it walked the crossing: 351 ticks, levelHash `3468e53d…cc34`.

Both replay with completed true, zero hunts and zero catches, with identical final hashes in two fresh processes (`tools/gameplay/listening-room.ts --chapter=2|3`).

**Evidence** (from `D:/sw-opening`):

- **Paired regression.** `node --import tsx tools/gameplay/run.ts --out=…` passes G1 and G4 for all nine shipped levels (each solution replayed in two fresh processes, no hash mismatch); Arrival `22b99112…4b5a` and the six prototype rooms keep their final hashes, chapter 2 ends at `f3528172…b773` and chapter 3 at `87f708de…74aa`. Final report, after the merge at `741040c`: `artifacts/gameplay/opening3-paired-solutions-c-20261015.json`, SHA-256 `878f457e…8fde`, fixture `bbcc96ba…70c7`. Earlier reports: `opening3-paired-solutions-20261015.json` (`9b76f9d`) and `-b-` (`9f5ae98`, `8d27d044…40a9`).
- **Bot prefixes**, at `dc7d313` and `741040c` (clean tree) and `9f5ae98` (marked dirty: only docs were uncommitted, and the source fingerprint equals the committed tree's): reckless 3/3 caught in each chapter, frozen 4/4 with zero captures ([BOT_TESTING.md](BOT_TESTING.md)).
- **Unit tests**: 298 tests in 61 files pass at `741040c` (`artifacts/gameplay/opening3-unit-full-c-20261015.log`); `tsc --noEmit` and `eslint .` are clean. `tests/unit/bars-lanes.test.ts` (new) replays the chapter 2 solution and plays six of the arms above; `tests/unit/decoy.test.ts` covers chapter 3 (see DECOYS.md).
- **Browser**, fresh `npm run build` at `741040c` (docs uncommitted), `SW_BROWSER_PORT=4193 SW_AUDIO_OUTPUT=fake npx playwright test` with the campaign, captions, settings, offline, offline-update, progress and audio-flow specs: 22 passed, none skipped, flaky or failed, 4.9 min (`artifacts/gameplay/opening3-browser-c-20261015.json`, SHA-256 `555a8c7c…0e8d`). The campaign spec completes chapters 1–3 on desktop and emulated phone; its chapter 3 throws were made from x 62.5 (desktop) and 62.4 (phone) cells and landed at (84.0, 38.0). Both caption cases now see a creature caption after the clap.
- **After the merge**, before any layout change, the part 2 solutions still completed with no hunt, though with new final hashes (`9dc9fe26…` and `2f7b0f54…`), because the creature's search and arrival changed.

**UI integration needs** (replacing part 2's list):

- Thickets (moss material with a moss floor) now carry chapter 2: the creature's bed, the short lane, the band and the alcove's edges. They need to read as dense growth, distinct from moss lining and open floor; the bed should show something sleeps there even before a clap lights it.
- The echoing band end, corridor and gallery are open air on a moss floor; their walls should look hard and bare, so they read as places that carry sound. So should the alcove's north wall beside the bars, which carries the creature's sounds back to the spawn.
- Chapter 3's hall is the throw target. Its mouth over the corridor should catch light so a player sees where a stone can land. The low tunnel is thicket and should look like a crawlway.
- No grate art is needed for chapters 2 and 3 any more; neither map has a metal floor.
- Loose stones, the inventory line and the exit glyph hook are as described below.

**Not done**: no human, first-time-player or real-phone check; no GPU parity rerun of the new chapter 3 encounter; no 100-seed corpora (the owner runs those).

**Captions and the alcove's north wall.** `tests/browser/captions.spec.ts` claps at chapter 2's spawn and waits 30 s for a creature caption. On the map of `31d6acb` none came: the creature woke and searched the exit hall, but with moss along the alcove's north side its sounds reached the spawn just under the caption display's floor (instantaneous creature-class peak 1.6e-4 at the ears, against an RMS floor of 1e-4 over 50 ms; `artifacts/opening3/captiontrace-g2c-20261015.txt`). That strip is now bare stone (`da64688`). Run on the CPU, the page's own caption logic names a creature sound 4.7 s after the clap there, and none in 30 s on the old map (`artifacts/opening3/captioncheck-20261015.txt`, script `artifacts/opening3/experiments/fix2/captioncheck.mts`); the browser cases pass (above). Every chapter 2 arm kept its outcome.

**Correction: stale browser runs.** `tools/serve.ts` serves `dist/`, and `dist/` was last built at `80ae5d7` (17:31) until 19:41. The browser runs in between (the second campaign run, the chapter 2–3 spec run, and every captions run, including one meant as a control with part 2's map) all tested the `80ae5d7` build, not the map they were meant to test. Their results say nothing about `9f5ae98` or the variants and are withdrawn; the results above come from a fresh build. The first desktop campaign failure (17:34) did run the map it describes.

## October 15 (part 2) — a lane choice behind the bars, loose stones and a sneak under the bay

Superseded for chapters 2 and 3 by the section above: the lane choice, the grate lane, the niche, the bay, the grate and their measurements describe maps that no longer ship. The loose-stone rules and the Arrival material stand.

**What a player can do in the opening halls now.**

- **1 · Arrival** (next section, unchanged here): clap to see, find that the spawn row ends in a closed recess, take the doorway at the chamber's top-right, and find the exit glyph, which only shows while sound reaches the exit.
- **2 · Behind the bars**: clap at the bars and watch the creature wake, come to the bars, fail to pass, search and lie down again. Leave through the overgrown way out at the alcove's south-west corner, then choose:
  - the **short, loud lane**: a metal grate beside the bars, squeezing past the sleeping creature with 0.12 m of room for the player's centre; even a sneaking step there is heard;
  - the **long, quiet lane**: moss thicket (walkable absorbing moss) under the creature's room, up a walled corridor and across the top to the exit hall. Sneaking in the thicket is not heard, walking near its two openings is, and the creature is behind stone at least a metre away unless a sound draws it in;
  - the carried stone is still there. Thrown flat through a gap in the bars, it lands in a bare niche in the far wall of the creature's room. As measured, though, the creature hears that landing about a metre away as close and toward the bars; it gets up, searches its own room and the exit hall, and sleeps again. It is not a reliable way to clear the grate lane, so the decoy lesson stays with chapter 3.
- **3 · Fallen stones**: throw the carried stone toward a shallow bay through the diagonal opening, wait in the low passage until the creature has gone up into the bay, sneak across the iron grate beneath it (walking there is heard), then walk past its empty bed to the exit. Two loose stones lie on the alcove floor. Pick one up with the ordinary interact to recover a wasted throw or to throw twice.

**Behind the bars layout** (128 × 96, halo 8; inclusive cell coordinates; generated by `behindTheBars()` in `tools/gameplay/opening-layout.ts`):

| Space | Cells | Material / floor |
| --- | --- | --- |
| Barred alcove, spawn (30, 36) | x 9–43, y 9–49 | air, plain floor; two-cell moss lining north and west |
| Bars | x 44–45, y 9–49 | two-cell stone rods, two-cell air gaps (sound passes, neither body fits) |
| Moss along the alcove's south side | x 9–43, y 40–49 | thicket |
| Overgrown way out (0.78 m, excludes the creature) | x 13–22, y 50–54 | thicket |
| Creature's room, home (57, 37), heading west | x 46–65, y 23–52 | bare stone, plain floor |
| Grate lane (short, loud) | x 46–51, y 11–54 | metal floor; its foot (y 53–54) is player-sized and opens onto the band |
| Exit hall, exit (56, 15) | x 46–59, y 9–20, entered from the room through x 46–57, y 21–22 | plain floor, moss lining north |
| Thicket band | x 9–83, y 55–72 | thicket |
| Walled east corridor | x 70–83, y 9–72 | thicket, stone wall x 66–69 to the room |
| Top corridor | x 60–83, y 9–20 | thicket, stone wall y 21–22 to the room |
| Niche | x 66–67, y 29–34 | bare air in the room's east wall |

The dead-end east wing (x 96–118 and its y 78–86 band) is gone; every cell outside the spaces above is stone.

**Fallen stones layout** (`fallenStones()`, carved from rock with a one-cell moss lining wherever a carved cell touches stone):

| Space | Cells | Notes |
| --- | --- | --- |
| Starting alcove, spawn (55, 55) | x 10–59, y 20–62 | moss floor; loose stones at (50, 58) and (46, 52) |
| Diagonal throw opening | x 60–63, y 33–50 | unchanged diamond slot |
| Low passage into the corridor (too low for the creature) | x 60–63, y 51–60 | unchanged |
| Shallow bay | x 64–80, y 35–48 | moss floor, open straight onto the corridor |
| Exit corridor, creature home (87, 55), exit (109, 55) | x 64–117, y 49–62 | plain floor; the sleeping creature leaves 0.09 m above and 0.17 m below its body, so it blocks the corridor |
| Iron grate | x 64–82, y 49–62 | metal floor under the bay |

**Why thickets.** The CPU field showed that in an open, reverberant hall the creature hears every footstep, sneaking on a moss floor included, out to the far wall: single sneaking steps on a moss floor measured 1.5–2.4 times the hearing threshold at 0.9–2.7 m. A low 9 Hz footstep fills the room (`artifacts/opening2/footstep-sweep-A.txt`). Moss as a material absorbs heavily (loss 60/s, about e⁻¹ per 0.5 m travelled), so the quiet lane is made of walkable moss cells, not just a moss floor.

**Measured lanes** (`tools/gameplay/opening-contrast.ts`, shipped maps; ratio = loudest player-attributed tick at the creature's ears over its threshold, heard above 1; report `artifacts/gameplay/opening2-contrast-20261015.json`):

| Chapter | Lane | Gait | Ratio | Heard |
| --- | --- | --- | ---: | --- |
| 2 | Thicket band past the grate lane's foot | sneak / walk | 0.35 / 1.15 | no / yes |
| 2 | Top thicket toward the exit hall | sneak / walk | 0.42 / 1.24 | no / yes |
| 2 | Walled east corridor | walk | 0.14 | no |
| 2 | Moss along the alcove's south side | sneak | 0.24 | no |
| 2 | Grate lane beside the creature | sneak | 1.12 | yes |
| 2 | Open alcove floor | sneak | 1.35 | yes |
| 3 | Iron grate, creature up in the bay | sneak / walk | — | no / yes (ticks 266–269 and 288; alert rises to 2) |

A clap at chapter 2's spawn (30, 36) reaches the creature at 18.6 times its threshold and wakes it on tick 4 (`artifacts/opening2/clap-final.txt`). The bars carry it: with the gaps wrongly left as stone in an early candidate, the same clap measured 0.06–0.1.

**Ordinary solutions** (`tools/gameplay/opening-route.ts --chapter=2|3 --out=…` records them; re-recording reproduces both committed logs byte for byte):

- **Behind the bars**, 943 ticks (15.7 s). Clap at the bars. Sneak down into the moss, west, down the way out and east along the band. Wait until the creature sleeps (it already does). Walk up the walled corridor, sneak west along the top thicket and use the exit. The creature hears only the clap (ticks 4–11). It searches up through the exit hall into the top corridor and is asleep again by tick 641, before the player reaches the corridor at tick 709. Closest approach 1.49 m. levelHash `413c5125f854cf6291505ee9716a9e75fddce88a2436c1bee3c3c9b3056bfe76`, final hash `0b123cc029addef2952357ece0c302c09ce0c471892f15fc772132251ab53f10`.
- **Fallen stones**, 475 ticks (7.9 s). Throw at (68, 38). The stone stops on the lip of the diagonal opening at about (62.5, 45.2), and the creature walks up into the bay to (67, 40). The player sneaks into the low passage and waits there until the creature's centre is north of y 46 (tick 242), sneaks across the grate to x 86 and walks to the exit. Only the landing is heard; alert stays 1. Closest approach 0.65 m. levelHash `58cd201269686943fb67eca254b54a220e26df1e29e4bf9ee9b2e259cfdef7fd`, final hash `0aa36918176910548bddf8d132bbaeb86593a6fcedfd48187e3d9357894d5985`.

Both replay with completed true, zero hunts and zero catches. Each gave matching final hashes in two fresh processes (`artifacts/gameplay/opening2-cpu-replays-20261015.txt`). Arrival's level hash is unchanged.

**Evidence** (all from `D:/sw-opening`, clean commit `f4d7df5` unless noted):

- **Paired regression.** `tools/gameplay/run.ts` passes G1 and G4 for all nine shipped levels. The seven levels this work does not touch reproduce the earlier opening report's final hashes exactly, Arrival `22b99112…4b5a` included. Report `artifacts/gameplay/opening2-paired-solutions-20261015.json`, SHA-256 `bd2c11d464a8037cb1d151934137cfa1e49ef992ebcd26bb65fa5d3f6a980e1b`, fixture hash `57d5e0b3f8b5d13d8c93af84268a50fe750c4c3903adf038567b7f171bcf65e4`, 105.6 s.
- **Bot prefixes.** 3/3 reckless caught in each chapter, and four clean frozen cases ([BOT_TESTING.md](BOT_TESTING.md)).
- **Browser.** `SW_BROWSER_PORT=4193 SW_AUDIO_OUTPUT=fake npx playwright test tests/browser/campaign.spec.ts` passed twice, desktop and emulated phone. The reported run took 60.6 s and 68.0 s (`artifacts/gameplay/opening2-campaign-browser-20261015.json`, SHA-256 `090aea70eec1217e59fc72677c83a9ab9ee237fb1bd763aa70028d61aaf056c8`).
  - Chapter 2 now clap, sneak and wait legs from `tests/browser/opening-routes.ts`; it waits for the creature to sleep before the walled corridor.
  - Chapter 3 throws toward the bay with the visible Throw control and waits in the low passage until the creature is up in the bay. It then sneaks across the grate and walks to the exit.
  - Catches 0, completion, restart and landscape resume are asserted as before.
  - The other specs that open chapters 2 and 3 (`captions`, `settings`, `offline`) report 12 passed (`artifacts/gameplay/opening2-chapter23-specs-20261015.json`, SHA-256 `f75dcb12d61506fbdee9de0bfee044e8c822e08bb87faeae84444be7e5aac4e6`).
- **Unit tests.** The full unit suite passes with one worker: 51 files, 252 tests (`node --import ./tools/windows-realpath.mjs node_modules/vitest/vitest.mjs run tests/unit --maxWorkers=1`; log `artifacts/gameplay/opening2-unit-full-20261015.log`). That includes the new `ground-stones.test.ts` and the extended `decoy.test.ts`. Typecheck and lint of the changed files are clean.
- **Build.** `npm run build` passes; the built player text (96 strings, unchanged in this part) contains no banned word outside the title.

**Robustness checks (CPU, exploratory, `artifacts/opening2/`):**

- Nine throw aims within ±1 cell of (68, 38) all draw the creature into the bay (deepest y 40–45) and finish without a hunt (`aimsweep-1.txt`).
- A wasted first throw onto the alcove floor, then picking up the loose stone at (50, 58), waiting for the creature to settle and throwing again, also finishes: 1,114 ticks, two impacts, no hunt. The wasted stone stays on the floor as a loose stone (`twothrow.txt`).
- A flat throw from the alcove along a bar-gap row (y 31–32) lands in chapter 2's niche at (67.5, 31.5) (`throwcheck2.ts`). The creature then walks west to the bars (52, 37) rather than east, searches the room and the exit hall, and is asleep again by tick 529 with no hunt (`niche2.txt`). Headings north or south move it only three cells east before the same search (`niche2-headings.txt`). The shipped heading (west) was kept: the niche is a place a stone can land, not a lure that works.

**Failed candidates kept** (`artifacts/opening2/`, ignored):

- **A**, an open hall with a metal lane by the bars and moss floor elsewhere: every footstep was heard everywhere (`aud-A1.txt`, `footstep-sweep-A.txt`).
- **B–D**, early thicket candidates: they were measured with the bar gaps accidentally left as stone, so their clap and alcove results (claps at 0.06–1.0) and their escaping bots (`bot-B1.txt`, `bot-C1.txt`) describe solid bars, not this map. The thicket measurements in them stand.
- **F**, spawn at (38, 24): two heard alcove footsteps gave the creature a wrong belief. It searched the quiet corridors, met the player at their top and pressed against them for about 700 ticks before going home (a 1,820-tick run, `route-F1.txt`).
- **F**, spawn at (38, 36): the first sneaking step at the bars was heard, and the creature ended pressed against the player in the band's east end until the 1,800-tick leg limit (`route-F2.txt`). The spawn moved to (30, 36), where no step is heard.
- **Chapter 3 G** (bay from y 33, plain floor under it): walking past was not heard, because the creature's own footsteps had just raised its noise floor. A sneaking crossing then met a search probe in the corridor and both bodies stayed pressed together (`route-G1-*.txt`, `route-G2.txt`). The moss-floored bay with the grate under it (`route-G3.txt`) is what shipped.
- **Chapter 3 aims**: (66, 35) from the spawn, and throws into the middle of the bay from (50, 50), left the creature in the corridor or sent it east (`route3` traces in the same folder).

**UI integration needs** (for the presentation redesign):

- Loose stones are `player.snapshot().groundStones` (metres). `room.ts` draws them with the thrown stone's dot, always visible, in a two-line hook. They deserve their own fallen-stone art and a pickup affordance that teaches without text.
- Thickets are moss *material* cells with a moss floor. `paintSurfaces` currently colours them like any moss floor; they need to read as dense hanging moss, distinct from the moss lining and from open floor.
- The grate lane and the iron grate are metal floors (`floors` id 2). They need grate art that reads as loud before the first step.
- Chapter 2's niche (x 66–67, y 29–34) and chapter 3's diagonal opening are throw targets, so their edges should catch light.
- The inventory line still says "Hands empty" beside loose stones. If the UI wants a count of loose stones nearby, read it from the snapshot.

**Not done here**:

- No human, first-time-player or real-phone check.
- No 100-seed corpora (prefix results are in [BOT_TESTING.md](BOT_TESTING.md)).
- No GPU parity rerun of the new chapter 3 encounter: `tools/acoustic-lab/encounter.ts` still builds its player without loose stones, which does not change its inputs.
- The loud lane can probably be run past by a player who does not clap: running steps blur into fewer onsets, and the creature listens for 1.2 s before it moves. Danger is measured only by the reckless bot, which claps.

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

**Exit revealed by sound.** In chapters 1–3 the exit glyph used to be drawn every frame, so clapping in Arrival only decorated the room. `src/game/exit-reveal.ts` now sets the glyph's alpha from the rattle sensor's running mean square at the exit cell (the third sensor sits on the exit unless a chapter authors `rattle`): it rises at once to `min(1, rms × 1500)` and fades by e every 40 ticks. Only the campaign chapters opt in (`exitRevealChapter`: the page's `?chapter=N` must be in `campaignChapters`). Drafts and the prototype rooms keep the exit always visible. Drafts 4 and 5 also sit their rattle sensor on the exit, but their owners have not measured or accepted the change: a review replay of draft 4's own solution through the rattle and the reveal peaked at 0.40 and showed 0.11 at its interact, so the reveal is not applied to `?draft=N`. It is presentation only: no content hash, physics, hearing, replay or checkpoint state changes, and `room.ts` changes by one import and the glyph line in `draw()`. Measured peaks at Arrival's exit after one clap: from the spawn 0.01, from the far room's left half 0.06–0.13, from under the partition 0.79, from the exit's half 0.67–1.0; walking on moss in the exit's half 0.17–0.28. Two seconds after a clap in the exit's half only a trace (< 0.15) remains.

**Intros.** `chapter1Intro`, `chapter2Intro` and `chapter3Intro` are now atmosphere only (no directions or recipes); the found notes are unchanged. The built player-text audit reports 0 banned words over 95 strings.

**UI integration needs (for the presentation redesign).** Keep the exit glyph's alpha coming from `exitGlyphAlpha(chapterNumber, chapter?.roomData, state.step, rattle.energy)` wherever the glyph moves; it must be read after the frame's `rattle.update(...)` and keyed by the player's step so extra redraws do not age it. Intro copy should stay atmosphere-only, with no instruction overlays. The alpha is not exposed on `window.roomPrototype`; browser tests rely on the unit tests for it.

**Browser coverage.** `tests/browser/arrival-route.ts` holds the same wall-ended legs with keyboard or trusted emulated touch and requires the exit within 0.45 m before Interact; it replaces the old "hold right past x = 6.05" in `campaign.spec.ts`, `progress.spec.ts` and `offline.spec.ts`. The campaign test's budget rose from 90 s to 150 s and the storage-failure tests got 60 s, since the hall is now about nine simulated seconds instead of three. Failed runs are kept: the first campaign run (90 s budget, host shared with other jobs) passed the phone variant in 87.6 s but the desktop variant stalled in chapter 3 at x = 5.52 m, blocked for 15 s by the creature at the corridor (`artifacts/gameplay/opening-campaign-desktop-ch3-blocked-20261015/`); a desktop rerun hit the 90 s budget at the start of chapter 3 (`opening-campaign-desktop-timeout-run2-20261015/`). With the new budget both variants passed (66 s / 75 s, `opening-campaign-run3-pass-20261015.json`). Chapter 3's content and route did not change; its real-time browser crossing appears load-sensitive under the v3 creature and remains a watch item.

The other specs that open chapter 1 (`progress`, `offline` desktop and touch, `audio-flow`, `settings`) then reported 13 passed and 1 failed (`opening-browser-chapter1-specs-20261015.json`, SHA-256 `4923fcf422202b96441f601bf52ac9fe3e94c4af5971e51e3857bb6b1f24be19`): under the same load, "bad saves keep the menu usable" timed out after 30 s waiting for the title screen's Enter button to become clickable, before any chapter loaded (`opening-progress-bad-saves-timeout-20261015/`); it passed alone on rerun in 5.5 s. That test does not touch Arrival's layout.

The separate [chapter-five draft](CHAPTER5.md), a guarded echo chapel, is available at `room.html?draft=5`, alongside drafts 4 and 7: a sound at the east gap draws the guard out of its choir corridor, and the player slips up the quiet west aisle. All drafts remain isolated from Continue and the chapters 1–3 sequence. See [VERCEL.md](VERCEL.md) for hosting a pushed build on a personal phone; a successful deployment does not qualify chapter completion.

October 15 listening update: the [new head-turn policy](MONSTER_LISTENING.md) passes fresh paired CPU solutions and ordinary desktop/emulated-touch progression through all three opening halls. Chapter three's authored replay waits 48 extra ticks (0.8 seconds) for the same stone decoy to clear the passage. Layouts, ordinary inputs, physics and progression are unchanged. The 100-seed reckless corpus still catches every bot in chapters two/three; four frozen controls remain uncaught. These results do not replace real-phone or later-chapter acceptance.

The separate [chapter-seven first chamber](CHAPTER7.md) is available at `room.html?draft=7`. Its data uses the chapter loader's validated doors, glass, feedback positions and carried-bell fields. It is a development draft, excluded from progression and Continue; chapters 1–3 remain the playable sequence. It does not complete the bell chapter or fill the unfinished intervening halls.

Development after `242aeb1`, extended after `ee3857c` and `d11c997`, 2026-10-14. The title screen has **Enter the monastery**, leading to `/room.html?chapter=1`. Ordinary exits link chapters 1, 2 and now [3: Fallen stones](DECOYS.md), with the selected graphics backend. These are playable opening drafts, not completed M5 acceptance or the finished nine-chapter campaign. The dated two-chapter evidence below remains tied to its original build. [BOT_TESTING.md](BOT_TESTING.md) records the later Chapter 2 route revision, danger measurements and fairness challenges; DECOYS.md records the preceding three-chapter/contact evidence.

## Content and physical rules

Chapter 1, **Arrival**, is a 96 × 64-cell pair of rooms (see the October 15 section above): a ringing first chamber whose spawn row ends in a closed recess, a doorway off that row and a muffled far room hiding the exit, with no monster or carried item. Its original single-vestibule layout and 159-tick evidence below are historical. Chapter 2, **Behind the bars**, is a 128 × 96-cell hall with an initially safe alcove, a nearby listening creature, an optional carried stone and, since the October 15 and 16 redesigns above, a short thicket lane that the sleeping creature's body closes and a long lane through the thicket band, the echoing band end, a corridor and the gallery to the exit at (55, 11). Original short inscriptions and introductory copy live in the audited string catalog. The canvas scales to the level's aspect ratio; display size does not change acoustic resolution.

Both levels contain explicit per-cell material, walkability and floor maps in `src/content/chapters/`. The game and CPU runner use the same strict loader and existing versioned level schema. It validates physical cell size, dimensions, inaccessible air halo, floor IDs and actor/checkpoint clearance. Content hashes cover the maps, monster definition, item availability and all other authored state. Float32 state, all three attribution components, fourteen substeps and 840 Hz remain unchanged.

The second hall's bars are solid rods separated by two-cell air gaps: sound travels through the field, while the 0.36 m player body cannot fit through the 0.15625 m openings. A ten-cell passage out of the alcove admits the player but excludes the 0.84 m monster. A clearance-aware reachability test proves that the monster cannot enter the starting alcove and both actors can reach the later exit area. A separate real CPU clap test makes the creature listen through the bars. There is no scripted alert or player-position hint.

Physical moss linings absorb reverberation; the lower quiet route uses the existing moss material and floor gain. These are authored materials, with no detector threshold or source component change. The later Chapter 2 revision turns this route through a narrower shared hall to an upper exit, leaving room to sneak along its right side. A physical wall guides the turn for touch controls. (Both are superseded by the October 15 (part 2) lane layout, whose right-side lane no longer exists.) The original quick lower bypass failed all 100 reckless trials; measured results and the replacement route's checks are in BOT_TESTING.md. Reachability and a passing ordinary solution alone do not establish sufficient danger or full fairness coverage.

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
