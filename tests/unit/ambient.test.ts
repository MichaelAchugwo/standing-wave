import { expect, it } from 'vitest';
import { AmbientBackend, AmbientSources } from '../../src/world/ambient';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks } from '../../src/acoustics/tick';
import { toneBurst } from '../../src/acoustics/sources';

const config = { width: 32, height: 24, halo: 4, components: 3 as const, debug: false };
const materials = new Uint8Array(config.width * config.height), map = { ...config, materials };
const drip = { id: 'pipe', kind: 'drip', cell: 12 * 32 + 10, firstStep: 17, periodSteps: 140, durationSteps: 56, frequency: 24, amplitude: 0.012 };
const machine = { id: 'motor', kind: 'machine', cell: 12 * 32 + 20, firstStep: 3, amplitude: 0.02, seed: 1234 };
const sensors = [{ x: 14.5, y: 12 }, { x: 16.5, y: 12 }];

it('owns validated source data, repeats drips, and loops the continuous machine without resetting phase', () => {
  const definitions = [structuredClone(drip), structuredClone(machine)], a = new AmbientSources(definitions, map);
  definitions[0]!.amplitude = 0.9; definitions[1]!.cell = 0;
  const b = new AmbientSources([drip, machine], map), waveform = toneBurst(24, 56 / 840, 0.012);
  for (let step = 0; step < 2700; step++) {
    expect(a.at(step)).toEqual(b.at(step));
    const d = a.at(step).find((source) => source.cell === drip.cell);
    const i = (step - drip.firstStep) % drip.periodSteps;
    const expected = step < drip.firstStep || i >= waveform.length ? 0 : waveform[i]!;
    expect(d?.value ?? 0).toBe(expected === 0 ? 0 : expected);
    if (step >= machine.firstStep + 840) expect(a.at(step).find((s) => s.cell === machine.cell))
      .toEqual(a.at(step + 840).find((s) => s.cell === machine.cell));
    expect(a.at(step).every((s) => s.component === 2 && Number.isFinite(s.value))).toBe(true);
  }
  const changed = new AmbientSources([{ ...machine, seed: 1235 }], map);
  expect(changed.at(1000)).not.toEqual(b.at(1000).filter((s) => s.cell === machine.cell));
});

it('rejects invalid, unbounded, overlapping-id and solid/halo source definitions', () => {
  for (const update of [
    { cell: 0 }, { cell: 768 }, { cell: 2.5 }, { firstStep: -1 }, { firstStep: 1.2 },
    { amplitude: Infinity }, { amplitude: 1.1 }, { frequency: 0 }, { frequency: 38.5 },
    { durationSteps: 2 }, { durationSteps: 141 }, { periodSteps: 0 }, { periodSteps: 3024001 },
    { kind: 'wind' }, { id: '' }, { unexpected: true },
  ]) expect(() => new AmbientSources([{ ...drip, ...update }], map)).toThrow();
  expect(() => new AmbientSources([drip, drip], map)).toThrow(/Duplicate/);
  expect(() => new AmbientSources(Array(65).fill(drip), map)).toThrow(/Too many/);
  expect(() => new AmbientSources([{ ...machine, seed: -1 }], map)).toThrow();
  const solid = materials.slice(); solid[drip.cell] = 1;
  expect(() => new AmbientSources([drip], { ...map, materials: solid })).toThrow(/stone/);
  const sources = new AmbientSources([], map);
  for (const step of [-1, 0.2, NaN, Number.MAX_SAFE_INTEGER + 1]) expect(() => sources.at(step)).toThrow();
});

it('propagates only world pressure and restores exactly across drip and machine loop boundaries', async () => {
  const sources = new AmbientSources([drip, machine], map), cpu = new CpuAcoustics(config, materials);
  const ticks = new AcousticTicks(new AmbientBackend(new CpuAcousticBackend(cpu, sensors), sources), 2);
  for (let tick = 0; tick < 65; tick++) await ticks.advance(() => []);
  expect(cpu.state.p.subarray(0, cpu.cellCount * 2).every((v) => v === 0)).toBe(true);
  expect(Math.abs(cpu.sample(14.5, 12, 2))).toBeGreaterThan(0);
  const checkpoint = cpu.snapshot(), restored = CpuAcoustics.restore(checkpoint);
  const resumed = new AcousticTicks(new AmbientBackend(new CpuAcousticBackend(restored, sensors), new AmbientSources([drip, machine], map)), 2);
  for (let tick = 0; tick < 70; tick++) {
    const a = await ticks.advance(() => []), b = await resumed.advance(() => []);
    expect(b).toEqual(a);
    for (let i = 0; i < a.pressure.length; i++) expect(a.attribution!.pressure[i * 3 + 2]).toBe(a.pressure[i]);
  }
  expect(restored.snapshot()).toEqual(cpu.snapshot());
  expect(checkpoint.step).toBe(910);
}, 15000);

it('a failed acoustic submission cannot advance the source phase or commit the clock', async () => {
  const ambient = new AmbientSources([drip], map), submitted: unknown[] = [];
  const backend = new AmbientBackend({ stepIndex: 28, async advance(steps) { submitted.push(steps); throw new Error('Injected failure'); } }, ambient);
  const ticks = new AcousticTicks(backend, 2);
  await expect(ticks.advance(() => [])).rejects.toThrow('Injected failure');
  expect(ticks.stepIndex).toBe(28); expect(backend.stepIndex).toBe(28);
  const retry = new AcousticTicks(backend, 2);
  await expect(retry.advance(() => [])).rejects.toThrow('Injected failure');
  expect(submitted[1]).toEqual(submitted[0]);
});
