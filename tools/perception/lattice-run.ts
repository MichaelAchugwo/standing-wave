import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { platform, release, arch } from 'node:os';
import { PIPE, pipeMaterials } from '../physics/pipe-geometry';
import { GATES, type GateResult } from '../gates';
import { LATTICE, latticeArm, assessLattice, calibrateLattice, type LatticeArm } from './lattice-fixture';

const args = process.argv.slice(2), physicsPath = args.find((a) => a.startsWith('--physics='))?.slice(10);
const output = args.find((a) => a.startsWith('--out='))?.slice(6) ?? 'artifacts/perception/lattice.json';
if (!physicsPath || !output || args.length > 2 || new Set(args.map((a) => a.split('=')[0])).size !== args.length
  || args.some((a) => !/^--(?:physics|out)=/.test(a))) throw new Error('Use --physics=P3-or-full-physics-report.json --out=unused-path');
const physicsBytes = await readFile(physicsPath), physics = JSON.parse(physicsBytes.toString('utf8'));
const p3 = physics.id === 'P3' ? physics : physics.measurements?.find((m: { id: string }) => m.id === 'P3');
assert.ok(p3 && p3.details && p3.measured, 'P3 measurement required');
if (physics.results) assert.equal(physics.results.find((r: GateResult) => r.id === 'P3')?.status, 'passed');
const details = p3.details;
assert.deepEqual(details.curve.map((entry: { frequency: number }) => entry.frequency), [9.6, 12, 12.5, 12.75, 13, 13.25, 13.5, 14, 15, 16, 17, 18, 19, 20], 'Complete frozen P3 sweep required');
assert.deepEqual([details.config.width, details.config.height, details.config.halo, details.spacingCells, details.radiusCells, details.rows, details.columns, ...details.firstCenter],
  [PIPE.width, PIPE.height, PIPE.halo, PIPE.spacing, PIPE.radius, PIPE.rows, PIPE.columns, PIPE.firstX, PIPE.firstY]);
for (const criterion of GATES.find((g) => g.id === 'P3')!.criteria) {
  const value = p3.measured[criterion.metric];
  assert.ok(criterion.operator === 'eq' ? value === criterion.value : typeof value === 'number' && Number.isFinite(value)
    && (criterion.operator === 'gte' ? value >= Number(criterion.value) : value <= Number(criterion.value)), `P3 ${criterion.metric}`);
}
const dip: number = details.dip.frequency;
assert.ok(Number.isFinite(dip) && dip > 0 && dip <= 38.4);
assert.deepEqual(details.curve.slice(1).reduce((a: { ratio: number }, b: { ratio: number }) => b.ratio < a.ratio ? b : a), details.dip);
const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8', windowsHide: true }).trim();
async function fingerprint() {
  const hash = createHash('sha256');
  for (const path of git('ls-files', '-co', '--exclude-standard', '-z').split('\0').filter((p) => /^(src\/|tools\/(perception|physics)\/|package(?:-lock)?\.json$)/.test(p)).sort()) hash.update(path).update('\0').update(await readFile(path)).update('\0');
  return hash.digest('hex');
}
const source = { commit: git('rev-parse', 'HEAD'), dirty: !!git('status', '--porcelain'), fingerprint: await fingerprint() };
const prefix = { schemaVersion: 1, source, protocol: LATTICE, geometry: PIPE, geometryHash: createHash('sha256').update(pipeMaterials()).digest('hex'),
  physics: { path: physicsPath, sha256: createHash('sha256').update(physicsBytes).digest('hex'), measured: p3.measured, dipFrequency: dip },
  scope: 'Finite full-CPU point-source lattice hearing fixture. One shared level is calibrated then physically rerun; calibration is not an independent holdout. Cumulative P3/A1 prerequisites, campaign, audio and hardware acceptance remain separate.' };
const probe: LatticeArm[] = [], validation: LatticeArm[] = [], started = performance.now();
let calibration: ReturnType<typeof calibrateLattice> | undefined, assessment: ReturnType<typeof assessLattice> | undefined;
await mkdir(dirname(output), { recursive: true }); await writeFile(output, JSON.stringify({ ...prefix, status: 'running' }), { flag: 'wx' });
const unchanged = async () => { assert.equal(await fingerprint(), source.fingerprint, 'Source unchanged'); assert.equal(git('rev-parse', 'HEAD'), source.commit); };
try {
  for (const lattice of [false, true]) for (const frequency of [dip, dip * LATTICE.comparisonRatio]) {
    probe.push(latticeArm(frequency, LATTICE.probeAmplitude, lattice)); await unchanged();
    await writeFile(output, JSON.stringify({ ...prefix, status: 'running', probe }));
    console.log(`Probe ${frequency} Hz ${lattice ? 'lattice' : 'empty'} complete.`);
  }
  calibration = calibrateLattice(probe, dip); await unchanged();
  console.log(JSON.stringify({ selected: calibration.selected }));
  if (calibration.selected) {
    for (const lattice of [false, true]) for (const frequency of [dip, dip * LATTICE.comparisonRatio]) {
      validation.push(latticeArm(frequency, calibration.selected.amplitude, lattice)); await unchanged();
      await writeFile(output, JSON.stringify({ ...prefix, status: 'running', probe, calibration, validation }));
      console.log(`Validation ${frequency} Hz ${lattice ? 'lattice' : 'empty'} complete.`);
    }
    assessment = assessLattice(validation, dip);
  }
  await unchanged();
  const passed = !!assessment?.passed;
  const result: GateResult = { id: 'A4', status: passed ? 'passed' : 'failed', ...(passed ? {} : { reason: 'No common calibrated amplitude or fresh physical validation failed across the five fixed listening positions and empty controls.' }), evidence: {
    fixtureHash: source.fingerprint, seedCorpusHash: createHash('sha256').update(JSON.stringify(LATTICE.listenerY)).digest('hex'),
    machine: `${platform()} ${release()} ${arch()}`, browser: `not-applicable (${process.version})`, backend: 'Float32 CPU reference',
    adapter: 'not-applicable', rendererKind: 'software', hardwareAccelerated: false, durationMs: performance.now() - started, artifacts: [output, physicsPath],
    measured: { dipFrequencyDetected: assessment ? assessment.checks.filter((c) => c.lattice && c.frequency === dip).some((c) => c.listeners.some((l) => l.heard)) : null,
      comparisonFrequencyRatio: LATTICE.comparisonRatio, comparisonFrequencyDetected: assessment ? assessment.checks.filter((c) => c.lattice && c.frequency !== dip).every((c) => c.listeners.every((l) => l.heard)) : null,
      positions: LATTICE.listenerY.length, amplitude: calibration.selected?.amplitude ?? null, minMarginDb: assessment?.minMarginDb ?? null } } };
  await writeFile(output, JSON.stringify({ ...prefix, status: 'completed', probe, calibration, validation, assessment, results: [result] }));
  console.log(JSON.stringify({ output, status: result.status, measured: result.evidence!.measured })); if (!passed) process.exitCode = 1;
} catch (error) { await writeFile(output, JSON.stringify({ ...prefix, status: 'execution-failed', error: String(error), probe, calibration, validation, assessment })); throw error; }
