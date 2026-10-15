import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { ACOUSTICS } from '../../src/acoustics/config';
import { canonicalJson } from '../../src/core/hash';
import { Hearing, type HearingObservation } from '../../src/monster/perception';
import { sourceProvenance } from '../perf-preflight/provenance';

interface Listener {
  x: number; y: number; ears: number[]; observations: HearingObservation[];
  energy: number; peak: number; heardTicks: number; probeReveal: number[]; maxProbeReveal: number;
}
interface Arm {
  expansions: boolean; sound: string; steps: number; sources: unknown[]; sourceHash: string;
  geometry: number[]; geometryHash: string; finalFieldHash: string; listeners: Listener[];
}
interface Report {
  schemaVersion: number; status: string; qualified: boolean; proposedLesson: boolean;
  source: { commit: string; fingerprint: string };
  protocol: { width: number; height: number; halo: number; ticks: number; humTicks: number;
    source: { x: number; y: number }; listenerX: number; listenerY: number[]; neckWidth: number;
    neckLength: number; chamberLength: number; repeats: number; chamberWidth: number; lining: string };
  arms: Arm[]; rows: unknown[];
}
const [output, ...paths] = process.argv.slice(2);
if (!output || !paths.length) throw Error('Pass an unused audit output and one or more corner-filter reports.');
const hash = (bytes: string | Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const auditor = { path: 'tools/perception/corner-filter-audit.ts', sha256: '' };
auditor.sha256 = hash(await readFile(auditor.path));
const runtime = await sourceProvenance(process.cwd(), 'room-prototype'), results = [];
for (const path of paths) {
  const bytes = await readFile(path), r = JSON.parse(bytes.toString('utf8')) as Report, p = r.protocol;
  assert.ok([1, 2, 3].includes(r.schemaVersion)); assert.equal(r.status, 'completed'); assert.equal(r.qualified, false);
  assert.match(r.source.commit, /^[0-9a-f]{40}$/); assert.match(r.source.fingerprint, /^[0-9a-f]{64}$/);
  const extension = r.schemaVersion === 3 ? Math.max(0, p.repeats - 7) * 6 : 0, width = 128 + extension;
  assert.deepEqual([p.width, p.height, p.halo, p.ticks, p.humTicks, p.neckWidth, p.neckLength, p.chamberLength], [width, 96, 8, 240, 120, 6, 3, 3]);
  const offsets = r.schemaVersion === 1 ? [[0, 0]] : [[0, 0], [-4, 0], [4, 0], [0, -4], [0, 4]];
  assert.ok(offsets.some(([x, y]) => p.source.x === 20.5 + x! && p.source.y === 72.5 + y!)); assert.equal(p.listenerX, 101.5 + extension);
  assert.deepEqual(p.listenerY, [18.5, 20.5, 22.5, 24.5, 26.5]);
  assert.ok((r.schemaVersion === 3 ? [3, 4, 5, 6, 7, 11] : [3, 4, 5, 6, 7]).includes(p.repeats)); assert.ok([10, 12, 14, 16, 20, 24, 30].includes(p.chamberWidth));
  assert.ok(['rigid', 'moss'].includes(p.lining)); assert.equal(r.arms.length, 8);
  let observations = 0;
  for (const expansions of [false, true]) for (const sound of ['quiet', 'deep', 'sharp', 'clap']) {
    const matches = r.arms.filter((a) => a.expansions === expansions && a.sound === sound);
    assert.equal(matches.length, 1); const a = matches[0]!;
    assert.equal(a.steps, 3360); assert.equal(a.listeners.length, 5);
    assert.equal(hash(JSON.stringify(a.sources)), a.sourceHash);
    assert.equal(a.sourceHash, r.arms.find((other) => other.expansions !== expansions && other.sound === sound)!.sourceHash);
    assert.match(a.finalFieldHash, /^[0-9a-f]{64}$/);
    // Reconstruct the space as rectangle membership, independent of the runner's fills.
    const rectangles = [[12, 60, 35, 82], [24, 38, 29, 67], [24, 38, 79 + extension, 43], [74 + extension, 20, 79 + extension, 43], [74 + extension, 20, 89 + extension, 25], [84 + extension, 12, 115 + extension, 34]];
    if (expansions) for (let i = 0; i < p.repeats; i++) {
      const x = (p.repeats >= 7 ? 33 : 39) + i * 6;
      rectangles.push([x, 41 - p.chamberWidth / 2, x + 2, 40 + p.chamberWidth / 2]);
    }
    const original = Uint8Array.from({ length: width * 96 }, (_, cell) => {
      const x = cell % width, y = Math.floor(cell / width);
      return Number(x >= 8 && x < width - 8 && y >= 8 && y < 88 && !rectangles.some(([x0, y0, x1, y1]) => x >= x0! && x <= x1! && y >= y0! && y <= y1!));
    });
    const geometry = original.map((value, cell) => {
      const x = cell % width, y = Math.floor(cell / width);
      return p.lining === 'moss' && value === 1 && x > 8 && x < width - 9 && y > 8 && y < 87 && (x < 36 || x >= 84 + extension)
        && [cell - 1, cell + 1, cell - width, cell + width].some((i) => original[i] === 0) ? 3 : value;
    });
    assert.deepEqual(a.geometry, [...geometry]); assert.equal(a.geometryHash, hash(geometry));
    for (let index = 0; index < 5; index++) {
      const l = a.listeners[index]!; assert.equal(l.x, p.listenerX); assert.equal(l.y, p.listenerY[index]);
      assert.equal(l.ears.length, 6720); assert.ok(l.ears.every(Number.isFinite)); assert.equal(l.observations.length, 240);
      let energy = 0, peak = 0, heard = 0; const hearing = new Hearing();
      for (const sample of l.ears) { energy += sample * sample; peak = Math.max(peak, Math.abs(sample)); }
      assert.equal(energy, l.energy); assert.equal(peak, l.peak);
      for (let tick = 0; tick < 240; tick++) {
        const left = new Float32Array(14), right = new Float32Array(14); let blockEnergy = 0;
        for (let k = 0; k < 14; k++) {
          left[k] = l.ears[tick * 28 + 2 * k]!; right[k] = l.ears[tick * 28 + 2 * k + 1]!;
          blockEnergy += (left[k]! ** 2 + right[k]! ** 2) / 28;
        }
        const measured = hearing.consume({ firstStep: tick * 14 + 1, left, right,
          pose: { x: l.x * ACOUSTICS.cellSize, y: l.y * ACOUSTICS.cellSize, heading: 0 } });
        assert.equal(canonicalJson(measured), canonicalJson(l.observations[tick]));
        assert.equal(measured.signalRms, Math.sqrt(blockEnergy)); observations++;
        if (measured.heard) heard++;
      }
      assert.equal(heard, l.heardTicks);
      // Field snapshots are not retained: check only stored reveal summaries, not their physical derivation.
      assert.equal(l.probeReveal.length, 240); assert.ok(l.probeReveal.every((v) => Number.isFinite(v) && v >= 0 && v <= 1));
      assert.equal(l.maxProbeReveal, Math.max(...l.probeReveal));
      if (sound === 'quiet') { assert.equal(energy, 0); assert.equal(heard, 0); assert.equal(l.maxProbeReveal, 0); }
    }
  }
  const rows = r.arms.map((a) => ({ expansions: a.expansions, sound: a.sound, heardTicks: a.listeners.map((l) => l.heardTicks), peaks: a.listeners.map((l) => l.peak), probeReveal: a.listeners.map((l) => l.maxProbeReveal) }));
  assert.deepEqual(r.rows, rows);
  const heard = (expansions: boolean, sound: string) => r.arms.find((a) => a.expansions === expansions && a.sound === sound)!.listeners.map((l) => l.heardTicks);
  const proposedLesson = heard(true, 'deep').every((v) => v > 0) && heard(true, 'clap').every((v) => v === 0)
    && heard(false, 'deep').every((v) => v > 0) && heard(false, 'clap').every((v) => v > 0);
  assert.equal(r.proposedLesson, proposedLesson);
  results.push({ path, sha256: hash(bytes), source: r.source, observations, proposedLesson });
}
const after = await sourceProvenance(process.cwd(), 'room-prototype');
assert.equal(after.commit, runtime.commit); assert.equal(after.fingerprint, runtime.fingerprint);
assert.equal(hash(await readFile(auditor.path)), auditor.sha256);
await writeFile(output, JSON.stringify({ status: 'reproduced', runtime, auditor, results,
  scope: 'Saved-ear hearing replay, independent block RMS, geometry and summary consistency. Does not repropagate fields or validate the light calculation, chapter gameplay, GPU, phone, listening or performance.' }, null, 2), { flag: 'wx' });
console.log(JSON.stringify({ output, results }));
