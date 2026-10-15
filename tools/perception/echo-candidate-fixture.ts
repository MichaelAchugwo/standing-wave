import { createHash } from 'node:crypto';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { toneBurst } from '../../src/acoustics/sources';
import { DIRECTION, directionEars, directionSource, type DirectionTrial } from './direction-reference';
import { directionObservation, ECHO_HALL } from './direction-scenes';

export const ECHO_CANDIDATES = ['moss', 'north', 'north-broken', 'opposed-broken', 'corner', 'north-window', 'north-slot'] as const;
export type EchoCandidate = typeof ECHO_CANDIDATES[number];

/** Fixed source/listener protocol, changing only authored perimeter materials.
 * Open/absorptive sides let late energy escape rather than becoming a masker. */
export function echoCandidateMaterials(candidate: EchoCandidate) {
  if (!ECHO_CANDIDATES.includes(candidate)) throw Error('Unknown echo candidate.');
  const { size } = ECHO_HALL, offset = (size - DIRECTION.originalSize) / 2;
  const low = ECHO_HALL.originalMinimum + offset, high = ECHO_HALL.originalMaximum + offset;
  const materials = new Uint8Array(size * size), middle = (low + high) / 2;
  for (let y = low; y <= high; y++) for (let x = low; x <= high; x++) {
    if (x !== low && x !== high && y !== low && y !== high) continue;
    let stone = candidate !== 'moss' && y === low;
    if (candidate === 'north-broken' || candidate === 'opposed-broken') stone &&= Math.abs(x - middle) > 8;
    if (candidate === 'north-window') stone &&= Math.abs(x - middle) > 4;
    if (candidate === 'north-slot') stone &&= Math.abs(x - middle) > 2;
    if (candidate === 'opposed-broken' && y === high) stone = Math.abs(x - middle) < 12;
    if (candidate === 'corner' && x === high) stone = true;
    materials[y * size + x] = stone ? 1 : 3;
  }
  return materials;
}

export function echoCandidate(trial: DirectionTrial, candidate: EchoCandidate, quiet = false) {
  const { size, halo } = ECHO_HALL, offset = (size - DIRECTION.originalSize) / 2;
  const materials = echoCandidateMaterials(candidate), cpu = new CpuAcoustics({ width: size, height: size, halo, components: 3, debug: false }, materials);
  const source = directionSource(trial), pulse = toneBurst(DIRECTION.sourceFrequency, DIRECTION.sourceSeconds, DIRECTION.sourceAmplitude), ears: number[] = [];
  for (let step = 0; step < DIRECTION.ticks * 14; step++) {
    const value = quiet ? 0 : Math.fround(DIRECTION.schedules.reduce((sum, start) => sum + (pulse[step - start] ?? 0), 0));
    cpu.advance(value ? [{ cell: (source.y + offset) * size + source.x + offset, component: 0, value }] : []);
    for (const ear of directionEars(trial, Math.floor(step / 14))) ears.push(cpu.sample(ear.x + offset, ear.y + offset));
  }
  cpu.assertFinite(); const hash = createHash('sha256');
  let inactiveClassesZero = true, everyFieldZero = true;
  for (const [key, values] of Object.entries(cpu.state)) {
    hash.update(key).update(Buffer.from(values.buffer, values.byteOffset, values.byteLength));
    for (let i = 0; i < values.length; i++) {
      if (values[i] !== 0) everyFieldZero = false;
      if (i >= size * size && values[i] !== 0) inactiveClassesZero = false;
    }
  }
  return { ...directionObservation(trial, ears), ears, finalFieldHash: hash.digest('hex'), inactiveClassesZero, everyFieldZero };
}
