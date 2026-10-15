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
  { kind: 'hold', name: 'to the exit', dir: [-1, 0], until: { axis: 'x', past: 48.5 } },
  { kind: 'interact', name: 'use the exit' },
];
/** The long lane: the thicket band, then its echoing end, corridor and gallery. */
const longLane = (band: Gait, echo: Gait, wait = false): Step[] => [
  { kind: 'hold', name: 'down the band', dir: [0, 1], gait: band, until: { axis: 'y', past: 64 } },
  { kind: 'hold', name: 'east along the thicket band', dir: [1, 0], until: { axis: 'x', past: 86 } },
  ...(wait ? [waitSleep] : []),
  { kind: 'hold', name: 'into the echoing end of the band', dir: [1, 0], gait: echo, until: { axis: 'x', past: 112 } },
  { kind: 'hold', name: 'up the echoing corridor', dir: [0, -1], until: { axis: 'y', past: 15.5 } },
  { kind: 'hold', name: 'west along the gallery to the exit', dir: [-1, 0], until: { axis: 'x', past: 48.5 } },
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

const crossing = STONES_ROUTE.findIndex((step) => step.name === 'sneak across the grate');
/** Chapter 3: the recorded solution, and the same inputs with the grate crossed at another gait. */
export const STONES_ARMS = {
  solution: [...STONES_ROUTE],
  walkGrate: STONES_ROUTE.map((step, i) => i === crossing ? { ...step, gait: 'walk' as Gait } : step),
  runGrate: STONES_ROUTE.map((step, i) => i === crossing ? { ...step, gait: 'run' as Gait } : step),
  /** No throw: the same route with the throw left out. */
  noThrow: STONES_ROUTE.filter((step) => step.kind !== 'throw'),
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

if (process.argv[1]?.replace(/\\/g, '/').endsWith('tools/gameplay/opening-arms.ts')) {
  const option = (name: string) => process.argv.slice(2).find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
  const chapter = Number(option('chapter')), out = option('out'), only = option('arms')?.split(',');
  if (![2, 3].includes(chapter) || !out) throw Error('Usage: opening-arms.ts --chapter=2|3 --out=unused.json [--arms=a,b]');
  const arms: Record<string, readonly Step[]> = chapter === 2 ? BARS_ARMS : STONES_ARMS, results = [];
  for (const [name, steps] of Object.entries(arms)) if (!only || only.includes(name)) { const result = await playArm(chapter as 2 | 3, name, steps); results.push(result); console.log(JSON.stringify(result)); }
  await writeFile(out, JSON.stringify({ chapter, results }, null, 2) + '\n', { flag: 'wx' });
}
