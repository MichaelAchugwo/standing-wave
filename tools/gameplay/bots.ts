import type { MaterialMap } from '../../src/content/schema';
import { SeededRng } from '../../src/core/rng';
import { normalizeMovement, type GameCommand } from '../../src/core/commands';
import { circleFits } from '../../src/world/collision';
import { PLAYER } from '../../src/game/player';

export const BOT_PROTOCOL = Object.freeze({ version: 1, seed: 0x5245434b, trials: 100, timeoutTicks: 1800, clapTicks: 60,
  policy: 'Shortest static clearance-aware route to exit; seeded BFS tie order; run continuously, clap at tick 0 and every 60 ticks, interact on reaching exit. No monster observation or deliberate waiting.',
  frozen: 'No commands for 1800 ticks. Entry baseline plus a separate world-pulse challenge at a legal shared-space position; the challenge is diagnostic, not an authored ambient mechanism.' });
export function botCorpus() {
  const rng = new SeededRng(BOT_PROTOCOL.seed);
  return Array.from({ length: BOT_PROTOCOL.trials }, (_, index) => ({ index, routeSeed: rng.nextUint32(), monsterSeed: rng.nextUint32() }));
}
type Point = { x: number; y: number };

/** Generic test driver sees static geometry, own pose and an exit only.
 * It cannot chase a monster or wait for a privileged behavior transition. */
export class RecklessBot {
  readonly route: Point[];
  private cursor = 0;
  constructor(map: MaterialMap, spawn: Point, private readonly exit: Point & { radius: number }, seed: number) {
    const { width, height, cellSizeMeters: size } = map, rng = new SeededRng(seed);
    const center = (cell: number) => ({ x: (cell % width + 0.5) * size, y: (Math.floor(cell / width) + 0.5) * size });
    const cell = (p: Point) => Math.floor(p.y / size) * width + Math.floor(p.x / size);
    const start = cell(spawn), target = cell(exit), parent = new Int32Array(width * height).fill(-1);
    const open = Array.from(parent, (_, i) => { const p = center(i); return circleFits(map, p.x, p.y, PLAYER.radius); });
    if (!open[start] || !open[target]) throw new Error('Bot start/exit has no body clearance.');
    const queue = [start]; parent[start] = start;
    for (let head = 0; head < queue.length && parent[target] === -1; head++) {
      const at = queue[head]!, x = at % width, y = Math.floor(at / width);
      const neighbors = [x > 0 ? at - 1 : -1, x + 1 < width ? at + 1 : -1, y > 0 ? at - width : -1, y + 1 < height ? at + width : -1];
      for (let i = neighbors.length - 1; i > 0; i--) { const j = rng.int(0, i + 1); [neighbors[i], neighbors[j]] = [neighbors[j]!, neighbors[i]!]; }
      for (const next of neighbors) if (next >= 0 && open[next] && parent[next] === -1) { parent[next] = at; queue.push(next); }
    }
    if (parent[target] === -1) throw new Error('Bot exit is unreachable.');
    const path = [target]; while (path[path.length - 1] !== start) path.push(parent[path[path.length - 1]!]!);
    path.reverse(); this.route = [];
    for (let i = 1; i < path.length; i++) if (i === path.length - 1 || path[i]! - path[i - 1]! !== path[i + 1]! - path[i]!) this.route.push(center(path[i]!));
  }
  commands(tick: number, pose: Point): GameCommand[] {
    const commands: GameCommand[] = [{ kind: 'run', held: true }, { kind: 'sneak', held: false }];
    if (tick % BOT_PROTOCOL.clapTicks === 0) commands.push({ kind: 'clap' });
    if (Math.hypot(pose.x - this.exit.x, pose.y - this.exit.y) <= this.exit.radius) return [...commands, { kind: 'interact' }];
    while (this.cursor < this.route.length - 1 && Math.hypot(pose.x - this.route[this.cursor]!.x, pose.y - this.route[this.cursor]!.y) <= PLAYER.run / 60) this.cursor++;
    const target = this.route[this.cursor] ?? this.exit;
    const dx = target.x - pose.x, dy = target.y - pose.y, distance = Math.hypot(dx, dy);
    return [...commands, normalizeMovement(distance ? dx / distance : 0, distance ? dy / distance : 0)];
  }
}
