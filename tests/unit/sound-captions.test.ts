import { expect, it } from 'vitest';
import { SoundCaptions, captionText } from '../../src/game/sound-captions';
import type { SensorBlock } from '../../src/acoustics/sensors';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { toneBurst } from '../../src/acoustics/sources';
import { strings } from '../../src/ui/strings';

function block(firstStep: number, left = [0, 0, 0], right = left): SensorBlock {
  const pressure = new Float32Array(14 * 3), attribution = new Float32Array(14 * 3 * 3);
  for (let k = 0; k < 14; k++) for (const [ear, values] of [left, right].entries()) {
    pressure[k * 3 + ear] = values.reduce((a, b) => a + b, 0);
    values.forEach((v, c) => { attribution[(k * 3 + ear) * 3 + c] = v; });
  }
  return { firstStep, count: 14, sensorCount: 3, pressure, attribution: { components: 3, pressure: attribution } };
}

it('names received sound classes and the louder ear without source or actor data', () => {
  const captions = new SoundCaptions(); captions.advance(block(1, [0, 0.002, 0], [0, 0.0002, 0]));
  expect(captions.snapshot().cues).toEqual([{ kind: 'creature', side: 'left' }]);
  expect(captionText(captions.snapshot().cues)).toBe(`${strings.captionCreature} · ${strings.captionLeft}`);
  const copy = captions.snapshot(); copy.cues[0]!.side = 'right';
  expect(captions.snapshot().cues[0]!.side).toBe('left');
  captions.reset(); captions.advance(block(1, [0, 0, 0.002])); expect(captions.snapshot().cues).toEqual([{ kind: 'world', side: 'both' }]);
});

it('does not reveal quiet, cancelled or weakly mixed sound classes', () => {
  for (const values of [[0, 0, 0], [0.000001, 0, 0], [0.002, -0.002, 0]]) {
    const captions = new SoundCaptions(); captions.advance(block(1, values)); expect(captions.snapshot().cues).toEqual([]);
  }
  const captions = new SoundCaptions(); captions.advance(block(1, [0, 0.0001, 0.01]));
  expect(captions.snapshot().cues).toEqual([{ kind: 'world', side: 'both' }]);
});

it('describes constructive mixtures even when no individual class clears the display threshold', () => {
  const captions = new SoundCaptions(); captions.advance(block(1, [0, 0.002, 0]));
  for (let tick = 1; tick < 30; tick++) captions.advance(block(tick * 14 + 1, [0.002, 0.002, 0.002]));
  expect(captions.snapshot().cues).toEqual([{ kind: 'mixed', side: 'both' }]);
  expect(captionText(captions.snapshot().cues)).toBe(strings.captionMixed);
});

it('ignores all mechanism and creature-ear sensors and never changes sample buffers', () => {
  const a = block(1, [0.002, 0, 0]), b = structuredClone(a), saved = structuredClone(a);
  for (let k = 0; k < 14; k++) { b.pressure[k * 3 + 2] = NaN; b.attribution!.pressure.fill(100, (k * 3 + 2) * 3, (k * 3 + 3) * 3); }
  const x = new SoundCaptions(), y = new SoundCaptions(); x.advance(a); y.advance(b);
  expect(y.snapshot()).toEqual(x.snapshot()); expect(a).toEqual(saved);
});

it('holds short sounds for reading, expires in simulation time and resets all presentation history', () => {
  const captions = new SoundCaptions(); captions.advance(block(1, [0.002, 0, 0]));
  for (let tick = 1; tick < 10; tick++) captions.advance(block(tick * 14 + 1));
  expect(captions.snapshot().cues).toHaveLength(1);
  for (let tick = 10; tick < 100; tick++) captions.advance(block(tick * 14 + 1));
  expect(captions.snapshot().cues).toEqual([]);
  captions.reset(); expect(captions.snapshot()).toEqual({ step: 0, cues: [] });
  captions.advance(block(2941, [0, 0.002, 0])); expect(captions.snapshot().step).toBe(2954);
});

it('rejects incomplete, stale and nonfinite ear input before changing display state', () => {
  const captions = new SoundCaptions(); captions.advance(block(1, [0.002, 0, 0])); const before = captions.snapshot();
  const bad = block(15); bad.pressure[0] = Infinity;
  for (const sample of [block(1), block(29), { ...block(15), count: 13 }, { ...block(15), attribution: undefined }, bad]) {
    expect(() => captions.advance(sample as SensorBlock)).toThrow(); expect(captions.snapshot()).toEqual(before);
  }
});

it('waits for actual propagation to the player ears and labels the arriving class', async () => {
  const cpu = new CpuAcoustics({ width: 64, height: 48, halo: 8, components: 3, debug: false });
  const backend = new CpuAcousticBackend(cpu, [{ x: 40, y: 24 }, { x: 43, y: 24 }, { x: 16, y: 24 }]);
  const sound = toneBurst(18, 0.3, 0.12), captions = new SoundCaptions(); let first = 0;
  for (let tick = 0; tick < 90; tick++) {
    const result = await backend.advance(Array.from({ length: 14 }, (_, i) => {
      const step = tick * 14 + i; return step < sound.length ? [{ cell: 24 * 64 + 16, component: 1, value: sound[step]! }] : [];
    }));
    captions.advance(result);
    if (captions.snapshot().cues.length && first === 0) first = cpu.stepIndex;
    if (tick < 3) expect(captions.snapshot().cues).toEqual([]);
  }
  expect(first).toBeGreaterThan(42); expect(first).toBeLessThan(300);
  expect(captions.snapshot().cues).toEqual([]); cpu.assertFinite();
});

it('names a received high creature call as a cry for a while, and low steps as ordinary creature sounds', () => {
  const tone = (frequency: number, amplitude: number) => (step: number) => amplitude * Math.sin(2 * Math.PI * frequency * step / 840);
  const run = (signal: (step: number) => number, ticks: number, captions = new SoundCaptions(), start = 0) => {
    for (let tick = start; tick < start + ticks; tick++) {
      const pressure = new Float32Array(14 * 3), attribution = new Float32Array(14 * 3 * 3);
      for (let k = 0; k < 14; k++) for (let ear = 0; ear < 2; ear++) { const v = signal(tick * 14 + k); pressure[k * 3 + ear] = v; attribution[(k * 3 + ear) * 3 + 1] = v; }
      captions.advance({ firstStep: tick * 14 + 1, count: 14, sensorCount: 3, pressure, attribution: { components: 3, pressure: attribution } });
    }
    return captions;
  };
  const cry = run(tone(34, 0.01), 20);
  expect(cry.snapshot().cues).toEqual([{ kind: 'creature', side: 'both', tone: 'cry' }]);
  expect(captionText(cry.snapshot().cues)).toBe(strings.captionCreatureCry);
  expect(run(tone(9, 0.01), 30).snapshot().cues).toEqual([{ kind: 'creature', side: 'both' }]);
  expect(run(tone(18, 0.01), 30).snapshot().cues).toEqual([{ kind: 'creature', side: 'both' }]);
  // Steps continuing after the cry read as ordinary sounds once the cry's hold ends.
  run(tone(9, 0.01), 80, cry, 20);
  expect(cry.snapshot().cues).toEqual([{ kind: 'creature', side: 'both' }]);
  // An inaudible cry is never named.
  expect(run(tone(34, 0.00001), 20).snapshot().cues).toEqual([]);
});
