import { describe, expect, it } from 'vitest';
import { PlayerSimulation, STONE_REACH, type PlayerCommand } from '../../src/game/player';
import { ACOUSTICS } from '../../src/acoustics/config';
import { AcousticTicks } from '../../src/acoustics/tick';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import type { SourceIncrement } from '../../src/acoustics/cpu/solver';
import { chapterPlayerRoom, loadChapter, parseChapter } from '../../src/game/campaign';
import { restoreRoomCheckpoint, type RoomCheckpoint } from '../../src/game/checkpoint';
import { MonsterBody } from '../../src/world/encounter';
import { hashJson } from '../../src/core/hash';
import chapter3 from '../../src/content/chapters/chapter-3.json';

const size = ACOUSTICS.cellSize;
function open() {
  const width = 64, height = 40;
  return { width, height, cellSizeMeters: size, materials: Array<number>(width * height).fill(0), walkable: Array<boolean>(width * height).fill(true) };
}
function silent() {
  const backend = { stepIndex: 0, async advance(steps: readonly (readonly SourceIncrement[])[]) {
    const firstStep = this.stepIndex + 1; this.stepIndex += steps.length;
    return { firstStep, count: steps.length, sensorCount: 1, pressure: new Float32Array(steps.length) };
  } };
  return new AcousticTicks(backend, 1);
}
const room = { carriedStone: true, groundStones: [{ x: 1.5, y: 1 }, { x: 3, y: 2 }] };
const step = async (player: PlayerSimulation, ticks: AcousticTicks, commands: PlayerCommand[], idle = 0) => {
  await player.advance(ticks, commands);
  for (let i = 0; i < idle; i++) await player.advance(ticks, []);
};
const aim = (x: number, y: number) => ({ x, y });

describe('loose stones on the floor', () => {
  it('are absent from every room that does not author them', () => {
    expect('groundStones' in new PlayerSimulation(open(), { x: 1, y: 1 }, undefined, { carriedStone: true }).snapshot()).toBe(false);
    for (const n of [1, 2]) expect('groundStones' in new PlayerSimulation(loadChapter(n).map, loadChapter(n).roomData.spawn, loadChapter(n).floors, chapterPlayerRoom(loadChapter(n))).snapshot()).toBe(false);
  });

  it('are picked up with the ordinary interact only within reach and only with empty hands', async () => {
    const ticks = silent(), player = new PlayerSimulation(open(), { x: 1, y: 1 }, undefined, room);
    expect(player.snapshot().groundStones).toEqual(room.groundStones);
    await step(player, ticks, [{ kind: 'interact' }]);
    expect(player.snapshot().groundStones).toHaveLength(2); // carrying already
    await step(player, ticks, [{ kind: 'throw', phase: 'hold', aim: aim(1, 2.5) }, { kind: 'throw', phase: 'release', aim: aim(1, 2.5) }], 30);
    expect(player.snapshot().carrying).toBe(false); expect(player.snapshot().stone!.remaining).toBe(0);
    // The landed stone (1.5 m away) is out of reach; the loose one 0.5 m away is not.
    await step(player, ticks, [{ kind: 'interact' }]);
    expect(player.snapshot().carrying).toBe(true); expect(player.snapshot().groundStones).toEqual([{ x: 3, y: 2 }]);
    expect(STONE_REACH).toBe(0.6);
  });

  it('keep a landed stone on the floor when another is thrown, one flight at a time', async () => {
    const ticks = silent(), player = new PlayerSimulation(open(), { x: 1, y: 1 }, undefined, room);
    await step(player, ticks, [{ kind: 'throw', phase: 'hold', aim: aim(3, 1) }, { kind: 'throw', phase: 'release', aim: aim(3, 1) }], 30);
    await step(player, ticks, [{ kind: 'interact' }]); // the loose stone at (1.5, 1)
    expect(player.snapshot().carrying).toBe(true);
    await step(player, ticks, [{ kind: 'throw', phase: 'hold', aim: aim(1, 3) }, { kind: 'throw', phase: 'release', aim: aim(1, 3) }]);
    expect(player.snapshot().stone!.remaining).toBeGreaterThan(0);
    const [authored, landed] = player.snapshot().groundStones!;
    expect(authored).toEqual({ x: 3, y: 2 }); expect(landed!.x).toBeCloseTo(3, 12); expect(landed!.y).toBe(1);
    expect(player.snapshot().groundStones).toHaveLength(2);
    // While that stone flies, a third pickup cannot launch until it lands.
    const third = new PlayerSimulation(open(), { x: 1, y: 1 }, undefined, { carriedStone: true, groundStones: [{ x: 1.2, y: 1 }] }), own = silent();
    await step(third, own, [{ kind: 'throw', phase: 'hold', aim: aim(4, 1) }, { kind: 'throw', phase: 'release', aim: aim(4, 1) }, { kind: 'interact' }]);
    expect(third.snapshot().carrying).toBe(true); expect(third.snapshot().stone!.remaining).toBeGreaterThan(0);
    await step(third, own, [{ kind: 'throw', phase: 'hold', aim: aim(1, 3) }, { kind: 'throw', phase: 'release', aim: aim(1, 3) }]);
    expect(third.snapshot().carrying).toBe(true); expect(third.snapshot().throwHeld).toBe(false);
    expect(third.snapshot().impacts).toBe(0);
  });

  it('restore only a state whose stones match the room', async () => {
    const ticks = silent(), map = open(), floors = new Uint8Array(map.width * map.height), player = new PlayerSimulation(map, { x: 1, y: 1 }, floors, room);
    await step(player, ticks, [{ kind: 'throw', phase: 'hold', aim: aim(1, 2) }, { kind: 'throw', phase: 'release', aim: aim(1, 2) }, { kind: 'interact' }], 3);
    const saved = player.snapshot();
    expect(saved.carrying).toBe(true); expect(saved.stone).not.toBeNull(); expect(saved.groundStones).toHaveLength(1);
    expect(PlayerSimulation.restore(saved, map, floors, room).snapshot()).toEqual(saved);
    const { groundStones, ...missing } = saved;
    expect(groundStones).toHaveLength(1);
    expect(() => PlayerSimulation.restore(missing, map, floors, room)).toThrow();
    expect(() => PlayerSimulation.restore(saved, map, floors, { carriedStone: true })).toThrow();
    expect(() => PlayerSimulation.restore({ ...saved, groundStones: [] }, map, floors, room)).toThrow(/stones differ/);
    expect(() => PlayerSimulation.restore({ ...saved, groundStones: [...saved.groundStones!, { x: 2, y: 2 }] }, map, floors, room)).toThrow(/stones differ/);
    expect(() => PlayerSimulation.restore({ ...saved, groundStones: [{ x: -1, y: 1 }] }, map, floors, room)).toThrow(/outside/);
    // Without authored floor stones the old rule stands: nothing in hand while a stone is out.
    expect(() => PlayerSimulation.restore(missing, map, floors, { carriedStone: true })).toThrow(/item state/);
    expect(() => new PlayerSimulation(map, { x: 1, y: 1 }, floors, { groundStones: [] })).toThrow();
    expect(() => new PlayerSimulation(map, { x: 1, y: 1 }, floors, { handBell: true, groundStones: [{ x: 2, y: 1 }] })).toThrow();
  });

  it('are authored by chapter three and validated by the chapter loader', async () => {
    const c = loadChapter(3);
    expect(c.groundStones.map((p) => ({ x: p.x / size - 0.5, y: p.y / size - 0.5 }))).toEqual([{ x: 50, y: 58 }, { x: 46, y: 52 }]);
    expect(chapterPlayerRoom(c).groundStones).toEqual(c.groundStones);
    const variant = (groundStones: unknown) => parseChapter({ ...structuredClone(chapter3), groundStones });
    expect(() => variant([])).toThrow(/one to four/);
    expect(() => variant([{ x: 50, y: 58 }, { x: 50, y: 58 }])).toThrow(/distinct/);
    expect(() => variant([{ x: 9, y: 58 }])).toThrow(/open floor/); // stone wall
    expect(() => variant([{ x: 11, y: 21 }])).toThrow(/clearance/); // corner, no room to stand
    expect(() => variant(Array.from({ length: 5 }, (_, i) => ({ x: 20 + 4 * i, y: 40 })))).toThrow(/one to four/);
    expect(() => variant([{ x: 50.5, y: 58 }])).toThrow();
    // A coherent world checkpoint carries the floor stones with the player.
    const config = { width: c.width, height: c.height, halo: c.halo, components: 3 as const };
    const level = { hash: await hashJson(c.content), config, map: c.map, floors: c.floors, room: chapterPlayerRoom(c), monster: c.monster! };
    const checkpoint: RoomCheckpoint = { version: 2, levelHash: level.hash, acoustic: new CpuAcoustics(config, c.materials).snapshot(), player: new PlayerSimulation(c.map, c.roomData.spawn, c.floors, level.room).snapshot(),
      monster: new MonsterBody(c.map, c.monster!, c.floors).snapshot(), rattleEnergy: 0 };
    expect(restoreRoomCheckpoint(checkpoint, level).player.snapshot().groundStones).toHaveLength(2);
    expect(() => restoreRoomCheckpoint(checkpoint, { ...level, room: { carriedStone: true, exit: c.roomData.exit } })).toThrow();
  });
});
