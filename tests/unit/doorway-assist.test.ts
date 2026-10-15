import { describe, expect, it } from 'vitest';
import { DOORWAY_ASSIST, PlayerSimulation, PLAYER } from '../../src/game/player';
import type { PlayerCommand } from '../../src/game/player';
import { ACOUSTICS } from '../../src/acoustics/config';
import { AcousticTicks } from '../../src/acoustics/tick';
import type { SourceIncrement } from '../../src/acoustics/cpu/solver';
import type { PlayerWorldTick } from '../../src/game/player';

const cs = ACOUSTICS.cellSize, width = 64, height = 64, wallRow = 30;
/** A stone wall across row 30 with a 9-cell (0.70 m) gap at columns 28-36,
 * matching the chapter-five narthex gaps; optionally no gap at all. */
function room(gap = true) {
  const materials = Array<number>(width * height).fill(0), walkable = Array<boolean>(width * height).fill(true);
  for (let x = 0; x < width; x++) if (!gap || x < 28 || x > 36) { materials[wallRow * width + x] = 1; walkable[wallRow * width + x] = false; }
  return { width, height, cellSizeMeters: cs, materials, walkable };
}
function ticks() {
  const backend = { stepIndex: 0, async advance(steps: readonly (readonly SourceIncrement[])[]) {
    const firstStep = this.stepIndex + 1; this.stepIndex += steps.length;
    return { firstStep, count: steps.length, sensorCount: 1, pressure: new Float32Array(steps.length) };
  } };
  return new AcousticTicks(backend, 1);
}
async function push(player: PlayerSimulation, command: PlayerCommand, count: number, world?: PlayerWorldTick) {
  const t = ticks(); (t as unknown as { backend: { stepIndex: number } }).backend.stepIndex = player.snapshot().step;
  let first = true;
  for (let i = 0; i < count; i++) { await player.advance(t, first ? [command] : [], undefined, world); first = false; }
}

describe('doorway assist', () => {
  // The gap admits a body centre in x ∈ [28·cs + r, 37·cs − r]; start just outside it.
  const gapLeft = 28 * cs + PLAYER.radius, below = (wallRow + 4) * cs;
  it('slides a straight push off a gap corner and through the opening', async () => {
    const start = { x: gapLeft - 0.12, y: below };
    const player = new PlayerSimulation(room(), start);
    await push(player, { kind: 'move', x: 0, y: -1 }, 60);
    const p = player.snapshot();
    expect(p.y).toBeLessThan(wallRow * cs - PLAYER.radius);
    expect(p.x).toBeGreaterThanOrEqual(gapLeft - 1e-9);
  });
  it('leaves a push against a solid wall, a wide miss or a diagonal unchanged', async () => {
    const solid = new PlayerSimulation(room(false), { x: gapLeft - 0.12, y: below });
    await push(solid, { kind: 'move', x: 0, y: -1 }, 40);
    expect(solid.snapshot().x).toBeCloseTo(gapLeft - 0.12, 12);
    const far = new PlayerSimulation(room(), { x: gapLeft - DOORWAY_ASSIST.reach - 0.1, y: below });
    await push(far, { kind: 'move', x: 0, y: -1 }, 40);
    expect(far.snapshot().x).toBeCloseTo(gapLeft - DOORWAY_ASSIST.reach - 0.1, 12);
    // A diagonal push keeps ordinary x-then-y wall sliding: x advances by the commanded component only.
    const diagonal = new PlayerSimulation(room(false), { x: 1.5, y: below }), d = Math.SQRT1_2;
    await push(diagonal, { kind: 'move', x: d, y: -d }, 40);
    const q = diagonal.snapshot();
    // Collision rejects a whole substep rather than clamping, so the body rests within one step of the wall.
    expect(q.y).toBeGreaterThanOrEqual(wallRow * cs + cs + PLAYER.radius); expect(q.y).toBeLessThan(wallRow * cs + cs + PLAYER.radius + PLAYER.walk / 840);
    expect(q.x).toBeCloseTo(1.5 + d * PLAYER.walk * 40 / 60, 6);
  });
  it('never slides around an actor body that blocks an open path', async () => {
    const start = { x: (28 + 4.5) * cs, y: below };
    const solid = { x: start.x, y: start.y - PLAYER.radius - 0.42 - 0.001, radius: 0.42 };
    const world: PlayerWorldTick = { beforeSubstep: () => ({ sources: [], sensors: [], solid }), completed: () => undefined };
    const player = new PlayerSimulation(room(), start);
    await push(player, { kind: 'move', x: 0, y: -1 }, 30, world);
    expect(player.snapshot().x).toBe(start.x);
  });
});
