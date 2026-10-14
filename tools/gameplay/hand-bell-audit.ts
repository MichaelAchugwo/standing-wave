import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { toneBurst } from '../../src/acoustics/sources';
import { handBellFixture, HAND_BELL_PROTOCOL, HAND_BELL_COMPACT_PROTOCOL, HAND_BELL_NECK_PROTOCOL, HAND_BELL_NECK4_PROTOCOL } from './hand-bell-fixture';

interface Arm { width: number; height: number; interior: string; sourceCount: number; fixture: { materials: number[]; sensors: { x: number; y: number }[]; sourceCell: number; bounds: unknown; footprintMeters: unknown }; pressure: number[]; peaks: number[]; finalHash: string; measurements: { point: { x: number; y: number }; earlyRms: number; lateRms: number }[] }
const input = process.argv[2]; if (process.argv.length !== 3 || !input) throw Error('Usage: hand-bell-audit.ts report.json');
const raw = await readFile(input), report = JSON.parse(raw.toString('utf8')) as { schemaVersion: number; status: string; protocol: typeof HAND_BELL_PROTOCOL | typeof HAND_BELL_COMPACT_PROTOCOL | typeof HAND_BELL_NECK_PROTOCOL | typeof HAND_BELL_NECK4_PROTOCOL; strike: number[]; arms: Arm[] };
const protocol = 'neckLength' in report.protocol ? report.protocol.neckLength === 4 ? HAND_BELL_NECK4_PROTOCOL : HAND_BELL_NECK_PROTOCOL : report.protocol.candidates[0]?.[0] === 2 ? HAND_BELL_COMPACT_PROTOCOL : HAND_BELL_PROTOCOL;
assert.equal(report.schemaVersion, 1); assert.equal(report.status, 'completed'); assert.deepEqual(report.protocol, protocol);
assert.deepEqual(report.strike, [...toneBurst(18, 0.3, 0.12)]);
const expected = protocol.candidates.flatMap(([w, h]) => ['metal', 'empty'].map((kind) => [w, h, kind])); expected.push([protocol.candidates[0][0], protocol.candidates[0][1], 'silent']);
assert.deepEqual(report.arms.map((a) => [a.width, a.height, a.interior]), expected);
function stats(trace: number[], sensor: number, range: readonly [number, number]) {
  const values = Array.from({ length: range[1] - range[0] }, (_, i) => trace[(i + range[0]) * 4 + sensor]!);
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const rms = Math.sqrt(values.reduce((a, b) => a + b * b, 0) / values.length);
  const acRms = Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length);
  return { mean, rms, acRms, values };
}
function peakHz(values: number[]) {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const power = (hz: number) => { let re = 0, im = 0; for (let i = 0; i < values.length; i++) { const value = values[i]! - mean, phase = 2 * Math.PI * hz * i / 840; re += value * Math.cos(phase); im += value * Math.sin(phase); } return re * re + im * im; };
  let best = 0, hz = 0;
  for (let f = 1; f <= 420; f++) { const p = power(f); if (p > best) { best = p; hz = f; } }
  const centre = hz; for (let f = Math.max(0.5, centre - 1); f <= Math.min(420, centre + 1); f += 0.05) { const p = power(f); if (p > best) { best = p; hz = f; } }
  return hz;
}
const summaries = [];
for (const arm of report.arms) {
  const f = handBellFixture(arm.width, arm.height, arm.interior === 'empty', 'neckLength' in protocol ? protocol.neckLength : 1);
  assert.deepEqual(arm.fixture, { ...f, materials: [...f.materials] });
  assert.equal(arm.sourceCount, arm.interior === 'silent' ? 0 : report.strike.length);
  assert.equal(arm.pressure.length, 5292 * 4); assert(arm.pressure.every(Number.isFinite)); assert.match(arm.finalHash, /^[a-f0-9]{64}$/);
  assert.deepEqual(arm.peaks.slice(1), [0, 0]); assert.equal(arm.peaks[0], Math.max(...arm.pressure.map(Math.abs)));
  const measurements = f.sensors.map((point, sensor) => ({ point, earlyRms: stats(arm.pressure, sensor, protocol.earlySteps).rms, lateRms: stats(arm.pressure, sensor, protocol.lateSteps).rms }));
  assert.deepEqual(arm.measurements, measurements);
  if (arm.interior === 'silent') { assert(arm.pressure.every((p) => p === 0)); continue; }
  if (arm.interior !== 'metal') continue;
  const empty = report.arms.find((a) => a.width === arm.width && a.height === arm.height && a.interior === 'empty')!;
  const probes = [2, 3].map((sensor) => {
    const early = stats(arm.pressure, sensor, protocol.earlySteps), late = stats(arm.pressure, sensor, protocol.lateSteps), control = stats(empty.pressure, sensor, protocol.lateSteps);
    return { sensor, earlyRms: early.rms, lateRms: late.rms, lateAcRms: late.acRms, acFraction: late.acRms / late.rms,
      retained: late.rms / early.rms, overEmpty: late.rms / control.rms, peakHz: peakHz(late.values) };
  });
  const c = protocol.criteria, physicalTarget = probes.every((p) => p.retained >= c.lateToEarlyMin && p.overEmpty >= c.lateToEmptyMin && p.lateRms >= c.farLateRmsMin && p.peakHz <= c.maxPeakHz);
  summaries.push({ width: arm.width, height: arm.height, footprintMeters: f.footprintMeters, probes, physicalTarget,
    oscillatoryTail: probes.every((p) => p.acFraction >= 0.9) });
}
const result = { input, sha256: createHash('sha256').update(raw).digest('hex'), passed: true, physicalTargetCount: summaries.filter((s) => s.physicalTarget).length, summaries,
  scope: 'Independent saved-trace RMS and full-band peak analysis; no second physical solve, placement or audible-quality qualification. Oscillatory fraction is an additional diagnostic, not a changed original criterion.' };
await writeFile(`${input}.audit.json`, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' }); console.log(JSON.stringify(result));
