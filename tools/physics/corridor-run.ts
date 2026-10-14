import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { pipeFixture } from './scattering';
import { PIPE_CORRIDOR } from './pipe-geometry';
import { GATES } from '../gates';

const [output] = process.argv.slice(2);
if (!output || process.argv.length !== 3) throw new Error('Usage: corridor-run.ts unused-output.json');
const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8', windowsHide: true }).trim();
async function fingerprint() {
  const hash = createHash('sha256');
  for (const path of git('ls-files', '-co', '--exclude-standard', '-z').split('\0').filter((p) => /^(src\/|tools\/physics\/|package(?:-lock)?\.json$)/.test(p)).sort()) hash.update(path).update('\0').update(await readFile(path)).update('\0');
  return hash.digest('hex');
}
const source = { commit: git('rev-parse', 'HEAD'), fingerprint: await fingerprint() }, started = performance.now();
const prefix = { source, corridor: PIPE_CORRIDOR, qualified: false, scope: 'Full P3 spectrum for a diagnostic corridor layout. Original open-layout P3 and A4 defaults remain unchanged; a passing spectrum alone cannot qualify finite point-source hearing or gameplay.' };
await mkdir(dirname(output), { recursive: true }); await writeFile(output, JSON.stringify({ ...prefix, status: 'running' }), { flag: 'wx' });
try {
  const measurement = pipeFixture(console.log, undefined, 'corridor');
  assert.equal(await fingerprint(), source.fingerprint); assert.equal(git('rev-parse', 'HEAD'), source.commit);
  const failures = GATES.find((g) => g.id === 'P3')!.criteria.filter((c) => {
    const value = measurement.measured[c.metric];
    if (c.operator === 'eq') return value !== c.value;
    if (typeof value !== 'number' || !Number.isFinite(value)) return true;
    return c.operator === 'gte' ? value < Number(c.value) : value > Number(c.value);
  }).map((c) => c.metric);
  await writeFile(output, JSON.stringify({ ...prefix, status: 'completed', durationMs: performance.now() - started, measurement, failures }));
  console.log(JSON.stringify({ output, measured: measurement.measured, failures, qualified: false })); if (failures.length) process.exitCode = 1;
} catch (error) { await writeFile(output, JSON.stringify({ ...prefix, status: 'execution-failed', error: String(error) })); throw error; }
