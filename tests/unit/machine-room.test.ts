import { it, expect } from 'vitest';
import { machineRoom, machineRoomData as data, machineRoomSensors as ears } from '../../src/game/machine-room';
import { circleFits } from '../../src/world/collision';
import { PlayerSimulation, PLAYER } from '../../src/game/player';
import { MonsterBody, MONSTER_BODY, advanceEncounter } from '../../src/world/encounter';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks } from '../../src/acoustics/tick';
import { AmbientBackend } from '../../src/world/ambient';
import { restoreRoomCheckpoint, type RoomCheckpoint } from '../../src/game/checkpoint';
import { hashJson } from '../../src/core/hash';

it('protects the entrance while both bodies can reach the exit, and places the pump in solid metal', () => {
  const world = machineRoom(), { map, width, height } = world, size = map.cellSizeMeters;
  const index = (p: { x: number; y: number }) => Math.floor(p.y / size) * width + Math.floor(p.x / size);
  const reach = (radius: number, from: { x: number; y: number }) => {
    const queue = [index(from)], seen = new Set(queue);
    for (let i = 0; i < queue.length; i++) {
      const cell = queue[i]!, x = cell % width, y = Math.floor(cell / width);
      for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
        if (nx! < 0 || ny! < 0 || nx! >= width || ny! >= height) continue;
        const next = ny! * width + nx!;
        if (!seen.has(next) && circleFits(map, (nx! + 0.5) * size, (ny! + 0.5) * size, radius)) { seen.add(next); queue.push(next); }
      }
    }
    return seen;
  };
  expect(reach(PLAYER.radius, data.spawn).has(index(data.exit))).toBe(true);
  const monster = reach(MONSTER_BODY.radius, data.monster.home);
  expect(monster.has(index(data.spawn))).toBe(false); expect(monster.has(index(data.exit))).toBe(true);
  const source = data.worldSources[0]!; expect(map.materials[source.cell]).toBe(2); expect(map.walkable[source.cell]).toBe(false);
  expect(world.ambient.at(420).some((s) => s.component === 2 && s.value !== 0)).toBe(true);
});

it('restores the running pump phase, active cloak, live fields and moving listener as one world', async () => {
  const world = machineRoom(), config = { width: world.width, height: world.height, halo: world.halo, components: 3 as const, debug: false };
  const room = { cloak: data.cloak, exit: data.exit }, player = new PlayerSimulation(world.map, data.spawn, world.floors, room), monster = new MonsterBody(world.map, data.monster, world.floors);
  const cpu = new CpuAcoustics(config, world.materials), ticks = new AcousticTicks(new AmbientBackend(new CpuAcousticBackend(cpu, [...ears(data.spawn), ...monster.ears()]), world.ambient), 5);
  for (let tick = 0; tick < 40; tick++) await advanceEncounter(player, monster, ticks, tick ? [] : [{ kind: 'interact' }, { kind: 'move', x: 1, y: 0 }], ears);
  const level = { hash: await hashJson(data), config, map: world.map, floors: world.floors, room, monster: data.monster };
  const checkpoint: RoomCheckpoint = { version: 5, levelHash: level.hash, acoustic: cpu.snapshot(), player: player.snapshot(), monster: monster.snapshot(), rattleEnergy: 0 };
  expect(checkpoint.player.cloak!.remaining).toBeGreaterThan(0);
  expect(checkpoint.acoustic.state.p.slice(world.width * world.height * 2).some((p) => p !== 0)).toBe(true);
  const restored = restoreRoomCheckpoint(checkpoint, level), other = CpuAcoustics.restore(restored.acoustic);
  const otherTicks = new AcousticTicks(new AmbientBackend(new CpuAcousticBackend(other, [...ears(restored.player.snapshot()), ...restored.monster!.ears()]), machineRoom().ambient), 5);
  for (let tick = 0; tick < 50; tick++) {
    const a = await advanceEncounter(player, monster, ticks, [], ears), b = await advanceEncounter(restored.player, restored.monster!, otherTicks, [], ears);
    expect(b.samples).toEqual(a.samples); expect(b.caught).toBe(a.caught);
  }
  expect(restored.player.snapshot()).toEqual(player.snapshot()); expect(restored.monster!.snapshot()).toEqual(monster.snapshot()); expect(other.snapshot()).toEqual(cpu.snapshot());
}, 30000);
