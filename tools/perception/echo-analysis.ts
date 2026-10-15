import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { directionObservation, ECHO_HALL } from './direction-scenes';
import { DIRECTION, directionCorpus } from './direction-reference';
import type { HearingObservation } from '../../src/monster/perception';
import { ECHO_CANDIDATES, echoCandidateMaterials, type EchoCandidate } from './echo-candidate-fixture';

const [input, output] = process.argv.slice(2);
if (!input || !output || process.argv.length !== 4) throw new Error('Usage: echo-analysis.ts direction.json unused-output.json');
const bytes = await readFile(input), report = JSON.parse(bytes.toString('utf8')) as {
  status: string; count: number; protocol: typeof DIRECTION; echoHall: unknown;
  corpus: ReturnType<typeof directionCorpus>; trials: { trial: ReturnType<typeof directionCorpus>[number]; echo: { ears: number[]; observations: HearingObservation[]; resolved: boolean } }[];
};
assert.equal(report.status, 'completed'); assert.equal(report.count, 200); assert.equal(report.trials.length, 200);
assert.deepEqual(report.protocol, DIRECTION); assert.deepEqual(report.corpus, directionCorpus());
const candidate = (report.echoHall as { candidate?: unknown } | null)?.candidate;
if (candidate === undefined) assert.deepEqual(report.echoHall, ECHO_HALL);
else {
  assert.ok(typeof candidate === 'string' && ECHO_CANDIDATES.includes(candidate as EchoCandidate));
  const { size, halo, originalMinimum, originalMaximum } = ECHO_HALL;
  assert.deepEqual(report.echoHall, { candidate, allocation: { size, halo, originalMinimum, originalMaximum }, materials: [...echoCandidateMaterials(candidate as EchoCandidate)] });
}
const trials = report.trials.map((entry, index) => {
  assert.deepEqual(entry.trial, report.corpus[index]);
  const replay = directionObservation(entry.trial, entry.echo.ears);
  assert.deepEqual(replay.observations, entry.echo.observations); assert.equal(replay.resolved, entry.echo.resolved);
  const heard = replay.observations.filter((o) => o.heard), lastDetection = heard.at(-1)?.step ?? null;
  const afterSecond = replay.observations.filter((o) => o.step > DIRECTION.schedules[1]!);
  const peakContrast = Math.max(...afterSecond.map((o) => o.signalRms ** 2 / o.noiseRms ** 2));
  return { index, resolved: replay.resolved, errorDegrees: replay.errorDegrees, lastDetection,
    lastDetectionAge: lastDetection === null ? null : 756 - lastDetection,
    secondBurstDetected: afterSecond.some((o) => o.heard), peakSecondIntervalPowerContrast: peakContrast,
    everResolved: replay.observations.some((o) => o.bearing !== null && !o.ambiguous) };
});
const missing = trials.filter((t) => !t.resolved);
const summary = { trials: trials.length, replayedObservations: 200 * DIRECTION.ticks, missing: missing.length,
  missingWithExpiredDetection: missing.filter((t) => t.lastDetectionAge !== null && t.lastDetectionAge > 168).length,
  missingWithoutSecondDetection: missing.filter((t) => !t.secondBurstDetected).length,
  missingNeverResolved: missing.filter((t) => !t.everResolved).length };
await writeFile(output, JSON.stringify({ input, inputSha256: createHash('sha256').update(bytes).digest('hex'), layout: candidate ?? 'legacy-lined', summary, trials,
  scope: 'Independent replay and timing/contrast analysis of retained ears. No new physical solve, detector correction or A2 qualification.' }, null, 2), { flag: 'wx' });
console.log(JSON.stringify(summary));
