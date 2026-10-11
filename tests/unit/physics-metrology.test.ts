import { expect, test } from 'vitest';
import { fitIntensityPeak } from '../../tools/physics/peak-fit';

test('slit metrology recovers independently synthesized sampled point-source fringes on both sides', () => {
  const d = 30, wavelength = 12, radius = 300, k = 2 * Math.PI / wavelength;
  const field = (x: number, y: number) => {
    let re = 0, im = 0;
    for (const sourceY of [-d / 2, d / 2]) {
      const r = Math.hypot(x, y - sourceY); re += Math.cos(k * r) / Math.sqrt(r); im += Math.sin(k * r) / Math.sqrt(r);
    }
    return [re, im];
  };
  for (const increment of [0.25, 0.125, 0.0625]) {
    const curve = Array.from({ length: Math.round(140 / increment) + 1 }, (_, i) => {
      const degrees = -70 + increment * i, angle = degrees * Math.PI / 180;
      const x = radius * Math.cos(angle), y = radius * Math.sin(angle), ix = Math.floor(x), iy = Math.floor(y), u = x - ix, v = y - iy;
      let re = 0, im = 0;
      for (const [dx, dy, weight] of [[0, 0, (1 - u) * (1 - v)], [1, 0, u * (1 - v)], [0, 1, (1 - u) * v], [1, 1, u * v]]) {
        const value = field(ix + dx!, iy + dy!); re += weight! * value[0]!; im += weight! * value[1]!;
      }
      return { degrees, power: re * re + im * im };
    });
    for (const order of [-2, -1, 1, 2]) for (const halfWindow of [3, 4, 5]) {
      const expectedSin = order * wavelength / d;
      const fit = fitIntensityPeak(curve, Math.asin(expectedSin) * 180 / Math.PI, halfWindow);
      expect(Math.abs(Math.sin(fit.measuredDegrees * Math.PI / 180) / expectedSin - 1)).toBeLessThan(0.005);
    }
  }
});

test('peak fitting reports displaced data rather than the predicted angle and rejects absent maxima', () => {
  const shifted = Array.from({ length: 41 }, (_, i) => ({ degrees: 20 + i * 0.2, power: 100 - (20 + i * 0.2 - 25) ** 2 }));
  expect(fitIntensityPeak(shifted, 24, 4).measuredDegrees).toBeCloseTo(25, 10);
  expect(() => fitIntensityPeak(shifted.map((p) => ({ ...p, power: p.degrees })), 24, 4)).toThrow();
  expect(() => fitIntensityPeak([], 24, 4)).toThrow();
});
