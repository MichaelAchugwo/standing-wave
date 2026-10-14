import { describe, expect, it } from 'vitest';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks } from '../../src/acoustics/tick';
import { PlayerSimulation, type PlayerCommand } from '../../src/game/player';
import { freshHandBell, clearBellReach, prepareHandBellCommands } from '../../src/game/hand-bell';
import { restoreRoomCheckpoint, type RoomCheckpoint } from '../../src/game/checkpoint';
import { advanceRoomTick } from '../../src/world/room-tick';
import { listeningRoom, roomSensors } from '../../src/game/listening-room';
import { handBellRoomData } from '../../src/game/hand-bell-room';
import { GlassMechanisms } from '../../src/world/glass';
import { hashJson } from '../../src/core/hash';

async function setup(saved?: RoomCheckpoint) {
  const world = listeningRoom(), config = { width: world.width, height: world.height, halo: world.halo, components: 3 as const, debug: false };
  const level = { ...world, config, sourceCells: world.ambient.cells, hash: await hashJson(handBellRoomData), room: { handBell: true, carriedStone: false, exit: handBellRoomData.exit } };
  const checkpoint: RoomCheckpoint = saved ?? { version: 6, levelHash: level.hash, acoustic: new CpuAcoustics(config, world.materials).snapshot(), player: new PlayerSimulation(world.map, handBellRoomData.spawn, world.floors, level.room).snapshot(), bell: freshHandBell(), glass: new GlassMechanisms(world.glass, world.map, world.halo).snapshot(), rattleEnergy: 0 };
  const restored = restoreRoomCheckpoint(checkpoint, level), cpu = CpuAcoustics.restore(restored.acoustic);
  const rattle = restored.rattle;
  const sensors = [...roomSensors(restored.player.snapshot()), ...restored.glass!.sensors];
  const backend = new CpuAcousticBackend(cpu, sensors), ticks = new AcousticTicks(backend, sensors.length);
  let state = { player: restored.player, monster: restored.monster, glass: restored.glass, bell: restored.bell };
  const geometry = { ...level, sourceCells: world.ambient.cells };
  return { level, cpu, backend, ticks, get state() { return state; },
    async advance(commands: PlayerCommand[] = []) { const result = await advanceRoomTick(state, ticks, backend, commands, roomSensors, geometry); state = result; rattle.update(result.samples.pressure, result.samples.sensorCount, 2); return result; },
    save(): RoomCheckpoint { return { version: 6, levelHash: level.hash, acoustic: cpu.snapshot(), player: state.player.snapshot(), bell: state.bell!, glass: state.glass!.snapshot(), rattleEnergy: rattle.energy }; },
  };
}
const aim = { x: 1.5, y: 3.4 }, hold: PlayerCommand = { kind: 'throw', phase: 'hold', aim }, release: PlayerCommand = { kind: 'throw', phase: 'release', aim };

describe('ordinary hand-bell world ownership', () => {
  it('cancels and rejects placement without consuming the carried item, then strikes only once on release', async () => {
    const a = await setup();
    await a.advance([release]); expect(a.state.bell?.placed).toBeNull();
    await a.advance([hold]); expect(a.state.bell?.held).toBe(true);
    await a.advance([{ kind: 'throw', phase: 'cancel' }, release]); expect(a.state.bell).toEqual(freshHandBell());
    await a.advance([hold, { kind: 'throw', phase: 'release', aim: { x: 1.5, y: 2.5 } }]); expect(a.state.bell).toEqual(freshHandBell());
    await a.advance([hold, release, release]);
    expect(a.state.bell?.placed?.step).toBe(56); expect(a.state.player.snapshot().pulses.filter((p) => p.kind === 'impact')).toHaveLength(1);
    expect(a.cpu.materials.some((id) => id === 2)).toBe(true); expect(a.state.player.snapshot().carrying).toBe(false);
    const bell = structuredClone(a.state.bell); await a.advance([hold, release]); expect(a.state.bell).toEqual(bell);
  });

  it('restores held input and a ringing complete world without duplicating its strike', async () => {
    const a = await setup(); await a.advance([hold]);
    const held = await setup(a.save()); expect(held.state.bell?.held).toBe(true);
    expect((await held.advance([release])).samples).toEqual((await a.advance([release])).samples);
    const saved = a.save(), b = await setup(saved);
    expect(saved.player.pulses.some((p) => p.kind === 'impact')).toBe(true);
    for (let tick = 0; tick < 25; tick++) expect((await b.advance()).samples).toEqual((await a.advance()).samples);
    expect(b.save()).toEqual(a.save()); expect(a.state.player.snapshot().pulses).toEqual([]);
    const c = await setup(a.save());
    for (let tick = 0; tick < 6; tick++) expect((await c.advance()).samples).toEqual((await a.advance()).samples);
    expect(c.save()).toEqual(a.save()); expect(a.cpu.state.p.some((v) => Math.abs(v) > 0.00001)).toBe(true);
    expect(a.save().rattleEnergy).toBeGreaterThan(0);
  });

  it('keeps ownership and actors unchanged if backend installation fails', async () => {
    const a = await setup(); await a.advance([hold]); const before = a.save();
    a.backend.insertMaterials = async () => { throw Error('synthetic installation failure'); };
    await expect(a.advance([release])).rejects.toThrow(/installation failure/); expect(a.save()).toEqual(before);
  });

  it('rejects hidden placement through a wall and corrupted complete-world geometry or ownership', async () => {
    const a = await setup(), map = structuredClone(a.level.map);
    // The destination is clear, but a blocked cell crosses the reach segment.
    (map.materials as number[])[32 * map.width + 25] = 1; (map.walkable as boolean[])[32 * map.width + 25] = false;
    expect(clearBellReach(map, { x: 1.5, y: 2.5 }, { x: 30, y: 32 })).toBe(false);
    const p = a.state.player.snapshot();
    const attempt = prepareHandBellCommands(freshHandBell(), [{ ...hold, aim: { x: 3, y: 2.5 } }, { ...release, aim: { x: 3, y: 2.5 } }], p, map, a.level.config, [{ ...p, radius: 0.18 }], []);
    expect(attempt.placement).toBeUndefined(); expect(attempt.state.placed).toBeNull();
    await a.advance([hold, release]); const saved = a.save();
    for (const mutate of [
      (s: RoomCheckpoint) => { s.bell!.held = true; },
      (s: RoomCheckpoint) => { s.bell!.placed!.step = s.acoustic.step; },
      (s: RoomCheckpoint) => { s.bell!.placed!.x++; },
      (s: RoomCheckpoint) => { s.acoustic.materials[s.bell!.placed!.y * map.width + s.bell!.placed!.x] = 0; },
      (s: RoomCheckpoint) => { s.version = 3; },
    ]) { const corrupt = structuredClone(saved); mutate(corrupt); expect(() => restoreRoomCheckpoint(corrupt, a.level)).toThrow(); }
    expect(() => restoreRoomCheckpoint(saved, { ...a.level, room: { carriedStone: false } })).toThrow();
    expect(() => restoreRoomCheckpoint(saved, { ...a.level, sourceCells: [saved.bell!.placed!.y * map.width + saved.bell!.placed!.x] })).toThrow(/world sources/);
  });
});
