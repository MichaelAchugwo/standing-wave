import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { Hearing, type HearingObservation } from '../../src/monster/perception';
import { ACOUSTICS } from '../../src/acoustics/config';
import { canonicalJson } from '../../src/core/hash';
import { cornerChambers } from '../gameplay/corner-chambers';
import { sourceProvenance } from '../perf-preflight/provenance';

interface Arm {
  wall: boolean; sound: string; steps: number; sourceHash: string; sources: unknown[];
  geometryHash: string; geometry?: number[]; chamberGap?: number;
  listeners: { x: number; y: number; ears: number[]; observations: HearingObservation[]; energy: number; peak: number; heardTicks: number }[];
}
interface Report {
  status: string; source: { commit: string; fingerprint: string }; qualified: boolean;
  protocol: { width: number; height: number; halo: number; ticks: number; humTicks: number; mode: string; layout: string };
  arms: Arm[];
}
const [output, ...paths] = process.argv.slice(2);
if (!output || !paths.length) throw new Error('Pass a new audit output and one or more complete deep-corner reports.');
const hash = (data: string | Uint8Array) => createHash('sha256').update(data).digest('hex');
const auditorPath = 'tools/perception/corner-audit.ts', auditorHash = hash(await readFile(auditorPath));
const runtime = await sourceProvenance(process.cwd(), 'room-prototype');
const results = [];
for (const path of paths) {
  const bytes = await readFile(path), report = JSON.parse(bytes.toString('utf8')) as Report;
  assert.equal(report.status, 'completed'); assert.equal(report.qualified, false);
  assert.match(report.source.commit, /^[0-9a-f]{40}$/); assert.match(report.source.fingerprint, /^[0-9a-f]{64}$/);
  assert.equal(report.protocol.ticks, 180); assert.equal(report.protocol.humTicks, 120);
  const sounds = report.protocol.mode === 'standard' ? ['quiet', 'deep', 'sharp', 'clap']
    : report.protocol.mode === 'sweep' ? ['quiet', ...[6, 8, 10, 12, 14, 16, 32].map((f) => `hum:${f}`), 'clap'] : [];
  assert.ok(sounds.length); assert.equal(report.arms.length, sounds.length * 2);
  let observations = 0, rmsChecks = 0;
  for (const wall of [false, true]) for (const sound of sounds) {
    const matches = report.arms.filter((arm) => arm.wall === wall && arm.sound === sound);
    assert.equal(matches.length, 1); const arm = matches[0]!;
    assert.equal(arm.steps, 2520); assert.equal(arm.listeners.length, 5);
    assert.equal(hash(JSON.stringify(arm.sources)), arm.sourceHash);
    assert.equal(arm.sourceHash, report.arms.find((a) => a.wall !== wall && a.sound === sound)!.sourceHash);
    if (report.protocol.layout.startsWith('chambers')) {
      const gap = Number(report.protocol.layout.slice(8).replace('moss', '').replace('compact', '')), p = report.protocol;
      const geometry = cornerChambers(p.width, p.height, p.halo, gap, wall, p.layout.endsWith('moss'));
      assert.equal(arm.chamberGap, gap); assert.deepEqual(arm.geometry, [...geometry]); assert.equal(arm.geometryHash, hash(geometry));
    }
    for (const listener of arm.listeners) {
      assert.equal(listener.ears.length, 5040); assert.ok(listener.ears.every(Number.isFinite));
      assert.equal(listener.observations.length, 180);
      const hearing = new Hearing(); let energy = 0, peak = 0, heard = 0;
      for (const p of listener.ears) { energy += p * p; peak = Math.max(peak, Math.abs(p)); }
      assert.equal(energy, listener.energy); assert.equal(peak, listener.peak);
      for (let tick = 0; tick < 180; tick++) {
        const left = new Float32Array(14), right = new Float32Array(14); let blockEnergy = 0;
        for (let k = 0; k < 14; k++) {
          left[k] = listener.ears[tick * 28 + 2 * k]!; right[k] = listener.ears[tick * 28 + 2 * k + 1]!;
          blockEnergy += (left[k]! ** 2 + right[k]! ** 2) / 28;
        }
        const measured = hearing.consume({ firstStep: tick * 14 + 1, left, right,
          pose: { x: listener.x * ACOUSTICS.cellSize, y: listener.y * ACOUSTICS.cellSize, heading: 0 } });
        assert.equal(canonicalJson(measured), canonicalJson(listener.observations[tick]));
        assert.equal(Math.sqrt(blockEnergy), measured.signalRms); rmsChecks++; observations++;
        if (measured.heard) heard++;
      }
      assert.equal(heard, listener.heardTicks);
      if (sound === 'quiet') { assert.equal(energy, 0); assert.equal(heard, 0); }
    }
  }
  results.push({ path, sha256: hash(bytes), source: report.source, observations, rmsChecks,
    heard: report.arms.filter((a) => a.wall).map((a) => ({ sound: a.sound, ticks: a.listeners.map((l) => l.heardTicks), peaks: a.listeners.map((l) => l.peak) })) });
}
const after = await sourceProvenance(process.cwd(), 'room-prototype');
assert.equal(after.commit, runtime.commit); assert.equal(after.fingerprint, runtime.fingerprint);
assert.equal(hash(await readFile(auditorPath)), auditorHash);
await writeFile(output, JSON.stringify({ status: 'reproduced', runtime, auditor: { path: auditorPath, sha256: auditorHash }, results,
  scope: 'Saved total-ear hearing replay, independent block RMS and chamber geometry reconstruction; not new propagation, human perception or chapter acceptance.' }, null, 2), { flag: 'wx' });
console.log(JSON.stringify({ output, results }));
