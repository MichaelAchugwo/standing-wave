import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { ACOUSTICS } from '../../src/acoustics/config';
import { toneBurst } from '../../src/acoustics/sources';
import { Hearing, HEARING } from '../../src/monster/perception';
import { PIPE, pipeMaterials, pipeCorridorMaterials } from '../physics/pipe-geometry';

export const LATTICE = Object.freeze({ ticks: 240, sourceX: 48, sourceY: 96, firstStep: 14,
  sourceSeconds: 1.5, probeAmplitude: 0.02, listenerX: 192, listenerY: Object.freeze([78, 87, 96, 105, 114]),
  comparisonRatio: 0.6, scaleLogMinimum: -3, scaleLogMaximum: 1, scaleLogStep: 0.05 });

export function latticeObservations(ears: readonly number[], y: number, scale = 1) {
  assert.equal(ears.length, LATTICE.ticks * 28); assert.ok(ears.every(Number.isFinite));
  assert.ok(Number.isFinite(scale) && scale > 0);
  const hearing = new Hearing(), observations = [];
  for (let tick = 0; tick < LATTICE.ticks; tick++) observations.push(hearing.consume({ firstStep: tick * 14 + 1,
    pose: { x: LATTICE.listenerX * ACOUSTICS.cellSize, y: y * ACOUSTICS.cellSize, heading: 0 },
    left: Float32Array.from({ length: 14 }, (_, k) => ears[tick * 28 + k * 2]! * scale),
    right: Float32Array.from({ length: 14 }, (_, k) => ears[tick * 28 + k * 2 + 1]! * scale) }));
  const peakContrast = Math.max(...observations.map((o) => o.signalRms ** 2 / Math.max(HEARING.absoluteRms ** 2, HEARING.contrastPower * o.noiseRms ** 2)));
  return { observations, heardSteps: observations.filter((o) => o.heard).map((o) => o.step), peakContrast };
}

export function latticeArm(frequency: number, amplitude: number, lattice: boolean, sourcePattern: 'point' | 'plane' = 'point', enclosure: 'open' | 'corridor' = 'open') {
  assert.ok(enclosure === 'open' || sourcePattern === 'point', 'Corridor diagnostic currently uses only the fixed point source.');
  const materials = enclosure === 'corridor' ? pipeCorridorMaterials(lattice) : lattice ? pipeMaterials() : new Uint8Array(PIPE.width * PIPE.height);
  const cpu = new CpuAcoustics({ width: PIPE.width, height: PIPE.height, halo: PIPE.halo, components: 3, debug: false }, materials);
  const source = toneBurst(frequency, LATTICE.sourceSeconds, amplitude), ears = LATTICE.listenerY.map(() => [] as number[]);
  const emitters = sourcePattern === 'point' ? [{ cell: LATTICE.sourceY * PIPE.width + LATTICE.sourceX, weight: 1 }]
    : Array.from({ length: PIPE.height - 66 }, (_, index) => {
      const taper = Math.min(1, index / 12, (PIPE.height - 67 - index) / 12);
      return { cell: (index + 33) * PIPE.width + LATTICE.sourceX, weight: 0.5 - 0.5 * Math.cos(Math.PI * taper) };
    });
  const halfEarCells = HEARING.earSpacing / (2 * ACOUSTICS.cellSize);
  for (let step = 0; step < LATTICE.ticks * 14; step++) {
    const value = source[step - LATTICE.firstStep] ?? 0;
    cpu.advance(value ? emitters.map((e) => ({ cell: e.cell, component: 0, value: Math.fround(value * e.weight) })) : []);
    LATTICE.listenerY.forEach((y, index) => { for (const side of [-1, 1]) ears[index]!.push(cpu.sample(LATTICE.listenerX, Math.fround(y + side * halfEarCells))); });
  }
  cpu.assertFinite();
  const final = createHash('sha256');
  for (const [name, values] of Object.entries(cpu.state)) final.update(name).update(Buffer.from(values.buffer, values.byteOffset, values.byteLength));
  return { frequency, amplitude, lattice, sourcePattern, enclosure, emitters, steps: cpu.stepIndex,
    geometryHash: createHash('sha256').update(materials).digest('hex'), sourceHash: createHash('sha256').update(Buffer.from(source.buffer)).digest('hex'),
    finalFieldHash: final.digest('hex'), listeners: ears.map((samples, index) => ({ y: LATTICE.listenerY[index]!, ears: samples, ...latticeObservations(samples, LATTICE.listenerY[index]!) })) };
}
export type LatticeArm = ReturnType<typeof latticeArm>;

/** One shared level must work at every fixed position and both empty controls.
 * Scaling saved ears is calibration only; acceptance requires fresh solves. */
export function assessLattice(arms: LatticeArm[], dip: number, scale = 1) {
  assert.equal(arms.length, 4);
  const expected = [false, true].flatMap((lattice) => [dip, dip * LATTICE.comparisonRatio].map((frequency) => ({ lattice, frequency })));
  const checks = expected.map(({ lattice, frequency }) => {
    const matches = arms.filter((arm) => arm.lattice === lattice && arm.frequency === frequency); assert.equal(matches.length, 1);
    const arm = matches[0]!; assert.equal(arm.steps, LATTICE.ticks * 14);
    assert.equal(arm.sourcePattern, arms[0]!.sourcePattern);
    assert.equal(arm.enclosure, arms[0]!.enclosure);
    assert.deepEqual(arm.emitters, arms[0]!.emitters);
    assert.equal(arm.sourceHash, arms.find((control) => !control.lattice && control.frequency === frequency)?.sourceHash);
    assert.equal(arm.amplitude, arms[0]!.amplitude); assert.deepEqual(arm.listeners.map((l) => l.y), LATTICE.listenerY);
    return { lattice, frequency, listeners: arm.listeners.map((listener) => {
      const measured = latticeObservations(listener.ears, listener.y, scale);
      const shouldHear = !lattice || frequency !== dip;
      return { y: listener.y, shouldHear, heard: measured.heardSteps.length > 0, heardTicks: measured.heardSteps.length, peakContrast: measured.peakContrast,
        marginDb: (shouldHear ? 1 : -1) * 10 * Math.log10(measured.peakContrast) };
    }) };
  });
  const all = checks.flatMap((c) => c.listeners);
  return { passed: all.every((l) => l.heard === l.shouldHear && Number.isFinite(l.marginDb)), minMarginDb: Math.min(...all.map((l) => l.marginDb)), checks };
}
export function calibrateLattice(arms: LatticeArm[], dip: number) {
  const candidates = Array.from({ length: Math.round((LATTICE.scaleLogMaximum - LATTICE.scaleLogMinimum) / LATTICE.scaleLogStep) + 1 }, (_, index) => {
    const scale = 10 ** (LATTICE.scaleLogMinimum + index * LATTICE.scaleLogStep), assessment = assessLattice(arms, dip, scale);
    return { scale, amplitude: arms[0]!.amplitude * scale, passed: assessment.passed, minMarginDb: assessment.minMarginDb };
  });
  const selected = candidates.filter((c) => c.passed).sort((a, b) => b.minMarginDb - a.minMarginDb)[0] ?? null;
  return { candidates, selected };
}
