import { CpuAcoustics, type AcousticSnapshot, type AcousticState, type SourceIncrement } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks, type TickBackend } from '../../src/acoustics/tick';
import type { SensorPoint } from '../../src/acoustics/sensors';
import { ACOUSTICS } from '../../src/acoustics/config';
import { GlassMechanisms, type GlassOpening } from '../../src/world/glass';
import { PlayerSimulation } from '../../src/game/player';
import { canonicalJson } from '../../src/core/hash';

interface BarrierBackend extends TickBackend { openCells(cells: readonly number[]): Promise<void>; snapshot(): Promise<AcousticSnapshot>; destroy(): void }
type CreateBackend = (snapshot: AcousticSnapshot, sensors: SensorPoint[]) => Promise<BarrierBackend>;
const fields = ['p', 'vx', 'vy', 'px', 'py'] as const;
const difference = (a: AcousticState, b: AcousticState) => Math.max(...fields.map((key) => a[key].reduce((max, value, i) => Math.max(max, Math.abs(value - b[key][i]!)), 0)));

/** Live coefficient edits are compared without a CPU readback/reconstruction of
 * the tested GPU. A later explicit restore is a separate check. */
export async function barrierComparison(create: CreateBackend) {
  const width = 40, height = 32, halo = 4, ids = new Uint8Array(width * height);
  for (let y = 4; y < 28; y++) ids[y * width + 20] = y >= 12 && y <= 20 ? 6 : 1;
  const cpu = new CpuAcoustics({ width, height, halo, components: 3 }, ids);
  let seed = 7193;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 0x100000000 - 0.5; };
  cpu.initializePressure(Float32Array.from(cpu.state.p, () => Math.fround(random() * 0.04)));
  for (const key of ['vx', 'vy'] as const) cpu.state[key].set(Float32Array.from(cpu.state[key], () => Math.fround(random() * 0.01)));
  cpu.setMaterials(ids);
  const sensors = [{ x: 19.5, y: 16.5 }, { x: 2.25, y: 3.5 }, { x: 24.5, y: 17.5 }], gpu = await create(cpu.snapshot(), sensors);
  let fieldError = 0, sensorError = 0, attributionError = 0, preserved = true, samples = 0, rejectedInvalid = false, rejectedConcurrent = false;
  let referencePeak = Math.max(...cpu.state.p.map(Math.abs));
  const edits = [[12, 13, 14].map((y) => y * width + 20), [15, 16, 17, 18, 19, 20, 21].map((y) => y * width + 20)];
  try {
    for (let tick = 0; tick < 10; tick++) {
      if (tick === 2 || tick === 5) {
        const before = await gpu.snapshot(), original = cpu.snapshot(), cells = edits[tick === 2 ? 0 : 1]!;
        await gpu.openCells(cells); cpu.openCells(cells);
        const after = await gpu.snapshot();
        preserved &&= fields.every((key) => before.state[key].every((value, i) => Object.is(value, after.state[key][i]))) && after.step === before.step && difference(original.state, cpu.state) === 0;
        const referenceMaterials = cpu.materials;
        if (after.materials.some((value, i) => value !== referenceMaterials[i])) throw new Error('Opened material maps differ.');
        try { await gpu.openCells([0]); } catch { rejectedInvalid = true; }
        preserved &&= difference(after.state, (await gpu.snapshot()).state) === 0;
      }
      const steps: SourceIncrement[][] = Array.from({ length: 14 }, (_, k) => [{ cell: tick >= 5 ? 21 * width + 20 : 16 * width + 15, component: (tick + k) % 3, value: Math.fround(0.002 * Math.sin((cpu.stepIndex + k) * 0.2)) }]);
      const expected = await new CpuAcousticBackend(cpu, sensors).advance(steps), pending = gpu.advance(steps);
      referencePeak = Math.max(referencePeak, ...cpu.state.p.map(Math.abs));
      if (tick === 0) { try { await gpu.openCells([12 * width + 20]); } catch { rejectedConcurrent = true; } }
      const actual = await pending;
      for (let i = 0; i < expected.pressure.length; i++) sensorError = Math.max(sensorError, Math.abs(expected.pressure[i]! - actual.pressure[i]!));
      for (let i = 0; i < expected.attribution.pressure.length; i++) attributionError = Math.max(attributionError, Math.abs(expected.attribution.pressure[i]! - actual.attribution!.pressure[i]!));
      samples += actual.pressure.length; fieldError = Math.max(fieldError, difference(cpu.state, (await gpu.snapshot()).state));
    }
  } finally { gpu.destroy(); }

  // Two independent players and mechanisms: GPU samples decide its own break
  // time and collision map. The CPU result is not used to trigger the GPU edit.
  const walkable = Array.from(ids, (id, i) => id === 0 && i % width >= halo && i % width < width - halo && Math.floor(i / width) >= halo && Math.floor(i / width) < height - halo);
  const map = { width, height, materials: [...ids], walkable, cellSizeMeters: ACOUSTICS.cellSize };
  const definitions = [{ id: 'pane', cells: Array.from({ length: 9 }, (_, i) => (i + 12) * width + 20), sensorCell: 16 * width + 20, thresholdRms: 0.0005, averagingSteps: 28, requiredSteps: 42 }];
  const a = new GlassMechanisms(definitions, map, halo);
  let b = new GlassMechanisms(definitions, map, halo);
  const reference = new CpuAcoustics({ width, height, halo, components: 3 }, ids), referenceBackend = new CpuAcousticBackend(reference, a.sensors);
  const ta = new AcousticTicks(referenceBackend, 1);
  let tested = await create(reference.snapshot(), b.sensors), tb = new AcousticTicks(tested, 1);
  let pa = new PlayerSimulation(map, { x: 12.5 * ACOUSTICS.cellSize, y: 16.5 * ACOUSTICS.cellSize }), pb = PlayerSimulation.restore(pa.snapshot(), map, new Uint8Array(ids.length));
  let mechanismsAgree = true, playersAgree = true, glassFieldError = 0, glassSensorError = 0, glassPeak = 0;
  const restoreSteps: number[] = [];
  const events: GlassOpening[] = [];
  try {
    for (let tick = 0; tick < 100; tick++) {
      const commands = tick ? [] : [{ kind: 'move' as const, x: 1, y: 0 }, { kind: 'hum' as const, held: true, pitch: 0.35 }];
      const x = await pa.advance(ta, commands, () => a.sensors), y = await pb.advance(tb, commands, () => b.sensors);
      glassPeak = Math.max(glassPeak, ...reference.state.p.map(Math.abs));
      for (let k = 0; k < 14; k++) glassSensorError = Math.max(glassSensorError, Math.abs(x.pressure[k]! - y.pressure[k]!));
      const ax = await a.advance(x, 0, referenceBackend), by = await b.advance(y, 0, tested);
      mechanismsAgree &&= JSON.stringify(ax) === JSON.stringify(by); events.push(...by);
      mechanismsAgree &&= a.snapshot().panes.every((pane, i) => pane.aboveSteps === b.snapshot().panes[i]!.aboveSteps && pane.brokenAt === b.snapshot().panes[i]!.brokenAt);
      if (ax.length) pa = PlayerSimulation.restore(pa.snapshot(), a.collisionMap(), new Uint8Array(ids.length));
      if (by.length) pb = PlayerSimulation.restore(pb.snapshot(), b.collisionMap(), new Uint8Array(ids.length));
      playersAgree &&= canonicalJson(pa.snapshot()) === canonicalJson(pb.snapshot());
      if (tick === 4 || tick === 49 || tick === 99) {
        const snapshot = await tested.snapshot(); glassFieldError = Math.max(glassFieldError, difference(reference.state, snapshot.state));
        if (tick !== 99) {
          const checked = GlassMechanisms.restore(b.snapshot(), definitions, map, halo, snapshot.step), checkedMap = checked.collisionMap();
          if (snapshot.materials.some((id, i) => id !== checkedMap.materials[i])) throw new Error('Glass restore geometry differs.');
          if (tick === 4 && (checked.snapshot().panes[0]!.aboveSteps === 0 || checked.snapshot().panes[0]!.brokenAt !== null)) throw new Error('Partial-exposure checkpoint was not exercised.');
          tested.destroy(); tested = await create(snapshot, checked.sensors); tb = new AcousticTicks(tested, 1); b = checked;
          pb = PlayerSimulation.restore(pb.snapshot(), checkedMap, new Uint8Array(ids.length)); restoreSteps.push(snapshot.step);
        }
      }
    }
  } finally { tested.destroy(); }
  const normalized = { fieldMaxRelativeError: fieldError / referencePeak, sensorMaxRelativeError: sensorError / referencePeak, attributionMaxRelativeError: attributionError / referencePeak };
  const glassErrors = { fieldMaxRelativeError: glassFieldError / glassPeak, sensorMaxRelativeError: glassSensorError / glassPeak };
  const passed = preserved && rejectedInvalid && rejectedConcurrent && referencePeak > 0 && glassPeak > 0 && [...Object.values(normalized), ...Object.values(glassErrors)].every((v) => Number.isFinite(v) && v <= 0.001)
    && events.length === 1 && mechanismsAgree && playersAgree && JSON.stringify(restoreSteps) === '[70,700]' && pb.snapshot().x > 24 * ACOUSTICS.cellSize;
  return { passed, steps: 140, samples, referencePeak, ...normalized, preserved, rejectedInvalid, rejectedConcurrent,
    glass: { steps: 1400, events, mechanismsAgree, playersAgree, restoreSteps, referencePeak: glassPeak, ...glassErrors, finalX: pb.snapshot().x },
    scope: 'Full three-class live opening, all five fields and per-substep ears; independent ordinary-hum glass decisions and collision, plus GPU snapshot restoration. No authored chapter, UI, phone or frame-rate acceptance.' };
}
