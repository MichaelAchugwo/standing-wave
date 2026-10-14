import { describe, expect, it } from 'vitest';
import { FieldRenderer } from '../../src/audio/field-renderer';
import { sensorTimeline } from '../../src/acoustics/sensors';
import { AudioFlow } from '../../src/audio/flow';

describe('audio producer credit', () => {
  it('bounds both in-transit and queued samples without dropping a block', () => {
    const flow = new AudioFlow(1, FieldRenderer.capacity), dsp = new FieldRenderer(48000);
    for (let i = 0; i < 20; i++) flow.submit(i * 14 + 1);
    expect(flow.pending).toBe(280); expect(flow.available).toBe(false);
    flow.acknowledge(1, 0); // No messages received yet; no credit is released.
    expect(flow.available).toBe(false); expect(() => flow.submit(281)).toThrow();
    for (let i = 0; i < 20; i++) dsp.push(i * 14 + 1, new Float32Array(28));
    flow.acknowledge(dsp.expected, dsp.queued); expect(flow.available).toBe(false);
    dsp.render(new Float32Array(4800), new Float32Array(4800));
    flow.acknowledge(dsp.expected, dsp.queued); expect(flow.available).toBe(true);
    while (flow.available) { const step = dsp.expected; flow.submit(step); dsp.push(step, new Float32Array(28)); }
    expect(flow.pending).toBe(dsp.queued); expect(dsp.failed).toBe(false); expect(dsp.queued).toBeLessThanOrEqual(280);
  });
  it('handles prolonged burst delivery and delayed consumer reports at unchanged sample rate', () => {
    const flow = new AudioFlow(1, 280), dsp = new FieldRenderer(44100);
    let submitted = 0;
    for (let cycle = 0; cycle < 200; cycle++) {
      for (let burst = 0; burst < 30 && flow.available; burst++) {
        const data = new Float32Array(28).fill(0.001);
        flow.submit(dsp.expected); dsp.push(dsp.expected, data); submitted++;
      }
      dsp.render(new Float32Array(700 + cycle % 4 * 900), new Float32Array(700 + cycle % 4 * 900));
      if (cycle % 3 === 0) flow.acknowledge(dsp.expected, dsp.queued);
      expect(dsp.queued).toBeLessThanOrEqual(280); expect(dsp.failed).toBe(false);
    }
    expect(submitted).toBeGreaterThan(200); expect(dsp.expected).toBe(1 + submitted * 14);
    expect(dsp.nonzero).toBeGreaterThan(0);
  });
  it('rejects impossible or backward acknowledgments and out-of-order submissions', () => {
    const flow = new AudioFlow(1001, 280); flow.submit(1001); flow.acknowledge(1015, 10);
    for (const [expected, queued] of [[1001, 0], [1029, 0], [1015, -1], [1015, NaN], [1015, 281]]) expect(() => flow.acknowledge(expected!, queued!)).toThrow();
    expect(() => flow.submit(1001)).toThrow(); expect(flow.pending).toBe(10);
    flow.submit(1015); expect(flow.pending).toBe(24);
  });
});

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
    expect(() => dsp.push(2, new Float32Array(28))).toThrow('Discontinuous audio block'); dsp.reset(1);
    const bad = new Float32Array(28); bad[0] = NaN; expect(() => dsp.push(1, bad)).toThrow(); dsp.reset(1);
    for (let i = 0; i < 20; i++) dsp.push(i * 14 + 1, new Float32Array(28));
    expect(() => dsp.push(281, new Float32Array(28))).toThrow('Audio queue overflow'); expect(dsp.queued).toBe(280);
  });
  it('validates every moving sensor before submission and quantizes CPU/GPU coordinates identically', () => {
    const fixed = [{ x: 1.1, y: 2.2 }];
    const timeline = sensorTimeline([[{ x: 1.2, y: 2.3 }], [{ x: 2.1, y: 3.1 }]], fixed, 2, 8, 8);
    expect(timeline[0]![0]!.x).toBe(Math.fround(1.2));
    expect(() => sensorTimeline([[{ x: 8, y: 1 }]], fixed, 1, 8, 8)).toThrow();
    expect(() => sensorTimeline([[]], fixed, 1, 8, 8)).toThrow();
  });
});
