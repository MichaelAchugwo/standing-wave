import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { ACOUSTICS } from '../../src/acoustics/config';
import { toneBurst } from '../../src/acoustics/sources';
import { SeededRng } from '../../src/core/rng';
import { Hearing, HEARING } from '../../src/monster/perception';
import { wrapAngle } from '../../src/monster/contracts';

const args = process.argv.slice(2), count = Number(args.find((x) => x.startsWith('--trials='))?.slice(9) ?? 12);
const output = args.find((x) => x.startsWith('--out='))?.slice(6) ?? 'artifacts/perception/initial-diagnostic.json';
if (args.some((x) => !/^--(?:trials|out)=/.test(x)) || args.length > 2 || !Number.isInteger(count) || count < 1 || count > 200) throw new Error('Usage: npm run test:perception -- [--trials=1..200] [--out=path]');
const seed = 0x51a7e, rng = new SeededRng(seed), width = 96, height = 96, halo = 16;
// Full corpus is fixed independently of the requested diagnostic prefix.
const corpus = Array.from({ length: 200 }, (_, index) => ({ index, angle: rng.nextFloat() * 2 * Math.PI - Math.PI, radius: 1.3 + rng.nextFloat() * 0.9, heading: rng.nextFloat() * 2 * Math.PI - Math.PI }));
const seedCorpusHash = createHash('sha256').update(JSON.stringify(corpus)).digest('hex');
const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { encoding: 'utf8', windowsHide: true }).split('\0').filter((file) => /^(src\/(acoustics|core|monster)\/|tools\/perception\/)/.test(file)).sort();
const fingerprint = createHash('sha256'); for (const file of files) fingerprint.update(file).update('\0').update(await readFile(file)).update('\0');
const pulse = toneBurst(24, 0.14, 0.15), schedules = [14, 504], trials = [];
const started = performance.now();
for (const trial of corpus.slice(0, count)) {
  const sourceX = Math.round(width / 2 + Math.cos(trial.angle) * trial.radius / ACOUSTICS.cellSize), sourceY = Math.round(height / 2 + Math.sin(trial.angle) * trial.radius / ACOUSTICS.cellSize);
  const trueBearing = Math.atan2(sourceY - height / 2, sourceX - width / 2), environments = [];
  for (const echo of [false, true]) {
    const materials = new Uint8Array(width * height);
    if (echo) for (let y = halo + 1; y < height - halo - 1; y++) for (let x = halo + 1; x < width - halo - 1; x++) {
      if (x === halo + 1 || x === width - halo - 2 || y === halo + 1 || y === height - halo - 2) materials[y * width + x] = 1;
    }
    const solver = new CpuAcoustics({ width, height, halo, components: 3, debug: false }, materials), hearing = new Hearing();
    const trace: { firstStep: number; heading: number; left: number[]; right: number[] }[] = [];
    let result: ReturnType<Hearing['consume']> | undefined, detections = 0, peak = 0;
    for (let tick = 0; tick < 54; tick++) {
      const heading = wrapAngle(trial.heading + 0.65 * Math.max(0, Math.min(1, (tick - 18) / 14)));
      const center = { x: width / 2 * ACOUSTICS.cellSize, y: height / 2 * ACOUSTICS.cellSize }, d = HEARING.earSpacing / 2 / ACOUSTICS.cellSize;
      const ear = { x: -Math.sin(heading) * d, y: Math.cos(heading) * d }, left = new Float32Array(14), right = new Float32Array(14);
      for (let k = 0; k < 14; k++) {
        const step = solver.stepIndex, samples = schedules.map((at) => pulse[step - at] ?? 0), value = Math.fround(samples[0]! + samples[1]!);
        solver.advance(value ? [{ cell: sourceY * width + sourceX, component: 0, value }] : []);
        left[k] = solver.sample(Math.fround(width / 2 + ear.x), Math.fround(height / 2 + ear.y));
        right[k] = solver.sample(Math.fround(width / 2 - ear.x), Math.fround(height / 2 - ear.y));
        peak = Math.max(peak, Math.abs(left[k]!), Math.abs(right[k]!));
      }
      const input = { firstStep: tick * 14 + 1, pose: { ...center, heading }, left, right };
      result = hearing.consume(input); if (result.heard) detections++;
      trace.push({ firstStep: input.firstStep, heading, left: [...left], right: [...right] });
    }
    solver.assertFinite();
    // Missing/ambiguous estimates receive a failure penalty, not a measured
    // direction. A large echo penalty/ratio cannot qualify the A2 confusion gate.
    const errorDegrees = result?.bearing === null || result?.bearing === undefined || result.ambiguous ? 180 : Math.abs(wrapAngle(result.bearing - trueBearing)) * 180 / Math.PI;
    environments.push({ echo, result, detections, peak, errorDegrees, trace });
  }
  trials.push({ ...trial, sourceX, sourceY, trueBearing, environments });
  console.log(`Physical hearing ${trial.index + 1}/${count}: open ${environments[0]!.errorDegrees.toFixed(2)}°, echo ${environments[1]!.errorDegrees.toFixed(2)}°`);
}
const median = (values: number[]) => { const sorted = [...values].sort((a, b) => a - b), middle = sorted.length >> 1; return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2; };
const openMedian = median(trials.map((trial) => trial.environments[0]!.errorDegrees)), echoMedian = median(trials.map((trial) => trial.environments[1]!.errorDegrees));
const report = { schemaVersion: 1, scope: 'Unqualified physical diagnostics only; no A1-A4 acceptance, even at 200 trials. Open-boundary/noise qualification and complete gate corpus are pending.', recordedAt: new Date().toISOString(),
  source: { commit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', windowsHide: true }).trim(), fixtureHash: fingerprint.digest('hex') },
  seed, seedCorpusHash, count, config: { width, height, halo, components: 3, sampleRate: 840, steps: 756, scoringTick: 53, headTurnStartTick: 18, headTurnTicks: 14, headTurnRadians: 0.65, sourceFrequency: 24, sourceSeconds: 0.14, sourceAmplitude: 0.15, schedules },
  durationMs: performance.now() - started, openMedian, echoMedian, echoRatio: openMedian > 0 ? echoMedian / openMedian : null, candidateDirectionBudgetMet: openMedian <= 10, trials };
await mkdir(dirname(output), { recursive: true }); await writeFile(output, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ output, openMedian, echoMedian, echoRatio: report.echoRatio, candidateDirectionBudgetMet: report.candidateDirectionBudgetMet, qualified: false }, null, 2));
if (!report.candidateDirectionBudgetMet) process.exitCode = 1;
