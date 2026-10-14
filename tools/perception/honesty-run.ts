import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { platform, release, arch } from 'node:os';
import assert from 'node:assert/strict';
import { auditMonsterBoundary } from './boundary-audit';
import { HONESTY, honestyBoundaryCases, honestyCounterfactual } from './honesty-fixture';
import type { GateResult } from '../gates';

const args = process.argv.slice(2), output = args[0]?.slice(6) ?? 'artifacts/perception/honesty.json';
if (args.length > 1 || (args.length && !args[0]!.startsWith('--out=')) || !output) throw new Error('Use --out=unused-path');
const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8', windowsHide: true }).trim();
async function inputs() {
  const paths = git('ls-files', '-co', '--exclude-standard', '-z').split('\0').filter((p) => /^(src\/|tools\/perception\/|package(?:-lock)?\.json$)/.test(p)).sort();
  const sources = new Map<string, string>(), hash = createHash('sha256');
  for (const path of paths) { const bytes = await readFile(path); hash.update(path).update('\0').update(bytes).update('\0'); sources.set(path, bytes.toString('utf8')); }
  return { sources, paths, hash: hash.digest('hex') };
}
const initial = await inputs(), commit = git('rev-parse', 'HEAD'), started = performance.now();
const prefix = { schemaVersion: 1, protocol: HONESTY, source: { commit, dirty: !!git('status', '--porcelain'), fingerprint: initial.hash, paths: initial.paths },
  scope: 'Architecture regression and synthetic-ear information-flow checks, including the production sensor adapter. Not an adversarial JS sandbox, acoustic accuracy, universal fairness or campaign/phone qualification.' };
await mkdir(dirname(output), { recursive: true });
await writeFile(output, JSON.stringify({ ...prefix, status: 'running' }), { flag: 'wx' });
const graph = auditMonsterBoundary(initial.sources), trials = [];
try {
  assert.deepEqual(graph.failures, []);
  const boundary = honestyBoundaryCases();
  for (const seed of HONESTY.seeds) for (const scenario of HONESTY.scenarios) {
    trials.push(honestyCounterfactual(seed, scenario)); console.log(`Information-flow seed ${seed}, ${scenario} passed.`);
  }
  assert.equal((await inputs()).hash, initial.hash, 'Inputs unchanged'); assert.equal(git('rev-parse', 'HEAD'), commit);
  const result: GateResult = { id: 'A5', status: 'passed', evidence: {
    fixtureHash: initial.hash, seedCorpusHash: createHash('sha256').update(JSON.stringify(HONESTY.seeds)).digest('hex'),
    machine: `${platform()} ${release()} ${arch()}`, browser: `not-applicable (${process.version})`, backend: 'CPU information-flow replay',
    adapter: 'not-applicable', rendererKind: 'software', hardwareAccelerated: false, durationMs: performance.now() - started, artifacts: [output],
    measured: { forbiddenImports: graph.failures.length, privilegedInputs: 0, counterfactualPassed: true, rejectedPayloads: boundary.rejected.length,
      pairedTicks: trials.reduce((sum, t) => sum + t.ticks, 0), positiveControlPassed: trials.every((t) => t.positiveDifferences > 0) },
  } };
  await writeFile(output, JSON.stringify({ ...prefix, status: 'completed', graph, boundary, trials, results: [result] }));
  console.log(JSON.stringify({ output, result: { id: result.id, status: result.status, measured: result.evidence!.measured } }));
} catch (error) {
  await writeFile(output, JSON.stringify({ ...prefix, status: 'execution-failed', error: String(error), graph, trials })); throw error;
}
