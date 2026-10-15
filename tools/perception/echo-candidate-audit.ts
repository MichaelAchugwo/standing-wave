import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { Hearing, type HearingObservation } from '../../src/monster/perception';
import { wrapAngle } from '../../src/monster/contracts';
import { ACOUSTICS } from '../../src/acoustics/config';
import { DIRECTION, directionCorpus, directionHead, directionSource } from './direction-reference';
import { ECHO_CANDIDATES, echoCandidateMaterials, type EchoCandidate } from './echo-candidate-fixture';
import { ECHO_HALL } from './direction-scenes';

type Trial = ReturnType<typeof directionCorpus>[number];
interface Echo { ears: number[]; observations: HearingObservation[]; resolved: boolean; errorDegrees: number | null; inactiveClassesZero: boolean }
interface Result { candidate: EchoCandidate; materials: number[]; materialHash: string; quiet: { ears: number[]; everyFieldZero: boolean }; trials: { trial: Trial; echo: Echo }[]; summary: unknown }
const [output, ...paths] = process.argv.slice(2);
if (!output || !paths.length) throw Error('Usage: echo-candidate-audit.ts unused-output.json candidate-reports...');
const hash = (value: string | Uint8Array) => createHash('sha256').update(value).digest('hex');
const corpus = directionCorpus(), results = [];
const median = (values: number[]) => { const sorted = [...values].sort((a, b) => a - b), n = sorted.length; return n ? (sorted[Math.floor((n - 1) / 2)]! + sorted[Math.floor(n / 2)]!) / 2 : null; };
function observe(trial: Trial, ears: readonly number[]) {
  assert.equal(ears.length, 1512); assert.ok(ears.every(Number.isFinite));
  const hearing = new Hearing(), observations = [];
  for (let tick = 0; tick < 54; tick++) {
    const left = Float32Array.from({ length: 14 }, (_, k) => ears[tick * 28 + k * 2]!);
    const right = Float32Array.from({ length: 14 }, (_, k) => ears[tick * 28 + k * 2 + 1]!);
    observations.push(hearing.consume({ firstStep: tick * 14 + 1, left, right,
      pose: { x: 48 * ACOUSTICS.cellSize, y: 48 * ACOUSTICS.cellSize, heading: directionHead(trial, tick) } }));
  }
  const final = observations.at(-1)!, resolved = final.bearing !== null && !final.ambiguous, source = directionSource(trial);
  const errorDegrees = resolved ? Math.abs(wrapAngle(final.bearing! - Math.atan2(source.y - 48, source.x - 48))) * 180 / Math.PI : null;
  return { observations, resolved, errorDegrees };
}
for (const path of paths) {
  const bytes = await readFile(path), report = JSON.parse(bytes.toString('utf8')) as { schemaVersion: number; status: string; qualified: boolean; count: number; candidates: EchoCandidate[]; protocol: unknown; allocation: unknown; corpus: Trial[]; referencePath: string; referenceSha256: string; results: Result[] };
  assert.equal(report.schemaVersion, 1); assert.equal(report.status, 'completed'); assert.equal(report.qualified, false);
  const { size, halo, originalMinimum, originalMaximum } = ECHO_HALL;
  assert.ok(isDeepStrictEqual(report.allocation, ECHO_HALL) || isDeepStrictEqual(report.allocation, { size, halo, originalMinimum, originalMaximum }));
  assert.ok(Number.isInteger(report.count) && report.count >= 1 && report.count <= 200);
  assert.deepEqual(report.protocol, DIRECTION); assert.deepEqual(report.corpus, corpus);
  assert.equal(new Set(report.candidates).size, report.candidates.length); assert.equal(report.results.length, report.candidates.length);
  const referenceBytes = await readFile(report.referencePath); assert.equal(hash(referenceBytes), report.referenceSha256);
  const reference = JSON.parse(referenceBytes.toString('utf8')); assert.equal(reference.status, 'completed'); assert.deepEqual(reference.protocol, DIRECTION); assert.deepEqual(reference.corpus, corpus);
  const open = corpus.slice(0, report.count).map((trial) => observe(trial, reference.references[1].ears[trial.index]));
  assert.ok(open.every((o) => o.resolved)); const openMedian = median(open.map((o) => o.errorDegrees!))!, candidates = [];
  for (const [index, candidate] of report.results.entries()) {
    assert.equal(candidate.candidate, report.candidates[index]); assert.ok(ECHO_CANDIDATES.includes(candidate.candidate));
    assert.deepEqual(candidate.materials, [...echoCandidateMaterials(candidate.candidate)]); assert.equal(hash(Uint8Array.from(candidate.materials)), candidate.materialHash);
    assert.equal(candidate.quiet.ears.length, 1512); assert.ok(candidate.quiet.ears.every((v) => v === 0)); assert.equal(candidate.quiet.everyFieldZero, true);
    assert.equal(candidate.trials.length, report.count); const checked = [];
    for (const [i, entry] of candidate.trials.entries()) {
      assert.deepEqual(entry.trial, corpus[i]); const replay = observe(entry.trial, entry.echo.ears);
      assert.deepEqual(replay.observations, entry.echo.observations); assert.equal(replay.resolved, entry.echo.resolved); assert.equal(replay.errorDegrees, entry.echo.errorDegrees);
      assert.equal(entry.echo.inactiveClassesZero, true); checked.push(replay);
    }
    const missing = checked.filter((r) => !r.resolved).length, echoMedian = median(checked.flatMap((r) => r.errorDegrees === null ? [] : [r.errorDegrees]));
    const summary = { missing, openMedian, echoMedian, resolvedSubsetRatio: echoMedian === null ? null : echoMedian / openMedian,
      secondBurstMissing: checked.filter((r) => !r.observations.some((o) => o.step > 504 && o.heard)).length,
      candidateContrast: missing === 0 && echoMedian !== null && echoMedian / openMedian >= 2 };
    assert.deepEqual(candidate.summary, summary); candidates.push({ candidate: candidate.candidate, observations: checked.length * 54, ...summary });
  }
  results.push({ path, sha256: hash(bytes), candidates });
}
await writeFile(output, JSON.stringify({ status: 'reproduced', qualified: false, results,
  scope: 'Saved total ears independently replayed through production Hearing; final scoring, coverage, reference binding, material-map consistency and summaries checked. Does not repropagate fields or independently verify final-field hashes/inactive planes.' }, null, 2), { flag: 'wx' });
console.log(JSON.stringify({ output, results }));
