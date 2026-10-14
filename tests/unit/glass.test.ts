import { expect, it } from 'vitest';
import { openedMaterials } from '../../src/acoustics/geometry';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks } from '../../src/acoustics/tick';
import { GlassMechanisms } from '../../src/world/glass';
import { PlayerSimulation } from '../../src/game/player';
import { ACOUSTICS } from '../../src/acoustics/config';
import type { SensorBlock } from '../../src/acoustics/sensors';

function fixture() {
  const width = 40, height = 32, materials = new Uint8Array(width * height), walkable = Array<boolean>(materials.length).fill(false);
  for (let y = 4; y < 28; y++) for (let x = 4; x < 36; x++) {
    materials[y * width + x] = x === 20 ? y >= 12 && y <= 20 ? 6 : 1 : 0;
    walkable[y * width + x] = x !== 20;
  }
  const cells = Array.from({ length: 9 }, (_, i) => (i + 12) * width + 20);
  const map = { width, height, cellSizeMeters: ACOUSTICS.cellSize, materials: [...materials], walkable };
  const definitions = [{ id: 'pane', cells, sensorCell: 16 * width + 20, thresholdRms: 0.0005, averagingSteps: 28, requiredSteps: 42 }];
  return { width, height, materials, map, cells, definitions };
}
const block = (firstStep: number, value: number): SensorBlock => ({ firstStep, count: 14, sensorCount: 1, pressure: new Float32Array(14).fill(value) });

it('opens glass and stone without resetting any live CPU field or changing time', () => {
  const f = fixture(), cpu = new CpuAcoustics({ width: f.width, height: f.height, halo: 4, components: 3 }, f.materials);
  for (let step = 0; step < 70; step++) cpu.advance([{ cell: 16 * f.width + 15, component: step % 3, value: Math.fround(0.03 * Math.sin(step * 0.2)) }]);
  const before = cpu.snapshot(), cells = [...f.cells, 11 * f.width + 20]; cpu.openCells(cells);
  expect(cpu.stepIndex).toBe(before.step); expect(cpu.snapshot().state).toEqual(before.state);
  expect(before.state.p.some((p) => p !== 0)).toBe(true); for (const cell of cells) expect(cpu.materials[cell]).toBe(0);
  expect(() => cpu.openCells(cells)).toThrow(); expect(cpu.snapshot().state).toEqual(before.state);
  for (const invalid of [[f.cells[0]!, f.cells[0]!], [-1], [1.5], [f.materials.length], [0]]) expect(() => openedMaterials(f.materials, invalid)).toThrow();
  expect(f.materials[f.cells[0]!]).toBe(6);
});

it('requires sustained local total pressure and resets interrupted exposure', async () => {
  const f = fixture(), glass = new GlassMechanisms([{ ...f.definitions[0], averagingSteps: 1 }], f.map, 4), opened: number[][] = [];
  let stepIndex = 0;
  const backend = { get stepIndex() { return stepIndex; }, async openCells(cells: readonly number[]) { opened.push([...cells]); } };
  for (const value of [0.002, 0, 0, 0, 0, 0, 0]) { const samples = block(stepIndex + 1, value); stepIndex += 14; await glass.advance(samples, 0, backend); }
  expect(opened).toEqual([]); expect(glass.snapshot().panes[0]!.aboveSteps).toBe(0);
  // Attribution cannot independently trigger a pane if the total field cancels.
  const cancelled: SensorBlock = { ...block(stepIndex + 1, 0), attribution: { components: 3, pressure: Float32Array.from({ length: 42 }, (_, i) => i % 3 === 0 ? 1 : i % 3 === 1 ? -1 : 0) } };
  stepIndex += 14; await glass.advance(cancelled, 0, backend); expect(opened).toEqual([]);
  let opening;
  for (let tick = 0; tick < 5; tick++) { const samples = block(stepIndex + 1, 0.002); stepIndex += 14; const events = await glass.advance(samples, 0, backend); opening ??= events[0]; }
  expect(opened).toEqual([f.cells]); expect(opening!.commitStep % 14).toBe(0); expect(opening!.commitStep - opening!.triggerStep).toBeLessThan(14);
  for (const cell of f.cells) { expect(glass.collisionMap().walkable[cell]).toBe(true); expect(f.map.walkable[cell]).toBe(false); }
});

it('restores partial exposure and broken geometry, rejecting mismatched state and definitions', async () => {
  const f = fixture(), a = new GlassMechanisms(f.definitions, f.map, 4);
  const backend = { stepIndex: 14, async openCells() {} };
  await a.advance(block(1, 0.002), 0, backend);
  const saved = a.snapshot(), b = GlassMechanisms.restore(saved, f.definitions, f.map, 4, 14);
  for (let step = 15; step < 85; step += 14) { backend.stepIndex = step + 13; expect(await a.advance(block(step, 0.002), 0, backend)).toEqual(await b.advance(block(step, 0.002), 0, backend)); }
  expect(a.snapshot()).toEqual(b.snapshot()); expect(a.collisionMap()).toEqual(b.collisionMap());
  const restored = GlassMechanisms.restore(a.snapshot(), f.definitions, f.map, 4, 84); expect(restored.collisionMap()).toEqual(a.collisionMap());
  for (const invalid of [{ ...saved, expected: 16 }, { ...saved, panes: [] }, { ...saved, panes: [{ energy: NaN, aboveSteps: 0, brokenAt: null }] },
    { ...saved, panes: [{ energy: 0, aboveSteps: 1, brokenAt: null }] }, { ...saved, panes: [{ energy: 1, aboveSteps: 42, brokenAt: null }] }]) expect(() => GlassMechanisms.restore(invalid, f.definitions, f.map, 4, 14)).toThrow();
  expect(() => GlassMechanisms.restore(saved, [{ ...f.definitions[0], thresholdRms: 0.002 }], f.map, 4, 14)).toThrow();
  saved.definitions[0]!.cells.length = 0; expect(a.snapshot().definitions[0]!.cells).toEqual(f.cells);
});

it('rejects malformed pressure atomically and fails closed if the backend cannot open', async () => {
  const f = fixture(), glass = new GlassMechanisms([{ ...f.definitions[0], requiredSteps: 1 }], f.map, 4);
  const initial = glass.snapshot(), backend = { stepIndex: 14, async openCells() { throw new Error('Device lost'); } };
  const invalid = block(1, 0.002); invalid.pressure[13] = NaN;
  await expect(glass.advance(invalid, 0, backend)).rejects.toThrow(); expect(glass.snapshot()).toEqual(initial);
  await expect(glass.advance(block(1, 0.002), 0, backend)).rejects.toThrow('Device lost');
  expect(() => glass.snapshot()).toThrow(/failed/); await expect(glass.advance(block(1, 0.002), 0, backend)).rejects.toThrow(/failed/);
});

it('keeps pane decisions local and hides a pending material transaction from snapshots', async () => {
  const f = fixture(), definitions = [
    { ...f.definitions[0], id: 'upper', cells: f.cells.slice(0, 3), sensorCell: f.cells[0], averagingSteps: 1, requiredSteps: 14 },
    { ...f.definitions[0], id: 'lower', cells: f.cells.slice(-3), sensorCell: f.cells.at(-1), averagingSteps: 1, requiredSteps: 14 },
  ];
  const glass = new GlassMechanisms(definitions, f.map, 4), opened: number[][] = [];
  let finish!: () => void;
  const backend = { stepIndex: 14, openCells: (cells: readonly number[]) => { opened.push([...cells]); return new Promise<void>((resolve) => { finish = resolve; }); } };
  const samples: SensorBlock = { firstStep: 1, count: 14, sensorCount: 4, pressure: Float32Array.from({ length: 56 }, (_, i) => i % 4 < 2 ? 100 : i % 4 === 2 ? 0 : 0.002) };
  const pending = glass.advance(samples, 2, backend);
  expect(() => glass.snapshot()).toThrow(/incomplete/); await expect(glass.advance(samples, 2, backend)).rejects.toThrow(/incomplete/);
  finish(); const events = await pending;
  expect(events.map((e) => e.id)).toEqual(['lower']); expect(opened).toEqual([f.cells.slice(-3)]);
  expect(glass.snapshot().panes[0]!.brokenAt).toBeNull(); expect(glass.collisionMap().walkable[f.cells[0]!]).toBe(false);
});

it('rejects glass definitions that are disconnected, overlapping, outside their pane or driven by a pitch label', () => {
  const f = fixture(), definition = f.definitions[0]!;
  for (const definitions of [[{ ...definition, cells: [] }], [{ ...definition, cells: [f.cells[0], f.cells[2]], sensorCell: f.cells[0] }],
    [definition, { ...definition, id: 'duplicate-cells' }], [{ ...definition, sensorCell: 0 }], [{ ...definition, cells: [0], sensorCell: 0 }],
    [{ ...definition, pitch: 0.35 }], [{ ...definition, thresholdRms: 0 }], [{ ...definition, averagingSteps: 0 }], [{ ...definition, requiredSteps: 0 }]]) expect(() => new GlassMechanisms(definitions, f.map, 4)).toThrow();
  expect(f.materials[f.cells[0]!]).toBe(6);
});

it('ordinary humming opens a physical passage while the same movement without humming stays blocked', async () => {
  const f = fixture(), results = [];
  for (const hum of [false, true]) {
    const cpu = new CpuAcoustics({ width: f.width, height: f.height, halo: 4, components: 3 }, f.materials);
    const glass = new GlassMechanisms(f.definitions, f.map, 4), backend = new CpuAcousticBackend(cpu, glass.sensors), ticks = new AcousticTicks(backend, 1);
    let player = new PlayerSimulation(f.map, { x: 12.5 * ACOUSTICS.cellSize, y: 16.5 * ACOUSTICS.cellSize });
    let openings = 0;
    for (let tick = 0; tick < 100; tick++) {
      const samples = await player.advance(ticks, tick ? [] : [{ kind: 'move', x: 1, y: 0 }, { kind: 'hum', held: hum, pitch: 0.35 }], () => glass.sensors);
      const opened = await glass.advance(samples, 0, backend); openings += opened.length;
      if (opened.length) player = PlayerSimulation.restore(player.snapshot(), glass.collisionMap(), new Uint8Array(f.materials.length));
    }
    results.push({ x: player.snapshot().x, openings, steps: cpu.stepIndex });
  }
  expect(results[0]!.openings).toBe(0); expect(results[0]!.x).toBeLessThan(20 * ACOUSTICS.cellSize);
  expect(results[1]!.openings).toBe(1); expect(results[1]!.x).toBeGreaterThan(24 * ACOUSTICS.cellSize);
  expect(results[0]!.steps).toBe(1400); expect(results[1]!.steps).toBe(1400);
});
