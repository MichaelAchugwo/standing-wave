import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { MASKING, maskingCorpus, assessMasking, type maskingTrial } from './masking-fixture';
import { Hearing, HEARING } from '../../src/monster/perception';
import { hashJson } from '../../src/core/hash';

const [path, output = path ? `${path}.audit.json` : ''] = process.argv.slice(2);
if (!path || process.argv.length > 4) throw new Error('Usage: masking-audit.ts input.json [unused-output.json]');
const bytes = await readFile(path), report = JSON.parse(bytes.toString('utf8')) as {
  protocol: typeof MASKING; hearing: typeof HEARING; corpus: ReturnType<typeof maskingCorpus>; count: number;
  status: string; seedCorpusHash: string; candidatePassed: boolean; qualified: boolean;
  trials: Awaited<ReturnType<typeof maskingTrial>>[];
};
assert.equal(report.status, 'completed'); assert.deepEqual(report.protocol, MASKING); assert.deepEqual(report.hearing, HEARING);
assert.deepEqual(report.corpus, maskingCorpus());
assert.equal(report.seedCorpusHash, createHash('sha256').update(JSON.stringify(report.corpus)).digest('hex'));
assert.ok(Number.isInteger(report.count) && report.count > 0 && report.count <= MASKING.trials);
assert.equal(report.trials.length, report.count); assert.equal(report.qualified, false);
let checkedArms = 0, checkedObservations = 0, reconstructionMaxError = 0, peak = 0;
for (const [index, trial] of report.trials.entries()) {
  assert.equal(trial.machineSeed, report.corpus[index]!.machineSeed);
  const assessment = assessMasking(trial.arms);
  for (const [key, value] of Object.entries(assessment)) assert.deepEqual(trial[key as keyof typeof assessment], value, `Recomputed ${key}`);
  assert.equal(assessment.complete, true);
  for (const arm of trial.arms) {
    assert.equal(arm.sourceHash, await hashJson(arm.sources));
    const hearing = new Hearing();
    for (let tick = 0; tick < MASKING.ticks; tick++) {
      const left = Float32Array.from({ length: 14 }, (_, k) => arm.total[tick * 28 + k * 2]!);
      const right = Float32Array.from({ length: 14 }, (_, k) => arm.total[tick * 28 + k * 2 + 1]!);
      const actual = hearing.consume({ firstStep: tick * 14 + 1, pose: { ...MASKING.listener }, left, right });
      assert.equal(JSON.stringify(actual), JSON.stringify(arm.observations[tick]), `Ear replay ${index}/${arm.name}/${tick}`);
      checkedObservations++;
    }
    for (let i = 0; i < arm.total.length; i++) {
      const sum = Math.fround(arm.attribution[i * 3]! + arm.attribution[i * 3 + 1]! + arm.attribution[i * 3 + 2]!);
      reconstructionMaxError = Math.max(reconstructionMaxError, Math.abs(arm.total[i]! - sum));
      peak = Math.max(peak, Math.abs(arm.total[i]!));
    }
    checkedArms++;
  }
}
assert.equal(report.candidatePassed, report.trials.every((trial) => trial.passed));
assert.ok(peak > 0 && reconstructionMaxError / peak <= 1e-6, 'Total versus independently interpolated classes');
const result = { input: path, inputSha256: createHash('sha256').update(bytes).digest('hex'), auditPassed: true,
  candidatePassed: report.candidatePassed, qualified: false, checkedArms, checkedObservations,
  reconstructionMaxError, reconstructionRelativeError: reconstructionMaxError / peak,
  scope: 'Replays every saved total-ear frame through unchanged hearing; verifies observations, source hashes, matched controls and declared corpus. Does not rerun physics or qualify A1/A3.' };
await writeFile(output, JSON.stringify(result, null, 2), { flag: 'wx' });
console.log(JSON.stringify(result));
