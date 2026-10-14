import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { PIPE_CORRIDOR } from '../physics/pipe-geometry';
import { measuredPipeDip } from '../physics/pipe-report';
import { LATTICE, latticeArm, calibrateLattice, assessLattice, type LatticeArm } from './lattice-fixture';

const [input, output, spectrumPath] = process.argv.slice(2);
if (!input || !output || process.argv.length < 4 || process.argv.length > 5) throw new Error('Usage: lattice-corridor.ts failed-point-report.json unused-output.json [corridor-spectrum.json]');
const bytes = await readFile(input), original = JSON.parse(bytes.toString('utf8'));
assert.equal(original.status, 'completed'); assert.deepEqual(original.protocol, LATTICE); assert.equal(original.probe.length, 4);
assert.equal(original.results[0].id, 'A4'); assert.equal(original.results[0].status, 'failed');
assert.ok(original.probe.every((arm: LatticeArm) => arm.sourcePattern === 'point' && (arm.enclosure === undefined || arm.enclosure === 'open')));
let dip: number = original.physics.dipFrequency;
let spectrum: { path: string; sha256: string; measured: unknown } | undefined;
if (spectrumPath) {
  const spectrumBytes = await readFile(spectrumPath), data = JSON.parse(spectrumBytes.toString('utf8'));
  assert.equal(data.status, 'completed'); assert.deepEqual(data.corridor, PIPE_CORRIDOR); assert.deepEqual(data.failures, []);
  dip = measuredPipeDip(data.measurement, 'corridor');
  spectrum = { path: spectrumPath, sha256: createHash('sha256').update(spectrumBytes).digest('hex'), measured: data.measurement.measured };
}
assert.ok(Number.isFinite(dip) && dip > 0 && dip <= 38.4);
const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8', windowsHide: true }).trim();
async function fingerprint() {
  const hash = createHash('sha256');
  for (const path of git('ls-files', '-co', '--exclude-standard', '-z').split('\0').filter((p) => /^(src\/|tools\/(perception|physics)\/|package(?:-lock)?\.json$)/.test(p)).sort()) hash.update(path).update('\0').update(await readFile(path)).update('\0');
  return hash.digest('hex');
}
const source = { commit: git('rev-parse', 'HEAD'), fingerprint: await fingerprint() }, started = performance.now();
const probe: LatticeArm[] = [], validation: LatticeArm[] = [];
let calibration: ReturnType<typeof calibrateLattice> | undefined, assessment: ReturnType<typeof assessLattice> | undefined;
const prefix = { schemaVersion: 1, input, inputSha256: createHash('sha256').update(bytes).digest('hex'), source, protocol: LATTICE, corridor: PIPE_CORRIDOR, dipFrequency: dip, spectrum, qualified: false,
  scope: 'Matched point-source corridor diagnostic with unchanged pipe cells. Walls also change modal/reflection conditions, so this cannot isolate bypass alone. A matching P3 sweep, cumulative prerequisites and authored gameplay proof remain separate requirements; this diagnostic does not promote default A4 qualification.' };
const unchanged = async () => { assert.equal(await fingerprint(), source.fingerprint); assert.equal(git('rev-parse', 'HEAD'), source.commit); };
await mkdir(dirname(output), { recursive: true }); await writeFile(output, JSON.stringify({ ...prefix, status: 'running' }), { flag: 'wx' });
try {
  for (const lattice of [false, true]) for (const frequency of [dip, dip * LATTICE.comparisonRatio]) {
    probe.push(latticeArm(frequency, LATTICE.probeAmplitude, lattice, 'point', 'corridor')); await unchanged();
    await writeFile(output, JSON.stringify({ ...prefix, status: 'running', probe })); console.log(`Corridor probe ${frequency} Hz ${lattice ? 'lattice' : 'empty'} complete.`);
  }
  calibration = calibrateLattice(probe, dip); await unchanged(); console.log(JSON.stringify({ selected: calibration.selected }));
  if (calibration.selected) {
    for (const lattice of [false, true]) for (const frequency of [dip, dip * LATTICE.comparisonRatio]) {
      validation.push(latticeArm(frequency, calibration.selected.amplitude, lattice, 'point', 'corridor')); await unchanged();
      await writeFile(output, JSON.stringify({ ...prefix, status: 'running', probe, calibration, validation })); console.log(`Corridor validation ${frequency} Hz ${lattice ? 'lattice' : 'empty'} complete.`);
    }
    assessment = assessLattice(validation, dip);
  }
  await unchanged();
  await writeFile(output, JSON.stringify({ ...prefix, status: 'completed', durationMs: performance.now() - started, probe, calibration, validation, assessment }));
  console.log(JSON.stringify({ output, selected: calibration.selected, physicallyPassed: assessment?.passed ?? false, qualified: false }));
} catch (error) { await writeFile(output, JSON.stringify({ ...prefix, status: 'execution-failed', error: String(error), probe, calibration, validation, assessment })); throw error; }
