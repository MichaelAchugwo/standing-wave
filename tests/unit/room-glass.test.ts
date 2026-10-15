import { expect, it } from 'vitest';
import { ACOUSTICS } from '../../src/acoustics/config';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks } from '../../src/acoustics/tick';
import { PlayerSimulation } from '../../src/game/player';
import { restoreRoomCheckpoint, type RoomCheckpoint } from '../../src/game/checkpoint';
import { GlassMechanisms } from '../../src/world/glass';
import { MonsterBody } from '../../src/world/encounter';
import { advanceRoomTick } from '../../src/world/room-tick';

function fixture(withMonster: boolean) {
  const width = 40, height = 32, halo = 4, materials = new Uint8Array(width * height);
  for (let y = 4; y < 28; y++) materials[y * width + 20] = y >= 12 && y <= 20 ? 6 : 1;
  const map = { width, height, cellSizeMeters: ACOUSTICS.cellSize, materials: [...materials],
    walkable: Array.from(materials, (id, i) => id === 0 && i % width >= halo && i % width < width - halo && Math.floor(i / width) >= halo && Math.floor(i / width) < height - halo) };
  const definitions = [{ id: 'pane', cells: Array.from({ length: 9 }, (_, i) => (12 + i) * width + 20), sensorCell: 16 * width + 20, thresholdRms: 0.0005, averagingSteps: 28, requiredSteps: 42 }];
  const config = { width, height, halo, components: 3 as const }, floors = new Uint8Array(materials.length);
  const definition = withMonster ? { home: { x: 2.25, y: 1.29, heading: Math.PI }, seed: 93 } : undefined;
  const level = { hash: 'a'.repeat(64), config, floors, map, room: { carriedStone: true }, ...(definition ? { monster: definition } : {}), glass: definitions };
  const player = new PlayerSimulation(map, { x: 12.5 * ACOUSTICS.cellSize, y: 16.5 * ACOUSTICS.cellSize }, floors, level.room);
  const monster = definition ? new MonsterBody(map, definition, floors) : undefined, glass = new GlassMechanisms(definitions, map, halo);
  const cpu = new CpuAcoustics(config, materials);
  const ears = (p: { x: number; y: number }) => [{ x: (p.x - 0.12) / ACOUSTICS.cellSize, y: p.y / ACOUSTICS.cellSize }, { x: (p.x + 0.12) / ACOUSTICS.cellSize, y: p.y / ACOUSTICS.cellSize }, { x: 15, y: 16 }];
  const sensors = [...ears(player.snapshot()), ...(monster?.ears() ?? []), ...glass.sensors];
  const backend = new CpuAcousticBackend(cpu, sensors), ticks = new AcousticTicks(backend, sensors.length);
  return { level, cpu, backend, ticks, ears, state: { player, monster, glass } };
}

it.each([false, true])('restores the whole glass world with creature=%s during exposure and after opening', async (withMonster) => {
  const a = fixture(withMonster); let state = a.state;
  let b: ReturnType<typeof fixture> | undefined, other = state;
  let events = 0;
  for (let tick = 0; tick < 100; tick++) {
    const commands = tick ? [] : [{ kind: 'move' as const, x: 1, y: 0 }, { kind: 'hum' as const, held: true, pitch: 0.35 }];
    const result = await advanceRoomTick(state, a.ticks, a.backend, commands, a.ears, a.level);
    state = { ...result, glass: result.glass! }; events += result.openings.length;
    if (b) {
      const replay = await advanceRoomTick(other, b.ticks, b.backend, commands, b.ears, b.level);
      other = { ...replay, glass: replay.glass! };
      expect(replay.samples).toEqual(result.samples); expect(replay.openings).toEqual(result.openings);
      expect(other.player.snapshot()).toEqual(state.player.snapshot()); expect(other.monster?.snapshot()).toEqual(state.monster?.snapshot());
      expect(other.glass.snapshot()).toEqual(state.glass.snapshot());
      if (tick === 49 || tick === 99) expect(b.cpu.snapshot()).toEqual(a.cpu.snapshot());
    }
    if (tick === 4 || tick === 49) {
      const checkpoint: RoomCheckpoint = { version: 3, levelHash: a.level.hash, acoustic: a.cpu.snapshot(), player: state.player.snapshot(), rattleEnergy: 0,
        ...(state.monster ? { monster: state.monster.snapshot() } : {}), glass: state.glass.snapshot() };
      expect(checkpoint.glass!.panes[0]!.brokenAt === null).toBe(tick === 4);
      if (tick === 4) expect(checkpoint.glass!.panes[0]!.aboveSteps).toBeGreaterThan(0);
      const restored = restoreRoomCheckpoint(checkpoint, a.level);
      expect(restored.map.materials).toEqual([...restored.acoustic.materials]);
      b = fixture(withMonster); b.cpu = CpuAcoustics.restore(restored.acoustic);
      other = { player: restored.player, monster: restored.monster, glass: restored.glass! };
      const sensors = [...b.ears(other.player.snapshot()), ...(other.monster?.ears() ?? []), ...other.glass.sensors];
      b.backend = new CpuAcousticBackend(b.cpu, sensors); b.ticks = new AcousticTicks(b.backend, sensors.length);
      // Reject forged geometry or missing mechanisms before returning a world.
      const wrongMap = structuredClone(checkpoint); wrongMap.acoustic.materials[12 * 40 + 20] = tick === 4 ? 0 : 6;
      expect(() => restoreRoomCheckpoint(wrongMap, a.level)).toThrow(/geometry/);
      const missing = structuredClone(checkpoint); delete missing.glass;
      expect(() => restoreRoomCheckpoint(missing, a.level)).toThrow(/mechanisms/);
      const legacy = structuredClone(checkpoint); legacy.version = withMonster ? 2 : 1;
      expect(() => restoreRoomCheckpoint(legacy, a.level)).toThrow(/mechanisms/);
      const wrongClock = structuredClone(checkpoint); wrongClock.glass!.expected += 14;
      expect(() => restoreRoomCheckpoint(wrongClock, a.level)).toThrow(/clock/);
      checkpoint.glass!.panes[0]!.energy = 999;
      expect(other.glass.snapshot().panes[0]!.energy).not.toBe(999);
    }
  }
  expect(events).toBe(1); expect(a.cpu.stepIndex).toBe(1400);
}, 30000);
