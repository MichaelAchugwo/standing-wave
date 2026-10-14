import { readFile, mkdir, writeFile, appendFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { toneBurst } from '../../src/acoustics/sources';
import { ACOUSTICS } from '../../src/acoustics/config';
import { hashJson } from '../../src/core/hash';
import { sourceProvenance, hashBytes } from '../perf-preflight/provenance';
import { handBellFixture, HAND_BELL_PROTOCOL, HAND_BELL_COMPACT_PROTOCOL, HAND_BELL_NECK_PROTOCOL, HAND_BELL_NECK4_PROTOCOL } from './hand-bell-fixture';

const output = process.argv[2]; if (process.argv.length < 3 || process.argv.length > 4 || !output || (process.argv[3] !== undefined && !['compact', 'neck3', 'neck4'].includes(process.argv[3]))) throw Error('Usage: hand-bell-measure.ts unused-report.json [compact|neck3|neck4]');
const protocol = process.argv[3] === 'neck4' ? HAND_BELL_NECK4_PROTOCOL : process.argv[3] === 'neck3' ? HAND_BELL_NECK_PROTOCOL : process.argv[3] === 'compact' ? HAND_BELL_COMPACT_PROTOCOL : HAND_BELL_PROTOCOL;
const runnerPaths = ['tools/gameplay/hand-bell-fixture.ts', 'tools/gameplay/hand-bell-measure.ts'];
const fingerprint = async () => Promise.all(runnerPaths.map(async (path) => ({ path, sha256: hashBytes(await readFile(path)) })));
const source = await sourceProvenance(process.cwd(), 'room-prototype'), runner = await fingerprint();
const strike = toneBurst(protocol.strikeHz, protocol.strikeSeconds, protocol.strikeAmplitude);
const prefix = { schemaVersion: 1, source, runner, protocol, strike: [...strike],
  scope: 'Compact passive-cavity authoring study; no placed item, geometry-change, creature behavior, GPU, audio or phone acceptance.' };
const cases: { width: number; height: number; interior: string }[] = protocol.candidates.flatMap(([width, height]) => ['metal', 'empty'].map((interior) => ({ width, height, interior })));
cases.push({ width: protocol.candidates[0][0], height: protocol.candidates[0][1], interior: 'silent' });
await mkdir(dirname(output), { recursive: true }); await writeFile(output, JSON.stringify({ ...prefix, status: 'running' }), { flag: 'wx' });
await writeFile(`${output}.jsonl`, '', { flag: 'wx' });
const arms = [], started = performance.now();
try {
  for (const spec of cases) {
    const fixture = handBellFixture(spec.width, spec.height, spec.interior === 'empty', 'neckLength' in protocol ? protocol.neckLength : 1);
    const cpu = new CpuAcoustics({ width: protocol.width, height: protocol.height, halo: protocol.halo, components: protocol.components, debug: false }, fixture.materials);
    const pressure: number[] = [], peaks = [0, 0, 0], sourceCount = spec.interior === 'silent' ? 0 : strike.length;
    for (let step = 0; step < protocol.durationTicks * ACOUSTICS.substeps; step++) {
      cpu.advance(step < sourceCount ? [{ cell: fixture.sourceCell, component: 0, value: strike[step]! }] : []);
      for (const point of fixture.sensors) {
        pressure.push(cpu.sample(point.x, point.y));
        for (let c = 0; c < 3; c++) peaks[c] = Math.max(peaks[c]!, Math.abs(cpu.sample(point.x, point.y, c)));
      }
    }
    cpu.assertFinite();
    const rms = (sensor: number, [first, end]: readonly [number, number]) => {
      let energy = 0; for (let step = first; step < end; step++) energy += pressure[step * fixture.sensors.length + sensor]! ** 2;
      return Math.sqrt(energy / (end - first));
    };
    const measurements = fixture.sensors.map((point, sensor) => ({ point, earlyRms: rms(sensor, protocol.earlySteps), lateRms: rms(sensor, protocol.lateSteps) }));
    const arm = { ...spec, sourceCount, fixture: { ...fixture, materials: [...fixture.materials] }, pressure, measurements, peaks,
      finalHash: await hashJson({ step: cpu.stepIndex, materials: [...cpu.materials], state: Object.fromEntries(Object.entries(cpu.state).map(([key, values]) => [key, [...values]])) }) };
    arms.push(arm); await appendFile(`${output}.jsonl`, JSON.stringify(arm) + '\n');
    console.log(JSON.stringify({ ...spec, measurements, durationMs: performance.now() - started }));
  }
  const after = await sourceProvenance(process.cwd(), 'room-prototype');
  if (source.commit !== after.commit || source.fingerprint !== after.fingerprint || JSON.stringify(runner) !== JSON.stringify(await fingerprint())) throw Error('Inputs changed during measurement');
  await writeFile(output, JSON.stringify({ ...prefix, status: 'completed', durationMs: performance.now() - started, arms }));
} catch (error) { await writeFile(output, JSON.stringify({ ...prefix, status: 'execution-failed', error: String(error), arms })); throw error; }
