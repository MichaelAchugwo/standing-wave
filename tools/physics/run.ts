import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { arch, platform, release } from 'node:os';
import { GATES } from '../gates';
import type { GateResult } from '../gates';
import { stabilityFixture } from './fixtures';
import { absorptionFixture, materialFixture, speedFixture } from './propagation';
import { slitFixture, pipeFixture } from './scattering';
import { cavityFixture, throughputFixture } from './integration';

const args = process.argv.slice(2);
if (args.some((x) => !x.startsWith('--out=')) || args.length > 1) throw new Error('Usage: npm run test:physics -- [--out=path]');
const output = args[0]?.slice(6) ?? `artifacts/physics/${new Date().toISOString().replaceAll(':', '-')}.json`;
const inputs = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { encoding: 'utf8', windowsHide: true }).split('\0')
  .filter((name) => name.startsWith('src/acoustics/') || name.startsWith('tools/physics/') || name === 'docs/PHYSICS.md').sort();
const hash = createHash('sha256');
for (const path of inputs) hash.update(path).update('\0').update(await readFile(path)).update('\0');
const fixtureHash = hash.digest('hex');
const results: GateResult[] = [], measurements = [];
for (const fixture of [stabilityFixture, speedFixture, materialFixture, absorptionFixture, slitFixture, pipeFixture]) {
  const started = performance.now();
  const measurement = fixture(console.log); measurements.push(measurement);
  const gate = GATES.find((x) => x.id === measurement.id)!;
  const failed = gate.criteria.filter((rule) => {
    const value = measurement.measured[rule.metric];
    if (rule.operator === 'eq') return value !== rule.value;
    if (typeof value !== 'number' || !Number.isFinite(value) || typeof rule.value !== 'number') return true;
    switch (rule.operator) {
      case 'lt': return !(value < rule.value);
      case 'lte': return !(value <= rule.value);
      case 'gt': return !(value > rule.value);
      case 'gte': return !(value >= rule.value);
    }
  });
  results.push({ id: measurement.id, status: failed.length ? 'failed' : 'passed',
    ...(failed.length ? { reason: failed.map((x) => x.description).join(' ') } : {}),
    evidence: { fixtureHash, seedCorpusHash: 'not-applicable', machine: `${platform()} ${release()} ${arch()}`, browser: 'not-applicable (Node CPU)',
      backend: 'Float32 CPU reference', adapter: 'not-applicable', rendererKind: 'software', hardwareAccelerated: false,
      durationMs: performance.now() - started, measured: measurement.measured, artifacts: [output] } });
  console.log(`${measurement.id}: ${failed.length ? 'FAILED' : 'passed'} ${JSON.stringify(measurement.measured)}`);
}
const cavity = cavityFixture();
const throughput = throughputFixture();
console.log(`Cavity integration: ${cavity.passed ? 'passed' : 'FAILED'}; CPU throughput: ${Math.round(throughput.cellUpdatesPerSecond)} cell updates/s`);
for (const gate of GATES.filter((x) => x.firstMilestone === 'M1')) if (!results.some((r) => r.id === gate.id)) {
  results.push({ id: gate.id, status: 'not-implemented', reason: 'Fixture implementation is pending; no physics or gameplay acceptance is inferred.' });
}
await mkdir(dirname(output), { recursive: true });
await writeFile(output, JSON.stringify({ schemaVersion: 1, recordedAt: new Date().toISOString(),
  commit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', windowsHide: true }).trim(),
  dirty: execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8', windowsHide: true }).trim().length > 0,
  fixtureHash, inputs, results, measurements, integration: { cavity, throughput } }, null, 2));
console.log(`Physics evidence: ${output}. Unimplemented gates remain explicit.`);
// This command tests implemented fixtures; the cumulative verifier decides milestone completion.
process.exitCode = results.some((x) => x.status === 'failed') || !cavity.passed ? 1 : 0;
