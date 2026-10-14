import { createHash } from 'node:crypto';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { toneBurst } from '../../src/acoustics/sources';
import { ACOUSTICS } from '../../src/acoustics/config';
import { HEARING } from '../../src/monster/perception';
import { wrapAngle } from '../../src/monster/contracts';
import { SeededRng } from '../../src/core/rng';

export const DIRECTION = Object.freeze({ seed: 0x51a7e, trials: 200, ticks: 54, originalSize: 96, originalHalo: 16,
  scoringTick: 53, headTurnStartTick: 18, headTurnTicks: 14, headTurnRadians: 0.65,
  sourceFrequency: 24, sourceSeconds: 0.14, sourceAmplitude: 0.15, schedules: Object.freeze([14, 504]),
  referenceSizes: Object.freeze([512, 640]), maxReferenceEnergyRatio: 1e-8, maxBoundaryEnergyRatio: 0.01, minSnrDb: 10 });
export function directionCorpus() {
  const rng = new SeededRng(DIRECTION.seed);
  return Array.from({ length: DIRECTION.trials }, (_, index) => ({ index, angle: rng.nextFloat() * 2 * Math.PI - Math.PI,
    radius: 1.3 + rng.nextFloat() * 0.9, heading: rng.nextFloat() * 2 * Math.PI - Math.PI }));
}
export type DirectionTrial = ReturnType<typeof directionCorpus>[number];
export function directionSource(trial: DirectionTrial) {
  return { x: Math.round(48 + Math.cos(trial.angle) * trial.radius / ACOUSTICS.cellSize), y: Math.round(48 + Math.sin(trial.angle) * trial.radius / ACOUSTICS.cellSize) };
}
export function directionHead(trial: DirectionTrial, tick: number) {
  return wrapAngle(trial.heading + DIRECTION.headTurnRadians * Math.max(0, Math.min(1, (tick - DIRECTION.headTurnStartTick) / DIRECTION.headTurnTicks)));
}
export function directionEars(trial: DirectionTrial, tick: number) {
  const heading = directionHead(trial, tick), d = HEARING.earSpacing / 2 / ACOUSTICS.cellSize;
  const x = -Math.sin(heading) * d, y = Math.cos(heading) * d;
  return [{ x: Math.fround(48 + x), y: Math.fround(48 + y) }, { x: Math.fround(48 - x), y: Math.fround(48 - y) }];
}
/** Integer translation must preserve the original Float32 subcell weights.
 * Rounding again at the larger coordinate would change the measurement. */
export function translateEar(ear: { x: number; y: number }, source: { x: number; y: number }, size: number) {
  return { x: size / 2 + ear.x - source.x, y: size / 2 + ear.y - source.y };
}

export function referenceField(trials: readonly DirectionTrial[], size: number) {
  if (!DIRECTION.referenceSizes.includes(size)) throw new Error('Unfrozen reference size.');
  const cpu = new CpuAcoustics({ width: size, height: size, halo: 0, components: 3, debug: false });
  const pulse = toneBurst(DIRECTION.sourceFrequency, DIRECTION.sourceSeconds, DIRECTION.sourceAmplitude);
  const positions = trials.map((trial) => Array.from({ length: DIRECTION.ticks }, (_, tick) => directionEars(trial, tick).map((ear) => translateEar(ear, directionSource(trial), size))));
  const ears = trials.map(() => new Float32Array(DIRECTION.ticks * 28));
  for (let step = 0; step < DIRECTION.ticks * 14; step++) {
    const value = Math.fround(DIRECTION.schedules.reduce((sum, start) => sum + (pulse[step - start] ?? 0), 0));
    cpu.advance(value ? [{ cell: size / 2 * size + size / 2, component: 0, value }] : []);
    for (let index = 0; index < trials.length; index++) {
      const points = positions[index]![Math.floor(step / 14)]!;
      for (let ear = 0; ear < 2; ear++) ears[index]![step * 2 + ear] = cpu.sample(points[ear]!.x, points[ear]!.y);
    }
  }
  cpu.assertFinite();
  const hash = createHash('sha256');
  for (const [name, values] of Object.entries(cpu.state)) hash.update(name).update(Buffer.from(values.buffer, values.byteOffset, values.byteLength));
  return { size, halo: 0, components: 3, steps: cpu.stepIndex, finalFieldHash: hash.digest('hex'), ears: ears.map((values) => [...values]) };
}

export function relativeDifferenceEnergy(actual: readonly number[], reference: readonly number[]) {
  if (!actual.length || actual.length !== reference.length) throw new Error('Mismatched ear intervals.');
  let errorEnergy = 0, referenceEnergy = 0, maxError = 0;
  for (let i = 0; i < actual.length; i++) {
    if (!Number.isFinite(actual[i]) || !Number.isFinite(reference[i])) throw new Error('Nonfinite ear sample.');
    const error = actual[i]! - reference[i]!;
    errorEnergy += error * error; referenceEnergy += reference[i]! ** 2; maxError = Math.max(maxError, Math.abs(error));
  }
  if (referenceEnergy === 0) throw new Error('Empty reference signal.');
  return { errorEnergy, referenceEnergy, energyRatio: errorEnergy / referenceEnergy, maxError };
}
