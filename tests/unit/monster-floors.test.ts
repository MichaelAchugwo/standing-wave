import { describe, expect, it } from 'vitest';
import { ACOUSTICS } from '../../src/acoustics/config';
import { toneBurst } from '../../src/acoustics/sources';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks } from '../../src/acoustics/tick';
import { MonsterBody, MONSTER_BODY, advanceEncounter } from '../../src/world/encounter';
import { PlayerSimulation } from '../../src/game/player';
import { restoreRoomCheckpoint, type RoomCheckpoint } from '../../src/game/checkpoint';

function fixture(surface = 0) {
  const width = 64, height = 48, config = { width, height, halo: 4, components: 3 as const };
  const map = { width, height, cellSizeMeters: ACOUSTICS.cellSize, materials: Array<number>(width * height).fill(0), walkable: Array<boolean>(width * height).fill(true) };
  const floors = new Uint8Array(width * height).fill(surface);
  const definition = { home: { x: 26.6 * ACOUSTICS.cellSize, y: 24.5 * ACOUSTICS.cellSize, heading: 0 }, seed: 3917 };
  const snapshot = new MonsterBody(map, definition, floors).snapshot();
  // Start just before a planted foot. The production motor emits the pulse.
  snapshot.state.distance = MONSTER_BODY.stride - 0.001;
  snapshot.state.velocity.x = 2.6;
  const body = () => MonsterBody.restore(snapshot, map, definition, floors);
  return { map, floors, definition, snapshot, body, config };
}
const playerPosition = { x: 0.8, y: 0.8 };
function motorTick(body: MonsterBody) {
  const start = body.snapshot().state.step, tick = body.prepare();
  const rows = Array.from({ length: 14 }, () => tick.step(playerPosition));
  tick.finish({ firstStep: start + 1, count: 14, sensorCount: 5, pressure: new Float32Array(70), attribution: { components: 3, pressure: new Float32Array(210) } });
  return rows;
}
const ears = (p: { x: number; y: number }) => [{ x: p.x / ACOUSTICS.cellSize, y: p.y / ACOUSTICS.cellSize }, { x: p.x / ACOUSTICS.cellSize + 1, y: p.y / ACOUSTICS.cellSize }, { x: 20, y: 20 }];

describe('monster floor sources', () => {
  it.each([[0, 1], [1, 1], [2, 2], [3, 0.5], [4, 0.65], [5, 1.7], [6, 1.2]])('scales a planted foot on surface %i by %s without changing its timing or class', (surface, gain) => {
    const f = fixture(surface), body = f.body(), samples = toneBurst(9, 0.14, 0.009);
    const rows = motorTick(body), strike = 24 * f.map.width + 26;
    expect(rows.some((row) => row.sources.some((s) => s.value !== 0))).toBe(true);
    for (const [index, row] of rows.entries()) expect(row.sources).toEqual([{ cell: strike, component: 1, value: Math.fround(samples[index]! * gain) }]);
    expect(body.snapshot().state.pulses).toEqual([{ kind: 'foot', cell: strike, index: 14, delay: 0 }]);
    expect(Math.floor(body.snapshot().state.pose.x / ACOUSTICS.cellSize)).toBe(27);
  });
  it('keeps the strike surface after crossing into water and restoring a pending foot', () => {
    const f = fixture(5), strike = 24 * f.map.width + 26;
    f.floors[strike] = 2;
    const body = f.body(); motorTick(body);
    const saved = body.snapshot(), restored = MonsterBody.restore(saved, f.map, f.definition, f.floors);
    expect(f.floors[24 * f.map.width + 27]).toBe(5);
    f.floors.fill(3); // Neither live body may retain the caller's mutable map.
    const a = motorTick(body), b = motorTick(restored), samples = toneBurst(9, 0.14, 0.009);
    expect(b).toEqual(a); expect(restored.snapshot()).toEqual(body.snapshot());
    for (const [index, row] of a.entries()) expect(row.sources).toEqual([{ cell: strike, component: 1, value: Math.fround(samples[index + 14]! * 2) }]);
  });
  it('leaves non-foot voices unchanged by the floor', () => {
    const a = fixture(2), b = fixture(3);
    for (const f of [a, b]) {
      f.snapshot.state.distance = 0; f.snapshot.state.velocity.x = 0;
      f.snapshot.state.pulses = [{ kind: 'hunt', cell: 24 * f.map.width + 26, index: 10, delay: 0 }];
    }
    const metal = motorTick(a.body()), moss = motorTick(b.body());
    expect(metal).toEqual(moss);
    expect(metal.some((row) => row.sources.some((s) => s.value !== 0))).toBe(true);
  });
  it('rejects absent, malformed and unsupported floor maps in construction and restore', () => {
    const f = fixture();
    for (const floors of [undefined, [], new Uint8Array(1), new Uint8Array(f.floors.length).fill(7)] as unknown as Uint8Array[]) {
      expect(() => new MonsterBody(f.map, f.definition, floors)).toThrow(/floor/);
      expect(() => MonsterBody.restore(f.snapshot, f.map, f.definition, floors)).toThrow(/floor/);
      if (floors !== undefined) expect(() => PlayerSimulation.restore(new PlayerSimulation(f.map, playerPosition).snapshot(), f.map, floors)).toThrow(/floor/);
    }
  });
  it('restores the complete physical field with a metal foot still sounding over water', async () => {
    const f = fixture(5), strike = 24 * f.map.width + 26; f.floors[strike] = 2;
    const monster = f.body(), player = new PlayerSimulation(f.map, playerPosition, f.floors), cpu = new CpuAcoustics(f.config, new Uint8Array(f.map.materials));
    const ticks = new AcousticTicks(new CpuAcousticBackend(cpu, [...ears(playerPosition), ...monster.ears()]), 5);
    await advanceEncounter(player, monster, ticks, [], ears);
    const checkpoint: RoomCheckpoint = { version: 2, levelHash: 'a'.repeat(64), player: player.snapshot(), monster: monster.snapshot(), acoustic: cpu.snapshot(), rattleEnergy: 0 };
    expect(checkpoint.monster!.state.pulses.some((p) => p.kind === 'foot' && p.cell === strike && p.index > 0)).toBe(true);
    const restored = restoreRoomCheckpoint(checkpoint, { hash: checkpoint.levelHash, config: f.config, map: f.map, floors: f.floors, monster: f.definition, room: {} });
    const otherCpu = CpuAcoustics.restore(restored.acoustic), otherTicks = new AcousticTicks(new CpuAcousticBackend(otherCpu, [...ears(playerPosition), ...restored.monster!.ears()]), 5);
    for (let tick = 0; tick < 16; tick++) {
      const a = await advanceEncounter(player, monster, ticks, [], ears), b = await advanceEncounter(restored.player, restored.monster!, otherTicks, [], ears);
      expect(b).toEqual(a); expect(restored.monster!.snapshot()).toEqual(monster.snapshot());
    }
    expect(otherCpu.snapshot()).toEqual(cpu.snapshot()); expect(restored.player.snapshot()).toEqual(player.snapshot());
    expect(cpu.state.p.subarray(0, cpu.cellCount).every((v) => v === 0)).toBe(true);
    expect(cpu.state.p.subarray(cpu.cellCount, 2 * cpu.cellCount).some((v) => v !== 0)).toBe(true);
    expect(cpu.state.p.subarray(2 * cpu.cellCount).every((v) => v === 0)).toBe(true);
  });
});
