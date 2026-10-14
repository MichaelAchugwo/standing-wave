import { expect, it } from 'vitest';
import { SoundDoors } from '../../src/world/sound-doors';
import { GlassMechanisms } from '../../src/world/glass';
import { mechanismMap } from '../../src/world/room-tick';
import type { SensorBlock } from '../../src/acoustics/sensors';
import { bellRoom } from '../../src/game/bell-room';
import { bellRoomData } from '../../src/game/bell-room';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { PlayerSimulation } from '../../src/game/player';
import { restoreRoomCheckpoint, type RoomCheckpoint } from '../../src/game/checkpoint';

const block = (step: number, pressure: number): SensorBlock => ({ firstStep: step, count: 14, sensorCount: 1, pressure: new Float32Array(14).fill(pressure) });
it('latches from sustained total pressure, keeps measuring ring-down and restores an open quiet door', async () => {
  const f = bellRoom(), definitions = [{ ...f.doors[0]!, averagingSteps: 1, requiredSteps: 28 }];
  const doors = new SoundDoors(definitions, f.map, f.halo), opened: number[][] = [];
  const backend = { stepIndex: 14, async openCells(cells: readonly number[]) { opened.push([...cells]); } };
  const cancelled = { ...block(1, 0), attribution: { components: 3 as const, pressure: Float32Array.from({ length: 42 }, (_, i) => i % 3 === 0 ? 1 : i % 3 === 1 ? -1 : 0) } };
  await doors.advance(cancelled, 0, backend); expect(opened).toEqual([]);
  for (let step = 15; step < 57; step += 14) { backend.stepIndex = step + 13; await doors.advance(block(step, 0.02), 0, backend); }
  expect(opened).toEqual([definitions[0]!.cells]); const energy = doors.snapshot().doors[0]!.energy;
  backend.stepIndex = 70; await doors.advance(block(57, 0), 0, backend);
  expect(doors.snapshot().doors[0]!.energy).toBeLessThan(energy / 1000);
  const restored = SoundDoors.restore(doors.snapshot(), definitions, f.map, f.halo, 70);
  expect(restored.snapshot()).toEqual(doors.snapshot()); expect(restored.collisionMap()).toEqual(doors.collisionMap());
  expect(restored.openedCells).toEqual(definitions[0]!.cells);
  const invalid = structuredClone(doors.snapshot()); invalid.doors[0]!.openedAt = null;
  expect(() => SoundDoors.restore(invalid, definitions, f.map, f.halo, 70)).toThrow();
});

it('does not expose a pending or failed door transaction and rejects malformed input before mutation', async () => {
  const f = bellRoom(), defs = [{ ...f.doors[0]!, averagingSteps: 1, requiredSteps: 1 }], doors = new SoundDoors(defs, f.map, f.halo);
  const initial = doors.snapshot(); let reject!: (error: Error) => void;
  const backend = { stepIndex: 14, openCells: () => new Promise<void>((_resolve, fail) => { reject = fail; }) };
  const invalid = block(1, 0.02); invalid.pressure[13] = NaN;
  await expect(doors.advance(invalid, 0, backend)).rejects.toThrow(); expect(doors.snapshot()).toEqual(initial);
  const pending = doors.advance(block(1, 0.02), 0, backend);
  expect(() => doors.snapshot()).toThrow(/incomplete/); expect(() => doors.openedCells).toThrow(/incomplete/);
  reject(new Error('lost device')); await expect(pending).rejects.toThrow('lost device');
  expect(() => doors.collisionMap()).toThrow(/failed/);
  for (const def of [{ ...defs[0], pitch: 0.04 }, { ...defs[0], sensorCell: defs[0]!.cells[0] }, { ...defs[0], sensorCell: 0 }, { ...defs[0], cells: [0] }]) expect(() => new SoundDoors([def], f.map, f.halo)).toThrow();
});

it('composes opened glass and doors without reclosing either geometry', async () => {
  const f = bellRoom(), materials = [...f.map.materials], walkable = [...f.map.walkable], cell = 15 * f.width + 35;
  materials[cell] = 6; walkable[cell] = false; const map = { ...f.map, materials, walkable };
  const glass = new GlassMechanisms([{ id: 'glass', cells: [cell], sensorCell: cell, thresholdRms: 0.001, averagingSteps: 1, requiredSteps: 1 }], map, f.halo);
  const doors = new SoundDoors([{ ...f.doors[0], averagingSteps: 1, requiredSteps: 1 }], map, f.halo);
  const backend = { stepIndex: 14, async openCells() {} };
  await glass.advance(block(1, 0.02), 0, backend);
  expect(mechanismMap(glass, doors)!.materials[cell]).toBe(0);
  expect(mechanismMap(glass, doors)!.materials[f.doors[0]!.cells[0]!]).toBe(1);
  await doors.advance(block(1, 0.02), 0, backend);
  const combined = mechanismMap(glass, doors)!;
  for (const opened of [cell, ...f.doors[0]!.cells]) { expect(combined.materials[opened]).toBe(0); expect(combined.walkable[opened]).toBe(true); }
  expect(map.materials[cell]).toBe(6);
});

it('binds version-4 checkpoints to door state and matching field geometry', () => {
  const f = bellRoom(), config = { width: f.width, height: f.height, halo: f.halo, components: 3 as const };
  const room = { exit: bellRoomData.exit }, level = { ...f, config, room, hash: 'a'.repeat(64) };
  const checkpoint: RoomCheckpoint = { version: 4, levelHash: level.hash, acoustic: new CpuAcoustics(config, f.materials).snapshot(),
    player: new PlayerSimulation(f.map, bellRoomData.spawn, f.floors, room).snapshot(), doors: new SoundDoors(f.doors, f.map, f.halo).snapshot(), rattleEnergy: 0 };
  const restored = restoreRoomCheckpoint(checkpoint, level);
  expect(restored.doors!.snapshot()).toEqual(checkpoint.doors);
  for (const corrupt of [(c: RoomCheckpoint) => { c.version = 1; }, (c: RoomCheckpoint) => { delete c.doors; },
    (c: RoomCheckpoint) => { c.acoustic.materials[f.doors[0]!.cells[0]!] = 0; }, (c: RoomCheckpoint) => { c.doors!.expected += 14; }]) {
    const invalid = structuredClone(checkpoint); corrupt(invalid); expect(() => restoreRoomCheckpoint(invalid, level)).toThrow();
  }
  checkpoint.doors!.definitions[0]!.cells.length = 0;
  expect(restored.doors!.snapshot().definitions[0]!.cells).toEqual(f.doors[0]!.cells);
});
