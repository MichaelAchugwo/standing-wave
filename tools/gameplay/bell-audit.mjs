import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import process from 'node:process';
import console from 'node:console';

const [output, ...paths] = process.argv.slice(2);
if (!output || paths.length !== 4) throw new Error('Pass a new output path, then driven, detuned, silent and empty measurement paths.');
const inputs = [], runs = [];
for (const path of paths) {
  const bytes = await readFile(path), run = JSON.parse(bytes);
  if (run.environment !== 'chamber' || !run.unchanged || run.driveTicks !== 360 || run.durationTicks !== 600 || run.sampleRate !== 840 || run.sensorCount !== 4
    || !Array.isArray(run.pressure) || run.pressure.length !== 33600 || !run.pressure.every(Number.isFinite)
    || run.finalPlayer.step !== 8400 || run.finalPlayer.hum || run.finalPlayer.humGain !== 0 || run.finalPlayer.pulses.length
    || run.finalPlayer.moveX !== 0 || run.finalPlayer.moveY !== 0 || run.finalPlayer.distance !== 0) throw new Error(`Invalid complete free-ring record: ${path}`);
  const rms = (sensor, from, to) => {
    let sum = 0; for (let step = from * 840; step < to * 840; step++) sum += run.pressure[step * 4 + sensor] ** 2;
    return Math.sqrt(sum / ((to - from) * 840));
  };
  const measured = Array.from({ length: 4 }, (_, i) => ({ point: run.measurements[i].point,
    firstSecond: rms(i, 0, 1), driven: rms(i, 5, 6), ringEarly: rms(i, 7, 8), ringLate: rms(i, 9, 10) }));
  if (JSON.stringify(measured) !== JSON.stringify(run.measurements)) throw new Error(`Recorded RMS values do not reproduce: ${path}`);
  const expectedInputs = [{ tick: 0, commands: [{ kind: 'hum', held: run.humming, pitch: run.pitch }] }, { tick: 360, commands: [{ kind: 'hum', held: false, pitch: run.pitch }] }];
  if (JSON.stringify(run.inputs) !== JSON.stringify(expectedInputs)) throw new Error(`Unexpected physical commands: ${path}`);
  inputs.push({ path, sha256: createHash('sha256').update(bytes).digest('hex') }); runs.push(run);
}
const [driven, detuned, silent, empty] = runs;
if (runs.some((r) => r.source.fingerprint !== driven.source.fingerprint || r.source.commit !== driven.source.commit || JSON.stringify(r.runner) !== JSON.stringify(driven.runner))
  || runs.slice(0, 3).some((r) => r.fixtureHash !== driven.fixtureHash || r.interior !== 'metal') || empty.interior !== 'empty'
  || empty.fixtureHash === driven.fixtureHash || !driven.humming || !detuned.humming || silent.humming || !empty.humming
  || driven.pitch !== empty.pitch || driven.pitch === detuned.pitch
  || runs.some((r) => JSON.stringify(r.measurements.map((m) => m.point)) !== JSON.stringify(driven.measurements.map((m) => m.point)))) throw new Error('Mismatched bell controls or provenance.');
const d = driven.measurements[3], metrics = {
  buildUp: d.driven / d.firstSecond,
  selectivity: d.driven / detuned.measurements[3].driven,
  retainedRms: d.ringLate / d.driven,
  externalRingRms: driven.measurements[2].ringLate,
  emptyExternalRingRms: empty.measurements[2].ringLate,
  silentPeak: silent.pressure.reduce((max, p) => Math.max(max, Math.abs(p)), 0),
};
const passed = Object.values(metrics).every(Number.isFinite) && metrics.buildUp > 2 && metrics.selectivity > 3 && metrics.retainedRms > 0.1
  && metrics.externalRingRms > 0 && metrics.externalRingRms > metrics.emptyExternalRingRms && metrics.silentPeak === 0;
await writeFile(output, JSON.stringify({ inputs, remeasuredValues: 64, metrics, passed,
  scope: 'Independent total-pressure trace audit of the declared closed-door cavity criteria. No listening, open-door gameplay, GPU or release gate acceptance.' }, null, 2), { flag: 'wx' });
console.log(JSON.stringify({ output, passed, metrics })); if (!passed) process.exitCode = 1;
