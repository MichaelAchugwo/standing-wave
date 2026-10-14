import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { LATTICE, latticeArm, calibrateLattice, type LatticeArm } from './lattice-fixture';

const [input, output] = process.argv.slice(2);
if (!input || !output || process.argv.length !== 4) throw new Error('Usage: lattice-illumination.ts failed-point-report.json unused-output.json');
const bytes = await readFile(input), original = JSON.parse(bytes.toString('utf8'));
assert.equal(original.status, 'completed'); assert.deepEqual(original.protocol, LATTICE); assert.equal(original.probe.length, 4);
assert.equal(original.results[0].status, 'failed');
const dip: number = original.physics.dipFrequency;
assert.ok(Number.isFinite(dip) && dip > 0 && dip <= 38.4);
const git = (...args: string[]) => execFileSync('git', args, {encoding:'utf8',windowsHide:true}).trim();
async function fingerprint() {
  const hash = createHash('sha256');
  for (const path of git('ls-files','-co','--exclude-standard','-z').split('\0').filter((p) => /^(src\/|tools\/(perception|physics)\/|package(?:-lock)?\.json$)/.test(p)).sort()) hash.update(path).update('\0').update(await readFile(path)).update('\0');
  return hash.digest('hex');
}
const source = { commit: git('rev-parse','HEAD'), fingerprint: await fingerprint() }, started = performance.now(), probe: LatticeArm[] = [];
const prefix = { schemaVersion: 1, input, inputSha256: createHash('sha256').update(bytes).digest('hex'), source, protocol: LATTICE, sourcePattern: 'plane', qualified: false,
  scope: 'Illumination diagnostic after a failed point-source fixture. Same finite temporal envelope, lattice and listeners; P3 tapered line illumination replaces the point. No A4 acceptance or physically validated selected amplitude.' };
await mkdir(dirname(output), {recursive:true}); await writeFile(output, JSON.stringify({...prefix,status:'running'}), {flag:'wx'});
try {
  for (const lattice of [false,true]) for (const frequency of [dip,dip * LATTICE.comparisonRatio]) {
    probe.push(latticeArm(frequency,LATTICE.probeAmplitude,lattice,'plane'));
    assert.equal(await fingerprint(), source.fingerprint); assert.equal(git('rev-parse','HEAD'), source.commit);
    await writeFile(output, JSON.stringify({...prefix,status:'running',probe})); console.log(`Line illumination ${frequency} Hz ${lattice?'lattice':'empty'} complete.`);
  }
  const calibration = calibrateLattice(probe,dip);
  assert.equal(await fingerprint(), source.fingerprint); assert.equal(git('rev-parse','HEAD'), source.commit);
  await writeFile(output, JSON.stringify({...prefix,status:'completed',durationMs:performance.now()-started,probe,calibration}));
  console.log(JSON.stringify({output,selected:calibration.selected,qualified:false}));
} catch(error) { await writeFile(output,JSON.stringify({...prefix,status:'execution-failed',error:String(error),probe})); throw error; }
