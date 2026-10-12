import { describe, expect, it } from 'vitest';
import { FieldRenderer } from '../../src/audio/field-renderer';
import { sensorTimeline } from '../../src/acoustics/sensors';

describe('field-to-audible mapping', () => {
  for (const mode of ['signed', 'envelope'] as const) it(`${mode} preserves silence, stereo onset, finite limits and sample ordering`, () => {
    const dsp = new FieldRenderer(48000, mode);
    for (let batch = 0; batch < 10; batch++) {
      const data = new Float32Array(28);
      for (let k = 0; k < 14; k++) { const t = batch * 14 + k; data[k * 2] = t >= 20 && t < 60 ? 0.05 * Math.sin(t) : 0; data[k * 2 + 1] = t >= 32 && t < 72 ? 0.05 * Math.sin(t - 12) : 0; }
      dsp.push(batch * 14 + 1, data);
    }
    const left = new Float32Array(8000), right = new Float32Array(8000); dsp.render(left, right);
    const first = (values: Float32Array) => values.findIndex((v) => Math.abs(v) > 0.00001);
    expect(first(left)).toBeGreaterThan(1000); expect(first(right) - first(left)).toBeCloseTo(12 * 48000 / 840, -1);
    expect(left.slice(4500).every((v) => v === 0)).toBe(true);
    expect([...left, ...right].every((v) => Number.isFinite(v) && Math.abs(v) <= 0.4)).toBe(true);
    expect(dsp.underruns).toBe(1);
    dsp.reset(141); dsp.push(141, new Float32Array(28)); dsp.push(155, new Float32Array(28));
    dsp.render(left, right); expect(left.every((v) => v === 0)).toBe(true); expect(right.every((v) => v === 0)).toBe(true);
  });
  it('rejects missing, repeated, nonfinite and overflowing samples rather than skipping them', () => {
    const dsp = new FieldRenderer(44100);
    expect(() => dsp.push(2, new Float32Array(28))).toThrow(); dsp.reset(1);
    const bad = new Float32Array(28); bad[0] = NaN; expect(() => dsp.push(1, bad)).toThrow(); dsp.reset(1);
    for (let i = 0; i < 20; i++) dsp.push(i * 14 + 1, new Float32Array(28));
    expect(() => dsp.push(281, new Float32Array(28))).toThrow(); expect(dsp.queued).toBe(280);
  });
  it('validates every moving sensor before submission and quantizes CPU/GPU coordinates identically', () => {
    const fixed = [{ x: 1.1, y: 2.2 }];
    const timeline = sensorTimeline([[{ x: 1.2, y: 2.3 }], [{ x: 2.1, y: 3.1 }]], fixed, 2, 8, 8);
    expect(timeline[0]![0]!.x).toBe(Math.fround(1.2));
    expect(() => sensorTimeline([[{ x: 8, y: 1 }]], fixed, 1, 8, 8)).toThrow();
    expect(() => sensorTimeline([[]], fixed, 1, 8, 8)).toThrow();
  });
});
