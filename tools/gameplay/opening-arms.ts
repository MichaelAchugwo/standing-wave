import { writeFile } from 'node:fs/promises';
import { ACOUSTICS } from '../../src/acoustics/config';
import { openingChapter } from './opening-layout';
import { playScenario, type Gait, type Step, type World } from './opening-play';
import { BARS_ROUTE, STONES_ROUTE } from './opening-route';

/** Alternative ways through chapters 2 and 3, played with the same ordinary
 * held inputs as the recorded solutions: the gaits and shortcuts a player
 * might try instead of sneaking. Each arm says what it is for; the outcome is
 * measured on the complete CPU world, never assumed. Positions are cells. */
const cell = (metres: number) => metres / ACOUSTICS.cellSize - 0.5;
const asleep = (world: World) => world.monster!.state.mode === 'sleep';
const clap: Step = { kind: 'clap', name: 'clap at the bars' };
const waitSleep: Step = { kind: 'wait', name: 'wait until it sleeps', until: asleep, limit: 1500 };

/** Out of the alcove through its moss and the overgrown way out, at a gait. */
const out = (gait: Gait): Step[] => [
  { kind: 'hold', name: 'down into the moss', dir: [0, 1], gait, until: { axis: 'y', past: 46 } },
  { kind: 'hold', name: 'west through the moss', dir: [-1, 0], until: { axis: 'x', past: 18 } },
  { kind: 'hold', name: 'down the overgrown way out', dir: [0, 1], until: { axis: 'y', past: 58 } },
];
/** The short lane: east along the band to its foot, then straight up toward the exit. */
const shortLane = (gait: Gait, wait = false): Step[] => [
  { kind: 'hold', name: 'east to the foot of the short lane', dir: [1, 0], until: { axis: 'x', past: 48.5 } },
  ...(wait ? [waitSleep] : []),
  { kind: 'hold', name: 'up the short lane', dir: [0, -1], gait, until: { axis: 'y', past: 15 } },
  { kind: 'hold', name: 'to the exit', dir: [1, 0], until: { axis: 'x', past: 55 } },
  { kind: 'interact', name: 'use the exit' },
];
/** Clap, then straight round and up the short lane while the creature is up in the
 * exit hall, hugging the bars side of the lane (a review found this reached the old
 * exit at (48, 15), whose reach extended into the top of the bed). */
const shortAfterClap = (gait: Gait, x: number): Step[] => [
  clap, ...out(gait),
  { kind: 'hold', name: 'east to the foot of the short lane', dir: [1, 0], until: { axis: 'x', past: x } },
  { kind: 'hold', name: 'up the short lane, the bed and the hall', dir: [0, -1], gait, until: { axis: 'y', past: 11 } },
  { kind: 'interact', name: 'use the exit' },
];
/** The long lane: the thicket band, then its echoing end, corridor and gallery. */
const longLane = (band: Gait, echo: Gait, wait = false): Step[] => [
  { kind: 'hold', name: 'down the band', dir: [0, 1], gait: band, until: { axis: 'y', past: 64 } },
  { kind: 'hold', name: 'east along the thicket band', dir: [1, 0], until: { axis: 'x', past: 86 } },
  ...(wait ? [waitSleep] : []),
  { kind: 'hold', name: 'into the echoing end of the band', dir: [1, 0], gait: echo, until: { axis: 'x', past: 112 } },
  { kind: 'hold', name: 'up the echoing corridor', dir: [0, -1], until: { axis: 'y', past: 15.5 } },
  { kind: 'hold', name: 'west along the gallery to the exit', dir: [-1, 0], until: { axis: 'x', past: 56.5 } },
  { kind: 'interact', name: 'use the exit' },
];

export const BARS_ARMS = {
  /** The recorded solution: clap, then the long lane, sneaking where it echoes. */
  solution: [...BARS_ROUTE],
  /** The short lane straight from the spawn, never sneaking, no clap. */
  shortWalk: [...out('walk'), ...shortLane('walk')],
  shortRun: [...out('run'), ...shortLane('run')],
  /** A quiet approach, then the short lane at a walk, a run or a sneak. */
  shortQuietThenWalk: [...out('sneak'), ...shortLane('walk')],
  shortQuietThenRun: [...out('sneak'), ...shortLane('run')],
  shortQuietThenSneak: [...out('sneak'), ...shortLane('sneak')],
  /** Clap, then straight up the short lane while it is still in the hall. */
  shortClapWalk: shortAfterClap('walk', 47.9),
  shortClapRun: shortAfterClap('run', 47.9),
  shortClapWalkMiddle: shortAfterClap('walk', 50.5),
  /** Clap, run to the lane foot, wait until it is up in the hall, throw the stone up the
   * lane into the gallery mouth, then run up the hall's west side (a loophole hunt found
   * this drew the creature's body into the gallery mouth and left a strip beside it). */
  laneFootThrowGallery: [clap, ...out('run'),
    { kind: 'hold', name: 'east to the foot of the short lane', dir: [1, 0], until: { axis: 'x', past: 48.1 } },
    { kind: 'wait', name: 'until it is up in the hall', until: (world) => cell(world.monster!.state.pose.y) < 17, limit: 900 },
    { kind: 'throw', name: 'throw up the lane into the gallery mouth', aim: [59.66, 15.22] },
    { kind: 'hold', name: 'up the lane, the bed and the hall', dir: [0, -1], gait: 'run', until: { axis: 'y', past: 11 } },
    { kind: 'interact', name: 'use the exit' }],
  /** Clap, wait at the foot of the short lane until it sleeps again, then walk up. */
  shortClapWaitWalk: [clap, ...out('sneak'), ...shortLane('walk', true)],
  /** The long lane at one gait from the spawn, with and without the clap. */
  longWalk: [...out('walk'), ...longLane('walk', 'walk')],
  longRun: [...out('run'), ...longLane('run', 'run')],
  longClapWalk: [clap, ...out('walk'), ...longLane('walk', 'walk')],
  longClapRun: [clap, ...out('run'), ...longLane('run', 'run')],
  /** Quiet to the echoing part, then walking or running through it. */
  longQuietThenWalk: [...out('sneak'), ...longLane('walk', 'walk')],
  longQuietThenRun: [...out('sneak'), ...longLane('walk', 'run')],
  /** The solution's clap and wait, then walking or running instead of sneaking. */
  longClapWaitWalk: [clap, ...out('sneak'), ...longLane('walk', 'walk', true)],
  longClapWaitRun: [clap, ...out('sneak'), ...longLane('walk', 'run', true)],
} satisfies Record<string, readonly Step[]>;

const hallBypass = (gait: Gait, waitForSleep = false): Step[] => [
  { kind: 'hold', name: 'east into the corridor thicket', dir: [1, 0], gait: 'sneak', until: { axis: 'x', past: 66 } },
  { kind: 'hold', name: 'north into the hall', dir: [0, -1], gait, until: { axis: 'y', past: 30 } },
  ...(waitForSleep ? [waitSleep] : []),
  { kind: 'hold', name: 'east across the hall', dir: [1, 0], until: { axis: 'x', past: 100 } },
  { kind: 'hold', name: 'south toward the corridor east of the bed', dir: [0, 1], until: { axis: 'y', past: 54 } },
  { kind: 'hold', name: 'east to the exit', dir: [1, 0], until: { axis: 'x', past: 106 } },
  { kind: 'interact', name: 'use the exit' },
];
// Its bed is at x 84: wait until it has really walked off east of it (x > 88), as it does
// after a clap it hears from behind, before following.
const waitEast: Step = { kind: 'wait', name: 'until it walks off east', until: (world) => cell(world.monster!.state.pose.x) > 88, limit: 1500 };
const followEast: Step[] = [
  { kind: 'hold', name: 'follow it east', dir: [1, 0], gait: 'walk', until: { axis: 'x', past: 104 } },
  { kind: 'interact', name: 'use the exit' },
];
const crossing = STONES_ROUTE.findIndex((step) => step.name === 'cross the corridor past its bed');
const gaitAt = (gait: Gait) => STONES_ROUTE.map((step, i) => i === crossing ? { ...step, gait } : step);
/** Chapter 3: the recorded solution (it sneaks the crossing since the rock went in east of
 * the bed), the same inputs with the crossing walked or run, and the same route with the
 * throw left out. */
export const STONES_ARMS = {
  solution: [...STONES_ROUTE],
  sneakCrossing: gaitAt('sneak'),
  walkCrossing: gaitAt('walk'),
  runCrossing: gaitAt('run'),
  // Without a throw it never goes up into the hall, so the wait is a fixed four seconds instead.
  noThrow: STONES_ROUTE.filter((step) => step.kind !== 'throw').map((step) => step.kind === 'wait' ? { kind: 'wait', name: 'wait four seconds', ticks: 240 } as Step : step),
  /** No throw: up into the hall at its west end, across it above the bed and down
   * past the bed's east side (a review found this finished the chapter before the
   * rock between the hall and the corridor east of the bed). */
  hallSneak: hallBypass('sneak'),
  hallWalk: hallBypass('walk'),
  hallRun: hallBypass('run'),
  hallSneakAfterSleep: hallBypass('sneak', true),
  /** No throw: clap, wait for it to walk off east, follow it and use the exit behind it
   * (a loophole hunt found it walked past the exit to the corridor's end). */
  clapTailgate: [{ kind: 'clap', name: 'clap at the spawn' }, waitEast, ...followEast],
  mouthClapTailgate: [{ kind: 'hold', name: 'into the tunnel mouth', dir: [1, 0], gait: 'sneak', until: { axis: 'x', past: 62 } },
    { kind: 'clap', name: 'clap in the mouth' }, waitEast, ...followEast],
  /** No throw: clap in the tunnel mouth, wait until it stands in the corridor under the
   * hall's opening (west of x 77), go up into the hall at its west end and come down just
   * behind it at x 79.5. This route is still open (docs/DECOYS.md, October 16). */
  mouthClapCircle: [{ kind: 'hold', name: 'into the tunnel mouth', dir: [1, 0], gait: 'sneak', until: { axis: 'x', past: 62 } },
    { kind: 'clap', name: 'clap in the mouth' },
    { kind: 'wait', name: 'until it stands under the opening', until: (world) => cell(world.monster!.state.pose.y) > 50 && cell(world.monster!.state.pose.x) < 77, limit: 1500 },
    { kind: 'hold', name: 'east into the corridor west end', dir: [1, 0], gait: 'sneak', until: { axis: 'x', past: 66 } },
    { kind: 'hold', name: 'north into the hall', dir: [0, -1], until: { axis: 'y', past: 46 } },
    { kind: 'hold', name: 'east above it', dir: [1, 0], until: { axis: 'x', past: 79.5 } },
    { kind: 'hold', name: 'south behind it', dir: [0, 1], until: { axis: 'y', past: 54 } },
    { kind: 'hold', name: 'east into the narrowing', dir: [1, 0], until: { axis: 'x', past: 104 } },
    { kind: 'interact', name: 'use the exit' }],
} satisfies Record<string, readonly Step[]>;

/** One arm's outcome on the complete CPU world. `heldTicks` counts ticks the
 * player spent within contact distance (plus 2 cm) of the creature. */
export async function playArm(chapter: 2 | 3, name: string, steps: readonly Step[], maxTicks = 4000) {
  const run = await playScenario(openingChapter(chapter), steps, { lenient: true, maxTicks });
  const r = run.records, heard = r.filter((x) => x.playerEarRms > x.heardThreshold).map((x) => x.tick);
  const held = r.filter((x) => x.creature && Math.hypot(x.player.x - x.creature.x, x.player.y - x.creature.y) * ACOUSTICS.cellSize < 0.62);
  return { chapter, arm: name, completed: run.completed, ticks: run.replay.durationTicks, failedLeg: run.failed ?? null, huntEntries: run.huntEntries, catches: run.catches,
    minSeparation: +run.minSeparation.toFixed(3), heldTicks: held.length, firstHeld: held[0]?.tick ?? null, lastHeld: held.at(-1)?.tick ?? null,
    maxAlert: Math.max(...r.map((x) => x.alert ?? 0)), playerHeardTicks: heard, finalCreature: run.monster ? { x: +cell(run.monster.state.pose.x).toFixed(1), y: +cell(run.monster.state.pose.y).toFixed(1), mode: run.monster.state.mode } : null };
}

/** Chapter 3 decoy: from a spot in the low tunnel's mouth (cells), throw the
 * carried stone at `aim` and then stand still for 15 s. Reports where the stone
 * landed and how long the creature stayed in the hall, off the corridor (its
 * centre north of row 45). */
export async function throwAndWatch(aim: readonly [number, number], from: readonly [number, number] = [62, 55]) {
  const steps: Step[] = [
    ...(from[1] === 55 ? [] : [{ kind: 'hold', name: 'to the throwing row', dir: [0, Math.sign(from[1] - 55)], gait: 'sneak', until: { axis: 'y', past: from[1] } } as Step]),
    { kind: 'hold', name: 'into the tunnel mouth', dir: [1, 0], gait: 'sneak', until: { axis: 'x', past: from[0] } },
    { kind: 'throw', name: 'throw', aim },
    { kind: 'wait', name: 'watch', ticks: 900 },
  ];
  const run = await playScenario(openingChapter(3), steps, { lenient: true, maxTicks: 3000 });
  const thrown = run.legs.find((leg) => leg.name === 'throw')!.tick, after = run.records.filter((r) => r.tick > thrown), stone = run.player.stone;
  let longest = 0, current = 0; for (const r of after) { current = r.creature!.y < 45 ? current + 1 : 0; longest = Math.max(longest, current); }
  const first = after.find((r) => r.creature!.y < 45);
  return { aim, from, landed: stone ? { x: +cell(stone.x).toFixed(1), y: +cell(stone.y).toFixed(1) } : null, impacts: run.player.impacts,
    heardBeforeThrow: run.records.filter((r) => r.tick < thrown && r.playerEarRms > r.heardThreshold).length,
    firstInHall: first ? first.tick - thrown : null, longestInHall: longest, huntEntries: run.huntEntries, catches: run.catches };
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('tools/gameplay/opening-arms.ts')) {
  const option = (name: string) => process.argv.slice(2).find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
  const chapter = Number(option('chapter')), out = option('out'), only = option('arms')?.split(',');
  if (![2, 3].includes(chapter) || !out || (process.argv.includes('--lure') && chapter !== 3)) throw Error('Usage: opening-arms.ts --chapter=2|3 --out=unused.json [--arms=a,b] | --chapter=3 --lure --out=unused.json');
  if (process.argv.includes('--lure')) {
    // A grid of landings across the hall's open interior, from three spots in the tunnel mouth
    // and from three depths along its row.
    const grid: [number, number][] = []; for (const y of [30, 35, 40, 46]) for (const x of [72, 78, 84, 90, 96]) grid.push([x, y]);
    const results = [];
    for (const from of [[62, 55], [62, 52], [62, 58]] as const) for (const aim of from[1] === 55 ? grid : grid.filter((_, i) => i % 2 === 0)) { const r = await throwAndWatch(aim, from); results.push(r); console.log(JSON.stringify(r)); }
    // Thrown after walking further in, through the thicket at the corridor's west end.
    for (const x of [63.4, 66, 68]) for (const aim of [[84, 38], [72, 30], [96, 46]] as const) { const r = await throwAndWatch(aim, [x, 55]); results.push(r); console.log(JSON.stringify(r)); }
    await writeFile(out, JSON.stringify({ chapter: 3, lure: results }, null, 2) + '\n', { flag: 'wx' });
  } else {
    const arms: Record<string, readonly Step[]> = chapter === 2 ? BARS_ARMS : STONES_ARMS, results = [];
    for (const [name, steps] of Object.entries(arms)) if (!only || only.includes(name)) { const result = await playArm(chapter as 2 | 3, name, steps); results.push(result); console.log(JSON.stringify(result)); }
    await writeFile(out, JSON.stringify({ chapter, results }, null, 2) + '\n', { flag: 'wx' });
  }
}
