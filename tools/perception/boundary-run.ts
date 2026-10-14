import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { DIRECTION, directionCorpus, directionSource, referenceField, relativeDifferenceEnergy } from './direction-reference';

const [input, output] = process.argv.slice(2);
if (!input || !output || process.argv.length !== 4) throw new Error('Usage: boundary-run.ts frozen-direction.json unused-output.json');
const bytes = await readFile(input), inputHash = createHash('sha256').update(bytes).digest('hex');
assert.equal(inputHash, '6866e4f35c9f080b4e7b693f836afa04f7117508b762ae95f23e2cfbcae42f7c', 'Retained original frozen corpus');
const old = JSON.parse(bytes.toString('utf8')) as { count: number; trials: { index: number; angle: number; radius: number; heading: number; sourceX: number; sourceY: number; environments: { echo: boolean; trace: { firstStep: number; left: number[]; right: number[] }[] }[] }[] };
assert.equal(old.count, 200); assert.equal(old.trials.length, 200);
const corpus = directionCorpus();
for (const [index, trial] of old.trials.entries()) {
  for (const key of ['index', 'angle', 'radius', 'heading'] as const) assert.equal(trial[key], corpus[index]![key]);
  assert.deepEqual({ x: trial.sourceX, y: trial.sourceY }, directionSource(corpus[index]!));
}
const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8', windowsHide: true }).trim();
async function fingerprint() {
  const hash = createHash('sha256');
  for (const file of git('ls-files', '-co', '--exclude-standard', '-z').split('\0').filter((p) => /^(src\/(acoustics|core|monster)\/|tools\/perception\/)/.test(p)).sort()) hash.update(file).update('\0').update(await readFile(file)).update('\0');
  return hash.digest('hex');
}
const source = { commit: git('rev-parse', 'HEAD'), fingerprint: await fingerprint() }, references: ReturnType<typeof referenceField>[] = [], started = performance.now();
await mkdir(dirname(output), { recursive: true });
await writeFile(output, JSON.stringify({ status: 'running', source, input, inputHash, protocol: DIRECTION }), { flag: 'wx' });
try {
  for (const size of DIRECTION.referenceSizes) {
    references.push(referenceField(corpus, size));
    await writeFile(output, JSON.stringify({ status: 'running', source, input, inputHash, protocol: DIRECTION, references }));
    console.log(`Completed ${size} × ${size} physical reference for all 200 ear paths.`);
    if (await fingerprint() !== source.fingerprint || git('rev-parse', 'HEAD') !== source.commit) throw new Error('Source changed during boundary references.');
  }
  const trials = corpus.map((trial, index) => {
    const environment = old.trials[index]!.environments.find((e) => !e.echo)!;
    assert.equal(environment.trace.length, DIRECTION.ticks);
    const measured = environment.trace.flatMap((frame, tick) => {
      assert.equal(frame.firstStep, tick * 14 + 1); assert.equal(frame.left.length, 14); assert.equal(frame.right.length, 14);
      return frame.left.flatMap((left, k) => [left, frame.right[k]!]);
    });
    const convergence = relativeDifferenceEnergy(references[0]!.ears[index]!, references[1]!.ears[index]!);
    const boundary = relativeDifferenceEnergy(measured, references[1]!.ears[index]!);
    return { index: trial.index, convergence, boundary };
  });
  const passed = trials.every((t) => t.convergence.energyRatio < DIRECTION.maxReferenceEnergyRatio && t.boundary.energyRatio < DIRECTION.maxBoundaryEnergyRatio);
  const summary = { passed, worstConvergence: Math.max(...trials.map((t) => t.convergence.energyRatio)), worstBoundary: Math.max(...trials.map((t) => t.boundary.energyRatio)) };
  await writeFile(output, JSON.stringify({ status: 'completed', source, input, inputHash, protocol: DIRECTION, durationMs: performance.now() - started, summary, trials, references,
    scope: 'Boundary discrepancy at all saved ears compared with two larger homogeneous references. This is not a reflected-flux measurement or standalone A1 qualification.' }));
  console.log(JSON.stringify(summary)); if (!passed) process.exitCode = 1;
} catch (error) {
  await writeFile(output, JSON.stringify({ status: 'execution-failed', error: String(error), source, input, inputHash, protocol: DIRECTION, references }));
  throw error;
}
