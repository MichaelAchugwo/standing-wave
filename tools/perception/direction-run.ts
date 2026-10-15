import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile, appendFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { platform, release, arch } from 'node:os';
import { DIRECTION, directionCorpus, referenceField, relativeDifferenceEnergy } from './direction-reference';
import { ECHO_HALL, directionObservation, echoDirection, quietDirectionControl, translationControl } from './direction-scenes';
import { ECHO_CANDIDATES, echoCandidate, echoCandidateMaterials, type EchoCandidate } from './echo-candidate-fixture';
import type { GateResult } from '../gates';

const args = process.argv.slice(2), count = Number(args.find((a) => a.startsWith('--trials='))?.slice(9) ?? 200);
const cached = args.find((a) => a.startsWith('--reference='))?.slice(12), output = args.find((a) => a.startsWith('--out='))?.slice(6) ?? 'artifacts/perception/direction.json';
const hall = args.find((a) => a.startsWith('--hall='))?.slice(7) ?? 'north-slot';
if (args.length > 4 || new Set(args.map((a) => a.split('=')[0])).size !== args.length || args.some((a) => !/^--(?:trials|reference|out|hall)=/.test(a))
  || !Number.isInteger(count) || count < 1 || count > 200 || !output || (cached !== undefined && !cached)
  || (hall !== 'legacy-lined' && !ECHO_CANDIDATES.includes(hall as EchoCandidate))) throw new Error('Use --trials=1..200 --reference=optional-development-cache --out=unused-path --hall=legacy-lined|echo-preset');
const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8', windowsHide: true }).trim();
async function fingerprint() {
  const hash = createHash('sha256');
  for (const file of git('ls-files', '-co', '--exclude-standard', '-z').split('\0').filter((p) => /^(src\/(acoustics|core|monster)\/|tools\/perception\/|package(?:-lock)?\.json$)/.test(p)).sort()) hash.update(file).update('\0').update(await readFile(file)).update('\0');
  return hash.digest('hex');
}
const corpus = directionCorpus(), source = { commit: git('rev-parse', 'HEAD'), dirty: !!git('status', '--porcelain'), fingerprint: await fingerprint() };
const { size, halo, originalMinimum, originalMaximum } = ECHO_HALL;
const echoHall = hall === 'legacy-lined' ? ECHO_HALL : { candidate: hall, allocation: { size, halo, originalMinimum, originalMaximum }, materials: [...echoCandidateMaterials(hall as EchoCandidate)] };
const prefix = { schemaVersion: 1, source, protocol: DIRECTION, echoHall, corpus, count, cachedReference: cached ?? null,
  seedCorpusHash: createHash('sha256').update(JSON.stringify(corpus)).digest('hex'),
  environment: { machine: `${platform()} ${release()} ${arch()}`, node: process.version, backend: 'Float32 CPU reference', hardwareAccelerated: false } };
const references: ReturnType<typeof referenceField>[] = [], trials = [], started = performance.now();
let quiet: ReturnType<typeof quietDirectionControl> | undefined;
let echoQuiet: ReturnType<typeof echoCandidate> | undefined;
await mkdir(dirname(output), { recursive: true });
await writeFile(output, JSON.stringify({ ...prefix, status: 'running' }), { flag: 'wx' });
await writeFile(`${output}.jsonl`, '', { flag: 'wx' });
const unchanged = async () => { if (await fingerprint() !== source.fingerprint || git('rev-parse', 'HEAD') !== source.commit) throw new Error('Source changed during direction measurements.'); };
try {
  if (cached) {
    const data = JSON.parse(await readFile(cached, 'utf8')) as { status: string; protocol: typeof DIRECTION; references: ReturnType<typeof referenceField>[] };
    assert.equal(data.status, 'completed'); assert.deepEqual(data.protocol, DIRECTION); references.push(...data.references);
  } else for (const size of DIRECTION.referenceSizes) { references.push(referenceField(corpus, size)); await unchanged(); console.log(`Reference ${size} complete.`); }
  assert.equal(references.length, 2);
  references.forEach((ref, i) => { assert.equal(ref.size, DIRECTION.referenceSizes[i]); assert.equal(ref.halo, 0); assert.equal(ref.components, 3); assert.equal(ref.steps, 756); assert.equal(ref.ears.length, 200); });
  quiet = quietDirectionControl();
  if (hall !== 'legacy-lined') {
    echoQuiet = echoCandidate(corpus[0]!, hall as EchoCandidate, true);
    assert.ok(echoQuiet.everyFieldZero && echoQuiet.inactiveClassesZero && echoQuiet.ears.every((v) => v === 0));
  }
  for (const trial of corpus.slice(0, count)) {
    await unchanged();
    const ears = references[1]!.ears[trial.index]!;
    const convergence = relativeDifferenceEnergy(references[0]!.ears[trial.index]!, ears), translation = translationControl(trial, ears);
    const open = directionObservation(trial, ears), echo = hall === 'legacy-lined' ? echoDirection(trial) : echoCandidate(trial, hall as EchoCandidate);
    if ('inactiveClassesZero' in echo) assert.equal(echo.inactiveClassesZero, true);
    const result = { trial, convergence, translation, open, echo }; trials.push(result);
    await appendFile(`${output}.jsonl`, `${JSON.stringify(result)}\n`);
    if (trials.length % 10 === 0) await writeFile(output, JSON.stringify({ ...prefix, status: 'running', quiet, echoQuiet, references, trials }));
    console.log(JSON.stringify({ index: trial.index, open: open.errorDegrees, echo: echo.errorDegrees, openResolved: open.resolved, echoResolved: echo.resolved, snr: open.sourceDbAboveNoiseFloor, translation: translation.maxError }));
  }
  await unchanged();
} catch (error) {
  await writeFile(output, JSON.stringify({ ...prefix, status: 'execution-failed', error: String(error), quiet, echoQuiet, references, trials })); throw error;
}
const median = (values: number[]) => { const sorted = [...values].sort((a, b) => a - b), n = sorted.length; return n ? n % 2 ? sorted[n >> 1]! : (sorted[n / 2 - 1]! + sorted[n / 2]!) / 2 : null; };
const openMissing = trials.filter((t) => !t.open.resolved).length, echoMissing = trials.filter((t) => !t.echo.resolved).length;
const openMedian = median(trials.flatMap((t) => t.open.errorDegrees === null ? [] : [t.open.errorDegrees]));
const echoMedian = median(trials.flatMap((t) => t.echo.errorDegrees === null ? [] : [t.echo.errorDegrees]));
const noEchoes = quiet!.everyFinalFieldZero && quiet!.earPeak === 0 && trials.every((t) => t.convergence.energyRatio < DIRECTION.maxReferenceEnergyRatio && t.translation.maxError === 0 && t.translation.peak > 0);
const minSnrDb = Math.min(...trials.map((t) => t.open.sourceDbAboveNoiseFloor));
const ratio = openMedian !== null && openMedian > 0 && echoMedian !== null ? echoMedian / openMedian : null;
const complete = count === 200 && !cached;
const openPassed = complete && noEchoes && openMissing === 0 && minSnrDb >= 10 && openMedian !== null && openMedian <= 10;
const echoPassed = openPassed && echoMissing === 0 && ratio !== null && ratio >= 2;
const evidence = { fixtureHash: source.fingerprint, seedCorpusHash: prefix.seedCorpusHash, machine: prefix.environment.machine, browser: 'not-applicable (Node CPU)',
  backend: prefix.environment.backend, adapter: 'not-applicable', rendererKind: 'software' as const, hardwareAccelerated: false, durationMs: performance.now() - started, artifacts: [output] };
const results: GateResult[] = [
  { id: 'A1', status: openPassed ? 'passed' : 'failed', ...(openPassed ? {} : { reason: 'Open direction coverage, reference/silence controls, SNR or estimates failed; cached/prefix runs cannot qualify.' }),
    evidence: { ...evidence, measured: { trials: count, sourceDbAboveNoiseFloor: minSnrDb, noEchoes, medianErrorDegrees: openMedian, unresolved: openMissing } } },
  { id: 'A2', status: echoPassed ? 'passed' : 'failed', ...(echoPassed ? {} : { reason: 'Matched echo ratio or resolved coverage failed, or A1 is not qualified. Missing bearings are not angular errors.' }),
    evidence: { ...evidence, measured: { echoToOpenMedianRatio: ratio, matchedOpenRoomCorpus: true, unresolved: echoMissing } } },
];
const summary = { openMissing, echoMissing, openMedian, echoMedian, ratio, noEchoes, minSnrDb, complete };
await writeFile(output, JSON.stringify({ ...prefix, status: 'completed', durationMs: performance.now() - started, summary, quiet, echoQuiet, results, trials, references,
  scope: 'CPU direction and matched echo fixtures only. A1/P1/P4 and other release prerequisites must be checked by the cumulative verifier; no gameplay/hardware acceptance.' }));
console.log(JSON.stringify({ output, summary, results: results.map((r) => ({ id: r.id, status: r.status })) }));
if (complete ? !openPassed || !echoPassed : !noEchoes || openMissing > 0 || echoMissing > 0 || openMedian === null || openMedian > 10 || ratio === null || ratio < 2) process.exitCode = 1;
