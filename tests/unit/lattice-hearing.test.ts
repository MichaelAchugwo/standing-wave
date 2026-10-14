import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { pipeMaterials } from '../../tools/physics/pipe-geometry';
import { LATTICE, assessLattice, latticeObservations, type LatticeArm } from '../../tools/perception/lattice-fixture';

function ears(loud: boolean) {
  return Array.from({ length: LATTICE.ticks * 28 }, (_, i) => i < 8 * 28 ? loud ? 0.001 : 0.0000001 : 0);
}
function syntheticArms(): LatticeArm[] {
  return [false, true].flatMap((lattice) => [13, 7.8].map((frequency) => ({ frequency, lattice, amplitude: 0.02, steps: 3360,
    sourcePattern: 'point' as const, emitters: [{ cell: 24624, weight: 1 }],
    geometryHash: 'synthetic', sourceHash: 'synthetic', finalFieldHash: 'synthetic',
    listeners: LATTICE.listenerY.map((y) => { const samples = ears(!lattice || frequency !== 13); return { y, ears: samples, ...latticeObservations(samples, y) }; }) })));
}

it('retains exactly the previously measured P3 pipe geometry', () => {
  const materials = pipeMaterials();
  // Independently compared byte-for-byte with the original b9d4f20 generator.
  expect(materials.filter((v) => v === 1)).toHaveLength(4560);
  expect(createHash('sha256').update(materials).digest('hex')).toBe('bfbb0ab0aeb9cd368fbf0f298cc353a00d8d32d3d5552edbf68212ca7c5b0da3');
});
it('requires the hearing distinction at every position and positive empty-room controls', () => {
  // Synthetic signals exercise the assessor only, not physical transmission.
  const valid = syntheticArms(); expect(assessLattice(valid, 13).passed).toBe(true);
  const exposed = structuredClone(valid); exposed[2]!.listeners[0]!.ears = ears(true);
  expect(assessLattice(exposed, 13).passed).toBe(false);
  const blind = structuredClone(valid); blind[3]!.listeners[0]!.ears = ears(false);
  expect(assessLattice(blind, 13).passed).toBe(false);
  const noControl = structuredClone(valid); noControl[0]!.listeners[0]!.ears.fill(0);
  expect(assessLattice(noControl, 13).passed).toBe(false);
});
it('rejects unmatched strengths, frequency pairs, positions and incomplete signals', () => {
  const valid = syntheticArms();
  const strength = structuredClone(valid); strength[2]!.amplitude /= 2;
  expect(() => assessLattice(strength, 13)).toThrow();
  const frequency = structuredClone(valid); frequency[3]!.frequency = 9.6;
  expect(() => assessLattice(frequency, 13)).toThrow();
  const position = structuredClone(valid); position[3]!.listeners.pop();
  expect(() => assessLattice(position, 13)).toThrow();
  const source = structuredClone(valid); source[3]!.emitters[0]!.cell++;
  expect(() => assessLattice(source, 13)).toThrow();
  const pattern = structuredClone(valid); pattern[3]!.sourcePattern = 'plane';
  expect(() => assessLattice(pattern, 13)).toThrow();
  const waveform = structuredClone(valid); waveform[3]!.sourceHash = 'changed';
  expect(() => assessLattice(waveform, 13)).toThrow();
  expect(() => assessLattice(valid.slice(1), 13)).toThrow();
  expect(() => latticeObservations([1], 96)).toThrow();
  expect(() => latticeObservations(ears(true), 96, -1)).toThrow();
});
