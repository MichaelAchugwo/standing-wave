import { writeFile } from 'node:fs/promises';
import { ACOUSTICS } from '../../src/acoustics/config';
import { parseChapter } from '../../src/game/campaign';
import { PLAYER } from '../../src/game/player';
import { MONSTER_BODY } from '../../src/world/encounter';
import { circleFits } from '../../src/world/collision';
import { openingChapter } from './opening-layout';

/** Static loophole check for chapters 2 and 3. For every position the creature's
 * body can occupy (half-cell lattice, connected to its home), treat it as a solid
 * disc and ask whether the player can still reach the exit's interaction zone from
 * the spawn (quarter-cell lattice; every step's midpoint must fit). Chapter 2 closes
 * the gallery, the intended sneaked route, so any route found is a short-lane leak.
 * Chapter 3 skips positions north of `--min-creature-y` (the creature lured up into
 * the hall, where an open corridor is intended). Geometry only: no sound or timing,
 * so it says where the body can block, not whether the creature will be there.
 * Positions are cells. */
const args = process.argv.slice(2), option = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const chapter = Number(option('chapter')), out = option('out'), minY = Number(option('min-creature-y') ?? 52);
if (![2, 3].includes(chapter) || !out) throw Error('Usage: opening-reach.ts --chapter=2|3 [--min-creature-y=52] --out=unused.json');
const world = parseChapter(openingChapter(chapter as 2 | 3)), map = world.map, cs = ACOUSTICS.cellSize;
const home = world.monster!.home, exit = world.roomData.exit, spawn = world.roomData.spawn;
const toCells = (m: number) => m / cs - 0.5, toMetres = (c: number) => (c + 0.5) * cs;
const closed = (x: number, y: number) => chapter === 2 && toCells(x) >= 60.5 && toCells(y) <= 21;

const half = 0.5, key = (i: number, j: number) => `${i},${j}`, creature: [number, number][] = [];
const start: [number, number] = [Math.round(toCells(home.x) / half), Math.round(toCells(home.y) / half)], seen = new Set([key(...start)]);
creature.push(start);
for (let head = 0; head < creature.length; head++) {
  const [i, j] = creature[head]!;
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const a = i + di, b = j + dj;
    if (!seen.has(key(a, b)) && circleFits(map, toMetres(a * half), toMetres(b * half), MONSTER_BODY.radius)) { seen.add(key(a, b)); creature.push([a, b]); }
  }
}

const step = cs / 4, nx = Math.ceil(map.width * cs / step), ny = Math.ceil(map.height * cs / step);
function exitReachable(body: { x: number; y: number }) {
  const visited = new Uint8Array(nx * ny), queue: number[] = [];
  const fits = (x: number, y: number) => circleFits(map, x, y, PLAYER.radius) && !closed(x, y) && Math.hypot(x - body.x, y - body.y) >= MONSTER_BODY.radius + PLAYER.radius;
  const first = Math.round(spawn.y / step) * nx + Math.round(spawn.x / step); visited[first] = 1; queue.push(first);
  for (let head = 0; head < queue.length; head++) {
    const node = queue[head]!, i = node % nx, j = (node - i) / nx, x = i * step, y = j * step;
    if (Math.hypot(x - exit.x, y - exit.y) <= exit.radius) return true;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      const a = i + di, b = j + dj, next = b * nx + a;
      if (a < 0 || b < 0 || a >= nx || b >= ny || visited[next]) continue;
      const X = a * step, Y = b * step;
      if (!fits(X, Y) || !fits((x + X) / 2, (y + Y) / 2)) continue;
      visited[next] = 1; queue.push(next);
    }
  }
  return false;
}

const leaks: [number, number][] = []; let checked = 0;
for (const [i, j] of creature) {
  const x = i * half, y = j * half;
  if (chapter === 3 && y < minY) continue;
  checked++;
  if (exitReachable({ x: toMetres(x), y: toMetres(y) })) leaks.push([x, y]);
}
const report = { chapter, scope: 'Static geometry only; development evidence.', exit: { x: toCells(exit.x), y: toCells(exit.y) }, creaturePositions: creature.length,
  checked, ...(chapter === 3 ? { minCreatureY: minY } : { galleryClosed: true }), leaks: leaks.length, leakPositions: leaks };
await writeFile(out, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify({ ...report, leakPositions: leaks.slice(0, 10) }));
