import { writeFile } from 'node:fs/promises';
import { ACOUSTICS } from '../../src/acoustics/config';
import { openingChapter } from './opening-layout';
import { playScenario, type Step, type World } from './opening-play';

/** Ordinary solutions for chapters 2 and 3, played the way a player who knows
 * the hall plays them: held directions until a landmark, sneak where a step
 * would carry, and wait while watching the creature's own glow (its sounds
 * light it). The recorder reads the creature only to decide when to go; the
 * written log is a fixed list of ordinary commands that listening-room.ts
 * replays without any of that knowledge. Positions are cell coordinates. */
const cell = (metres: number) => metres / ACOUSTICS.cellSize - 0.5;
const creature = (world: World) => world.monster!.state;

/** Behind the bars: clap once at the bars (it wakes, climbs into the exit hall
 * to look and lies down again), then the long lane: the moss along the
 * alcove's south side, the overgrown way out and the thicket band, walking,
 * and once it sleeps, sneaking through the echoing end of the band, the east
 * corridor and the gallery to the exit. */
export const BARS_ROUTE: readonly Step[] = [
  { kind: 'clap', name: 'clap at the bars' },
  { kind: 'hold', name: 'down into the moss', dir: [0, 1], gait: 'sneak', until: { axis: 'y', past: 46 } },
  { kind: 'hold', name: 'west through the moss', dir: [-1, 0], until: { axis: 'x', past: 18 } },
  { kind: 'hold', name: 'down the overgrown way out', dir: [0, 1], until: { axis: 'y', past: 64 } },
  { kind: 'hold', name: 'east along the thicket band', dir: [1, 0], gait: 'walk', until: { axis: 'x', past: 86 } },
  { kind: 'wait', name: 'wait until it sleeps again', until: (world) => creature(world).mode === 'sleep', limit: 1200 },
  { kind: 'hold', name: 'sneak into the echoing end of the band', dir: [1, 0], gait: 'sneak', until: { axis: 'x', past: 112 } },
  { kind: 'hold', name: 'up the echoing corridor', dir: [0, -1], until: { axis: 'y', past: 15.5 } },
  { kind: 'hold', name: 'west along the gallery to the exit', dir: [-1, 0], until: { axis: 'x', past: 48.5 } },
  { kind: 'interact', name: 'use the exit' },
];

/** Fallen stones: sneak into the low tunnel's mouth, throw the carried stone
 * into the middle of the hall above the bed, wait until the creature has gone
 * up into it, then sneak along the corridor past its empty bed to the exit.
 * Since the rock between the hall and the corridor east of the bed, the hall
 * opens onto the corridor only above and west of the bed, right over the
 * crossing: a walked crossing is heard there and starts a hunt (it still gets
 * out first), so the quiet solution sneaks. A run is quick enough to pass
 * unhunted; see docs/DECOYS.md. */
export const STONES_ROUTE: readonly Step[] = [
  { kind: 'hold', name: 'into the mouth of the low tunnel', dir: [1, 0], gait: 'sneak', until: { axis: 'x', past: 62 } },
  { kind: 'throw', name: 'throw into the middle of the hall', aim: [84, 38] },
  { kind: 'wait', name: 'until it is up in the hall', until: (world) => cell(creature(world).pose.y) < 45, limit: 900 },
  { kind: 'hold', name: 'cross the corridor past its bed', dir: [1, 0], gait: 'sneak', until: { axis: 'x', past: 106 } },
  { kind: 'interact', name: 'use the exit' },
];

export async function recordOpeningRoute(chapter: 2 | 3) {
  const run = await playScenario(openingChapter(chapter), chapter === 2 ? BARS_ROUTE : STONES_ROUTE);
  if (!run.completed || run.huntEntries || run.catches) throw Error(`The chapter ${chapter} route did not finish quietly: ${JSON.stringify({ completed: run.completed, huntEntries: run.huntEntries, catches: run.catches })}`);
  return run;
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('tools/gameplay/opening-route.ts')) {
  const option = (name: string) => process.argv.slice(2).find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
  const chapter = Number(option('chapter')), out = option('out');
  if (![2, 3].includes(chapter) || process.argv.length !== (out ? 4 : 3)) throw Error('Usage: opening-route.ts --chapter=2|3 [--out=unused-solution.json]');
  const run = await recordOpeningRoute(chapter as 2 | 3);
  if (out) await writeFile(out, JSON.stringify(run.replay, null, 2) + '\n', { flag: 'wx' });
  const heard = run.records.filter((r) => r.playerEarRms > r.heardThreshold).map((r) => r.tick);
  console.log(JSON.stringify({ chapter, ...(out ? { out } : {}), levelHash: run.replay.levelHash, durationTicks: run.replay.durationTicks, seconds: +run.seconds.toFixed(2),
    impacts: run.player.impacts, huntEntries: run.huntEntries, catches: run.catches, minSeparation: +run.minSeparation.toFixed(4), playerHeardTicks: heard, legs: run.legs }));
}
