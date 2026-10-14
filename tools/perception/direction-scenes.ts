import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { ACOUSTICS } from '../../src/acoustics/config';
import { toneBurst } from '../../src/acoustics/sources';
import { Hearing, HEARING } from '../../src/monster/perception';
import { wrapAngle } from '../../src/monster/contracts';
import { DIRECTION, directionEars, directionHead, directionSource, type DirectionTrial } from './direction-reference';

export const ECHO_HALL = Object.freeze({ size: 128, halo: 32, originalMinimum: 17, originalMaximum: 78, horizontalMaterial: 1, verticalMaterial: 3 });

export function directionObservation(trial: DirectionTrial, values: readonly number[]) {
  if (values.length !== DIRECTION.ticks * 28 || values.some((value) => !Number.isFinite(value))) throw new Error('Incomplete direction ears.');
  const hearing = new Hearing(), observations = [];
  for (let tick = 0; tick < DIRECTION.ticks; tick++) observations.push(hearing.consume({ firstStep: tick * 14 + 1,
    pose: { x: 48 * ACOUSTICS.cellSize, y: 48 * ACOUSTICS.cellSize, heading: directionHead(trial, tick) },
    left: Float32Array.from({ length: 14 }, (_, k) => values[tick * 28 + k * 2]!),
    right: Float32Array.from({ length: 14 }, (_, k) => values[tick * 28 + k * 2 + 1]!),
  }));
  const final = observations.at(-1)!, source = directionSource(trial), trueBearing = Math.atan2(source.y - 48, source.x - 48);
  const resolved = final.bearing !== null && !final.ambiguous;
  // Initial physical samples precede source onset. Use the detector's minimum
  // floor as a conservative upper bound when measured silence is exactly zero.
  const measuredNoiseRms = Math.sqrt(values.slice(0, 28).reduce((sum, value) => sum + value * value, 0) / 28);
  const noiseUpperBound = Math.max(measuredNoiseRms, HEARING.absoluteRms / Math.sqrt(HEARING.contrastPower));
  const directRmsPeak = Math.max(...observations.slice(0, DIRECTION.headTurnStartTick).map((o) => o.signalRms));
  return { source, trueBearing, resolved, errorDegrees: resolved ? Math.abs(wrapAngle(final.bearing! - trueBearing)) * 180 / Math.PI : null,
    measuredNoiseRms, noiseUpperBound, directRmsPeak, sourceDbAboveNoiseFloor: 20 * Math.log10(directRmsPeak / noiseUpperBound), observations };
}

export function quietDirectionControl() {
  const cpu = new CpuAcoustics({ width: 96, height: 96, halo: 16, components: 3, debug: false });
  let earPeak = 0;
  for (let step = 0; step < DIRECTION.ticks * 14; step++) { cpu.advance(); earPeak = Math.max(earPeak, Math.abs(cpu.sample(48, 48))); }
  cpu.assertFinite();
  return { steps: cpu.stepIndex, earPeak, everyFinalFieldZero: Object.values(cpu.state).every((field: Float32Array) => field.every((value) => value === 0)) };
}

/** Independent short solves validate source translation before any wall can
 * return through this local stencil: source onset 14, check ends at 60. */
export function translationControl(trial: DirectionTrial, reference: readonly number[]) {
  const size = 96, cpu = new CpuAcoustics({ width: size, height: size, halo: 0, components: 3, debug: false });
  const source = directionSource(trial), pulse = toneBurst(DIRECTION.sourceFrequency, DIRECTION.sourceSeconds, DIRECTION.sourceAmplitude);
  let maxError = 0, peak = 0;
  for (let step = 0; step < 60; step++) {
    const value = pulse[step - 14] ?? 0; cpu.advance(value ? [{ cell: source.y * size + source.x, component: 0, value }] : []);
    const ears = directionEars(trial, Math.floor(step / 14));
    for (let ear = 0; ear < 2; ear++) {
      const value = cpu.sample(ears[ear]!.x, ears[ear]!.y);
      maxError = Math.max(maxError, Math.abs(value - reference[step * 2 + ear]!)); peak = Math.max(peak, Math.abs(value));
    }
  }
  cpu.assertFinite(); return { steps: 60, maxError, peak };
}

export function echoDirection(trial: DirectionTrial) {
  const { size, halo } = ECHO_HALL, offset = (size - DIRECTION.originalSize) / 2, materials = new Uint8Array(size * size);
  const low = ECHO_HALL.originalMinimum + offset, high = ECHO_HALL.originalMaximum + offset;
  for (let y = low; y <= high; y++) for (let x = low; x <= high; x++) {
    if (y === low || y === high) materials[y * size + x] = ECHO_HALL.horizontalMaterial;
    else if (x === low || x === high) materials[y * size + x] = ECHO_HALL.verticalMaterial;
  }
  const cpu = new CpuAcoustics({ width: size, height: size, halo, components: 3, debug: false }, materials), source = directionSource(trial);
  const pulse = toneBurst(DIRECTION.sourceFrequency, DIRECTION.sourceSeconds, DIRECTION.sourceAmplitude), ears: number[] = [];
  for (let step = 0; step < DIRECTION.ticks * 14; step++) {
    const value = Math.fround(DIRECTION.schedules.reduce((sum, start) => sum + (pulse[step - start] ?? 0), 0));
    cpu.advance(value ? [{ cell: (source.y + offset) * size + source.x + offset, component: 0, value }] : []);
    for (const ear of directionEars(trial, Math.floor(step / 14))) ears.push(cpu.sample(ear.x + offset, ear.y + offset));
  }
  cpu.assertFinite();
  return { ...directionObservation(trial, ears), ears };
}
