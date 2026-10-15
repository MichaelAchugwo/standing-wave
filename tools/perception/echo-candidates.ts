import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile, mkdir, appendFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { DIRECTION, directionCorpus } from './direction-reference';
import { directionObservation, ECHO_HALL } from './direction-scenes';
import { ECHO_CANDIDATES, echoCandidate, echoCandidateMaterials, type EchoCandidate } from './echo-candidate-fixture';

const [referencePath, output, countArg = '16', ...names] = process.argv.slice(2), count = Number(countArg);
if (!referencePath || !output || !Number.isInteger(count) || count < 1 || count > 200 || names.some((n) => !ECHO_CANDIDATES.includes(n as EchoCandidate))) throw Error('Usage: echo-candidates.ts saved-direction.json unused-output.json [1..200] [moss north north-broken opposed-broken corner north-window north-slot]');
const candidates = names.length ? [...new Set(names)] as EchoCandidate[] : [...ECHO_CANDIDATES];
const referenceBytes = await readFile(referencePath), reference = JSON.parse(referenceBytes.toString('utf8'));
const corpus = directionCorpus(); assert.equal(reference.status, 'completed'); assert.deepEqual(reference.protocol, DIRECTION); assert.deepEqual(reference.corpus, corpus);
assert.equal(reference.references[1].size, 640); assert.equal(reference.references[1].ears.length, 200);
const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8', windowsHide: true }).trim();
const hash = (value: Uint8Array | string) => createHash('sha256').update(value).digest('hex');
async function fingerprint() {
  const h = createHash('sha256');
  for (const path of git('ls-files', '-co', '--exclude-standard', '-z').split('\0').filter((p) => /^(src\/(acoustics|core|monster)\/|tools\/perception\/|package(?:-lock)?\.json$)/.test(p)).sort()) h.update(path).update('\0').update(await readFile(path)).update('\0');
  return h.digest('hex');
}
const source = { commit: git('rev-parse', 'HEAD'), fingerprint: await fingerprint() };
const { size, halo, originalMinimum, originalMaximum } = ECHO_HALL;
const prefix = { schemaVersion: 1, qualified: false, source, protocol: DIRECTION, allocation: { size, halo, originalMinimum, originalMaximum }, corpus, count, candidates,
  referencePath, referenceSha256: hash(referenceBytes), seedCorpusHash: hash(JSON.stringify(corpus)),
  scope: 'Development geometry screen against retained open ears. Fixed detector, source, corpus, head turn and scoring. Cached references cannot qualify A1/A2; no gameplay, GPU, phone or performance acceptance.' };
const median = (values: number[]) => { const a = [...values].sort((a, b) => a - b), n = a.length; return n ? n % 2 ? a[n >> 1]! : (a[n / 2 - 1]! + a[n / 2]!) / 2 : null; };
const open = corpus.slice(0, count).map((trial) => directionObservation(trial, reference.references[1].ears[trial.index]));
assert.ok(open.every((o) => o.resolved)); const openMedian = median(open.map((o) => o.errorDegrees!))!;
const results = [], started = performance.now();
await mkdir(dirname(output), { recursive: true }); await writeFile(output, JSON.stringify({ ...prefix, status: 'running' }), { flag: 'wx' });
await writeFile(`${output}.jsonl`, '', { flag: 'wx' });
try {
  for (const candidate of candidates) {
    const materials = [...echoCandidateMaterials(candidate)], quiet = echoCandidate(corpus[0]!, candidate, true), trials = [];
    assert.ok(quiet.everyFieldZero && quiet.ears.every((v) => v === 0));
    for (const trial of corpus.slice(0, count)) {
      const echo = echoCandidate(trial, candidate); assert.ok(echo.inactiveClassesZero);
      trials.push({ trial, echo }); await appendFile(`${output}.jsonl`, `${JSON.stringify({ candidate, trial, echo })}\n`);
      assert.equal(await fingerprint(), source.fingerprint); assert.equal(git('rev-parse', 'HEAD'), source.commit);
      if (trials.length % 20 === 0) console.log(JSON.stringify({ candidate, completed: trials.length, count }));
    }
    const missing = trials.filter((t) => !t.echo.resolved).length, echoMedian = median(trials.flatMap((t) => t.echo.errorDegrees === null ? [] : [t.echo.errorDegrees]));
    const summary = { missing, openMedian, echoMedian, resolvedSubsetRatio: echoMedian === null ? null : echoMedian / openMedian,
      secondBurstMissing: trials.filter((t) => !t.echo.observations.some((o) => o.step > 504 && o.heard)).length,
      candidateContrast: missing === 0 && echoMedian !== null && echoMedian / openMedian >= 2 };
    results.push({ candidate, materials, materialHash: hash(Uint8Array.from(materials)), quiet, summary, trials });
    await writeFile(output, JSON.stringify({ ...prefix, status: 'running', results })); console.log(JSON.stringify({ candidate, ...summary }));
  }
  await writeFile(output, JSON.stringify({ ...prefix, status: 'completed', durationMs: performance.now() - started, results }));
} catch (error) { await writeFile(output, JSON.stringify({ ...prefix, status: 'execution-failed', error: String(error), results })); throw error; }
