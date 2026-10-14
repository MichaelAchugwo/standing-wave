import { expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { directionCorpus, directionSource, translateEar, relativeDifferenceEnergy } from '../../tools/perception/direction-reference';

it('preserves the original 200-trial corpus and its first source cell', () => {
  const corpus = directionCorpus();
  expect(corpus).toHaveLength(200);
  expect(createHash('sha256').update(JSON.stringify(corpus)).digest('hex')).toBe('b4ffc4a35968bea205940cfe2ed88cf2d4e1f3027bb8b8001fcb56720b0a1e7e');
  expect(directionSource(corpus[0]!)).toEqual({ x: 51, y: 24 });
});

it('keeps bilinear weights exactly under a large integer translation', () => {
  const position = { x: Math.fround(48.12345), y: Math.fround(48.6789) };
  const shifted = translateEar(position, { x: 51, y: 24 }, 512);
  const sample = (size: number, p: { x: number; y: number }) => {
    const cpu = new CpuAcoustics({ width: size, height: size, halo: 0, components: 3, debug: false });
    const x = Math.floor(p.x), y = Math.floor(p.y);
    for (const [dx, dy, value] of [[0, 0, 0.1234], [1, 0, -0.31], [0, 1, 0.62], [1, 1, 2.1]]) cpu.state.p[(y + dy!) * size + x + dx!] = value!;
    return { exact: cpu.sample(p.x, p.y), roundedAgain: cpu.sample(Math.fround(p.x), Math.fround(p.y)) };
  };
  const local = sample(96, position), reference = sample(512, shifted);
  expect(reference.exact).toBe(local.exact);
  expect(reference.roundedAgain).not.toBe(local.exact);
  expect(relativeDifferenceEnergy([1, 2], [1, 2]).energyRatio).toBe(0);
  expect(() => relativeDifferenceEnergy([1], [0])).toThrow(/Empty/);
  expect(() => relativeDifferenceEnergy([1], [1, 2])).toThrow(/Mismatched/);
  expect(() => relativeDifferenceEnergy([NaN], [1])).toThrow(/Nonfinite/);
});
