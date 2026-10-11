import { describe, expect, test } from 'vitest';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { COURANT, dispersion } from '../../src/acoustics/config';
import { ACOUSTIC_MATERIALS } from '../../src/acoustics/materials';
import { SourceTimeline, toneBurst } from '../../src/acoustics/sources';
import { advanceCpuTick, SensorInbox } from '../../src/acoustics/sensors';
import { cpuSteps } from '../../tools/perf-preflight/model';
import { MATERIAL_KINDS } from '../../src/content/schema';

describe('production acoustic reference', () => {
  test('retains the material IDs and conservative CFL/dispersion parameters', () => {
    expect(ACOUSTIC_MATERIALS.map((m) => m.name)).toEqual(MATERIAL_KINDS);
    for (const m of ACOUSTIC_MATERIALS) { expect(m.bulk / m.density).toBe(1); expect(m.loss).toBeGreaterThanOrEqual(0); }
    for (const angle of [0, Math.PI / 4]) {
      const d = dispersion(20, angle);
      expect(d.cflFraction).toBeLessThanOrEqual(0.7);
      expect(Math.abs(d.groupRatio - 1)).toBeLessThan(0.01);
    }
    expect(() => new CpuAcoustics({ width: 8, height: 8, components: 3, halo: 4 })).toThrow();
  });
  test('air agrees exactly with the independent preflight oracle through 1008 updates', () => {
    const config = { width: 19, height: 13, components: 1 as const, lambda: COURANT };
    const solver = new CpuAcoustics(config);
    for (let i = 0; i < solver.cellCount; i++) {
      solver.state.p[i] = Math.sin(i * 17.3) * 0.1;
      solver.state.vx[i] = (i % 19 === 18 ? 0 : Math.cos(i * 2.1)) * 0.03;
      solver.state.vy[i] = (i >= 19 * 12 ? 0 : Math.sin(i * 3.7)) * 0.02;
    }
    const expected = cpuSteps(config, solver.state, 1008);
    for (let i = 0; i < 1008; i++) solver.advance();
    for (const name of ['p', 'vx', 'vy'] as const) expect(solver.state[name]).toEqual(expected[name]);
  });
  test('lossless energy matches a separately calculated synchronized-energy correction', () => {
    const solver = new CpuAcoustics({ width: 3, height: 1, components: 1 });
    solver.state.p.set([1, 2, -1]); solver.state.vx.set([0.3, -0.2, 0]);
    const { invariant, synchronized } = solver.energy();
    const area = (5 / 64) ** 2;
    expect((synchronized - invariant) / area).toBeCloseTo(COURANT ** 2 / 8 * (1 + 9), 12);
    const initial = invariant;
    for (let i = 0; i < 1000; i++) solver.advance();
    expect(Math.abs(solver.energy().invariant / initial - 1)).toBeLessThan(1e-5);
  });
  test('closed stone faces cannot transmit and new solid cells clear all colours', () => {
    const ids = new Uint8Array(25); for (let y = 0; y < 5; y++) ids[y * 5 + 2] = 1;
    const solver = new CpuAcoustics({ width: 5, height: 5, components: 3 }, ids);
    solver.advance([{ cell: 11, component: 2, value: 1 }]);
    for (let i = 0; i < 100; i++) solver.advance();
    for (let y = 0; y < 5; y++) for (let x = 3; x < 5; x++) expect(solver.sample(x, y)).toBe(0);
    ids[11] = 1; solver.setMaterials(ids);
    expect(solver.state.p[50 + 11]).toBe(0);
    expect(() => solver.advance([{ cell: 11, component: 0, value: 1 }])).toThrow();
  });
  test('snapshots retain split halo state, material edits and exact continuation without aliasing', () => {
    const solver = new CpuAcoustics({ width: 15, height: 13, components: 3, halo: 3 });
    solver.advance([{ cell: 16, component: 1, value: 1 }]);
    for (let i = 0; i < 60; i++) solver.advance();
    const snapshot = solver.snapshot(), restored = CpuAcoustics.restore(snapshot);
    snapshot.state.p.fill(42); snapshot.materials.fill(1);
    for (let i = 0; i < 60; i++) { solver.advance(); restored.advance(); }
    expect(restored.snapshot()).toEqual(solver.snapshot());
    expect(() => solver.energy()).toThrow();
    restored.state.p[0] = NaN; expect(() => restored.advance()).toThrow(/Nonfinite/);
  });
  test('three-colour sum follows a driven scalar solver through PML and shared geometry edits', () => {
    const config = { width: 31, height: 25, halo: 4 };
    const scalar = new CpuAcoustics({ ...config, components: 1 }), colours = new CpuAcoustics({ ...config, components: 3 });
    let worst = 0, peak = 0;
    for (let step = 0; step < 1200; step++) {
      if (step === 400 || step === 800) {
        const ids = scalar.materials; ids[12 * 31 + 17] = step === 400 ? 1 : 0;
        scalar.setMaterials(ids); colours.setMaterials(ids);
      }
      const inputs = [0, 1, 2].map((component) => ({ component, cell: 10 * 31 + 10 + component * 2,
        value: Math.fround(0.003 * Math.sin(step * (0.05 + component * 0.011))) }));
      scalar.advance(inputs.map((x) => ({ ...x, component: 0 }))); colours.advance(inputs);
      if (step % 100 === 0) for (const name of ['p', 'vx', 'vy', 'px', 'py'] as const) for (let i = 0; i < scalar.cellCount; i++) {
        const total = colours.state[name][i]! + colours.state[name][i + scalar.cellCount]! + colours.state[name][i + 2 * scalar.cellCount]!;
        worst = Math.max(worst, Math.abs(total - scalar.state[name][i]!)); peak = Math.max(peak, Math.abs(scalar.state[name][i]!));
      }
    }
    expect(peak).toBeGreaterThan(0); expect(worst / peak).toBeLessThan(0.001);
  });
  test('sources are copied and every substep sensor records the total field after injection', () => {
    const solver = new CpuAcoustics({ width: 1, height: 1, components: 3 });
    const values = Float32Array.from([1, 2, 3]);
    const timeline = new SourceTimeline([{ firstStep: 0, cell: 0, component: 0, samples: values }, { firstStep: 1, cell: 0, component: 2, samples: Float32Array.of(-1) }]);
    values.fill(100);
    const block = advanceCpuTick(solver, timeline, [{ x: 0, y: 0 }]);
    expect(block.firstStep).toBe(1); expect(solver.stepIndex).toBe(14);
    expect([...block.pressure]).toEqual([1, 2, 5, ...Array<number>(11).fill(5)]);
    expect(toneBurst(24, 0.5)[0]).toBe(0);
    expect(() => toneBurst(40, 1)).toThrow();
  });
  test('late sensor packets stall, reordered packets retain all samples, and invalid packets fail', () => {
    const inbox = new SensorInbox(2);
    const packet = (firstStep: number) => ({ firstStep, count: 14, sensorCount: 2, pressure: new Float32Array(28).fill(firstStep) });
    inbox.push(packet(15)); expect(inbox.take()).toBeUndefined(); expect(inbox.expectedStep).toBe(1);
    inbox.push(packet(1)); expect(inbox.take()?.pressure[0]).toBe(1); expect(inbox.take()?.pressure[0]).toBe(15);
    expect(inbox.expectedStep).toBe(29); expect(() => inbox.push(packet(1))).toThrow();
    expect(() => inbox.push(packet(30))).toThrow(); expect(() => inbox.push(packet(85))).toThrow();
    inbox.push(packet(29)); expect(() => inbox.push(packet(29))).toThrow();
  });
});
