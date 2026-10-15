import { writeFile } from 'node:fs/promises';
import { openingChapter } from './opening-layout';
import { audibility, playScenario, type Gait, type Step } from './opening-play';
import { STONES_ROUTE } from './opening-route';
import { hashJson } from '../../src/core/hash';

/** Measures what the creature hears along the opening chapters' lanes, on the
 * complete CPU field with the shipped maps. Each lane is walked (or sneaked)
 * in a fresh world with the creature asleep at home, and stops once it stirs;
 * the ratio is the loudest player-attributed tick at its ears over its hearing
 * threshold at that moment (above 1 is heard). Chapter 3 replays its ordinary
 * route with the grate crossing sneaked, as recorded, and walked instead.
 * Usage: opening-contrast.ts [--out=unused-report.json] */
const lanes: { chapter: 2; name: string; start: [number, number]; dir: [number, number]; axis: 'x' | 'y'; past: number; gaits: Gait[] }[] = [
  { chapter: 2, name: 'thicket band past the short lane foot (y 64)', start: [18, 64], dir: [1, 0], axis: 'x', past: 86, gaits: ['sneak', 'walk', 'run'] },
  { chapter: 2, name: 'echoing end of the band (y 64)', start: [86, 64], dir: [1, 0], axis: 'x', past: 112, gaits: ['sneak', 'walk', 'run'] },
  { chapter: 2, name: 'echoing east corridor (x 112)', start: [112, 70], dir: [0, -1], axis: 'y', past: 16, gaits: ['sneak', 'walk'] },
  { chapter: 2, name: 'gallery into the exit hall (y 15.5)', start: [112, 15.5], dir: [-1, 0], axis: 'x', past: 49, gaits: ['sneak', 'walk'] },
  { chapter: 2, name: 'moss along the alcove south side (y 46)', start: [30, 46], dir: [-1, 0], axis: 'x', past: 18, gaits: ['sneak', 'walk'] },
  { chapter: 2, name: 'open alcove floor (x 38)', start: [38, 22], dir: [0, 1], axis: 'y', past: 38, gaits: ['sneak', 'walk'] },
];
const results = [];
for (const lane of lanes) for (const gait of lane.gaits) {
  const run = await playScenario(openingChapter(lane.chapter), [{ kind: 'hold', name: lane.name, dir: lane.dir, gait, until: { axis: lane.axis, past: lane.past } }],
    { start: { x: lane.start[0], y: lane.start[1] }, stop: (world) => world.monster!.state.mode !== 'sleep' });
  results.push({ chapter: lane.chapter, lane: lane.name, gait, heard: run.records.some((r) => r.mode !== 'sleep'), ...audibility(run.records) });
  console.log(JSON.stringify(results.at(-1)));
}
const crossing = (gait: Gait) => STONES_ROUTE.map((step) => step.kind === 'hold' && step.name === 'sneak across the grate' ? { ...step, gait } : step) as Step[];
for (const gait of ['sneak', 'walk'] as Gait[]) {
  const run = await playScenario(openingChapter(3), crossing(gait), { lenient: true });
  const start = run.legs.find((leg) => leg.name === 'sneak across the grate')!.tick, end = run.legs.find((leg) => leg.name === 'walk past its bed to the exit')?.tick ?? run.records.length;
  const heard = run.records.filter((r) => r.tick >= start && r.tick < end && r.playerEarRms > r.heardThreshold);
  results.push({ chapter: 3, lane: 'iron grate under the bay, creature up in the bay', gait, heard: heard.length > 0, heardTicks: heard.map((r) => r.tick),
    maxAlert: Math.max(...run.records.map((r) => r.alert ?? 0)), huntEntries: run.huntEntries, catches: run.catches, completed: run.completed });
  console.log(JSON.stringify(results.at(-1)));
}
const out = process.argv.slice(2).find((arg) => arg.startsWith('--out='))?.slice(6);
const report = { schemaVersion: 1, recordedAt: new Date().toISOString(), levelHashes: { 2: await hashJson(openingChapter(2)), 3: await hashJson(openingChapter(3)) }, results };
if (out) await writeFile(out, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
