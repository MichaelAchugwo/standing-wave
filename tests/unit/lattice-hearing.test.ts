import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { PIPE, PIPE_CORRIDOR, pipeMaterials, pipeCorridorMaterials } from '../../tools/physics/pipe-geometry';
import { LATTICE, assessLattice, latticeObservations, type LatticeArm } from '../../tools/perception/lattice-fixture';
import { measuredPipeDip } from '../../tools/physics/pipe-report';

function syntheticSpectrum(enclosure?: string) {
  const curve = [9.6, 12, 12.5, 12.75, 13, 13.25, 13.5, 14, 15, 16, 17, 18, 19, 20].map((frequency) => ({ frequency, ratio: frequency === 16 ? 0.001 : 1 }));
  return { id: 'P3', measured: { squareLattice: true, rigidPipes: true, rows: 8, dipCenterRelativeError: 0, referenceFrequencyRatio: 0.6, dipDepthDb: 30 },
    details: { ...(enclosure === undefined ? {} : { enclosure }), config: { width: 256, height: 192, halo: 32 }, spacingCells: 12, radiusCells: 4.2,
      rows: 8, columns: 10, firstCenter: [72, 42], curve, dip: curve[9]! } };
}

it('binds the measured hearing pair to the same enclosure, including historical open reports', () => {
  expect(measuredPipeDip(syntheticSpectrum(), 'open')).toBe(16);
  expect(measuredPipeDip(syntheticSpectrum('corridor'), 'corridor')).toBe(16);
  expect(() => measuredPipeDip(syntheticSpectrum(), 'corridor')).toThrow();
  expect(() => measuredPipeDip(syntheticSpectrum('corridor'), 'open')).toThrow();
  expect(() => measuredPipeDip(syntheticSpectrum('unknown'), 'open')).toThrow();
});
it('rejects incomplete, nonfinite or mismatched pipe spectra and failed transmission criteria', () => {
  const incomplete = syntheticSpectrum(); incomplete.details.curve.pop();
  expect(() => measuredPipeDip(incomplete, 'open')).toThrow();
  const nonfinite = syntheticSpectrum(); nonfinite.details.curve[0]!.ratio = NaN;
  expect(() => measuredPipeDip(nonfinite, 'open')).toThrow();
  const geometry = syntheticSpectrum(); geometry.details.radiusCells = 5;
  expect(() => measuredPipeDip(geometry, 'open')).toThrow();
  const minimum = syntheticSpectrum(); minimum.details.dip = minimum.details.curve[1]!;
  expect(() => measuredPipeDip(minimum, 'open')).toThrow();
  const failed = syntheticSpectrum(); failed.measured.dipDepthDb = 0;
  expect(() => measuredPipeDip(failed, 'open')).toThrow();
});

function ears(loud: boolean) {
  return Array.from({ length: LATTICE.ticks * 28 }, (_, i) => i < 8 * 28 ? loud ? 0.001 : 0.0000001 : 0);
}
function syntheticArms(): LatticeArm[] {
  return [false, true].flatMap((lattice) => [13, 7.8].map((frequency) => ({ frequency, lattice, amplitude: 0.02, steps: 3360,
    sourcePattern: 'point' as const, enclosure: 'open' as const, emitters: [{ cell: 24624, weight: 1 }],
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
it('closes both outside-array paths with matched corridor walls without changing any pipe cell', () => {
  const original = pipeMaterials(), corridor = pipeCorridorMaterials(true), control = pipeCorridorMaterials(false);
  for (let cell = 0; cell < original.length; cell++) {
    const y = Math.floor(cell / PIPE.width), wall = y === PIPE_CORRIDOR.top || y === PIPE_CORRIDOR.bottom;
    expect(corridor[cell]).toBe(wall ? 1 : original[cell]); expect(control[cell]).toBe(wall ? 1 : 0);
  }
  const arms = syntheticArms(); arms[3]!.enclosure = 'corridor';
  expect(() => assessLattice(arms, 13)).toThrow();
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
