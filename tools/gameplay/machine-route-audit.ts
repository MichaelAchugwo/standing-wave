import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Hearing } from '../../src/monster/perception';
import type { Pose } from '../../src/monster/contracts';
import type { PlayerCommand } from '../../src/game/player';

interface Frame { tick: number; x: number; y: number; completed: boolean; pose: Pose; mode: string; alert: number; lastHeard: number; caught: boolean; total: number[]; attribution: number[] }
interface Arm { machine: boolean; cloak: boolean; walking: boolean; commands: { tick: number; inputs: PlayerCommand[] }[]; trace: Frame[];
  summary: { completed: boolean; catches: number; hunts: number; heard: number; worldEarPeak: number; playerEarPeak: number; x: number; y: number; mode: string } }
const input = process.argv[2]; if (process.argv.length !== 3 || !input) throw Error('Usage: machine-route-audit.ts report.json');
const raw = await readFile(input), report = JSON.parse(raw.toString('utf8')) as { schemaVersion: number; status: string; arms: Arm[] };
assert.equal(report.schemaVersion, 1); assert.equal(report.status, 'completed'); assert.equal(report.arms.length, 6);
assert.deepEqual(report.arms.map((a) => [a.machine, a.cloak, a.walking]), [[false, false, false], [true, false, false], [false, false, true], [false, true, true], [true, false, true], [true, true, true]]);
const outcomes = []; let totalError = 0, totalPeak = 0, frames = 0;
for (const arm of report.arms) {
  assert.equal(arm.trace.length, 300);
  assert.deepEqual(arm.commands, arm.walking ? [{ tick: 0, inputs: [...(arm.cloak ? [{ kind: 'interact' }] : []), { kind: 'move', x: 1, y: 0 }] },
    { tick: 240, inputs: [{ kind: 'move', x: 0, y: 0 }, { kind: 'interact' }] }] : []);
  const hearing = new Hearing(), heardTicks: number[] = [];
  let catches = 0, hunts = 0, heard = 0, worldEarPeak = 0, playerEarPeak = 0;
  for (const [tick, row] of arm.trace.entries()) {
    assert.equal(row.tick, tick); assert.equal(row.total.length, 70); assert.equal(row.attribution.length, 210);
    assert([...row.total, ...row.attribution, row.x, row.y].every(Number.isFinite)); assert.equal(typeof row.caught, 'boolean');
    const observation = hearing.consume({ firstStep: tick * 14 + 1, pose: row.pose,
      left: Float32Array.from({ length: 14 }, (_, k) => row.total[k * 5 + 3]!), right: Float32Array.from({ length: 14 }, (_, k) => row.total[k * 5 + 4]!) });
    if (observation.heard) heardTicks.push(tick); frames++;
    if (row.caught) catches++; if (row.mode === 'hunt') hunts++; if (row.lastHeard === (tick + 1) * 14) heard++;
    for (let k = 0; k < 70; k++) {
      const sum = row.attribution[k * 3]! + row.attribution[k * 3 + 1]! + row.attribution[k * 3 + 2]!;
      totalError = Math.max(totalError, Math.abs(sum - row.total[k]!)); totalPeak = Math.max(totalPeak, Math.abs(row.total[k]!));
      if (!arm.machine) assert.equal(row.attribution[k * 3 + 2], 0);
      if (!arm.walking) assert.equal(row.attribution[k * 3], 0);
      if (k % 5 >= 3) { worldEarPeak = Math.max(worldEarPeak, Math.abs(row.attribution[k * 3 + 2]!)); playerEarPeak = Math.max(playerEarPeak, Math.abs(row.attribution[k * 3]!)); }
    }
  }
  const final = arm.trace.at(-1)!;
  assert.deepEqual(arm.summary, { completed: final.completed, catches, hunts, heard, worldEarPeak, playerEarPeak, x: final.x, y: final.y, mode: final.mode });
  assert.equal(final.completed, arm.walking); assert.equal(catches, 0); assert.equal(hunts, 0);
  outcomes.push({ machine: arm.machine, cloak: arm.cloak, walking: arm.walking, heardTicks, laterHeardTicks: heardTicks.filter((tick) => tick >= 120).length });
}
assert(totalPeak > 0 && totalError / totalPeak < 1e-6);
const [silent, machineOnly, bare, cloaked, mixed, wrapped] = report.arms;
assert(silent && machineOnly && bare && cloaked && mixed && wrapped);
assert.equal(outcomes[0]!.heardTicks.length, 0); assert(outcomes[1]!.heardTicks.length > 0);
assert(outcomes[2]!.laterHeardTicks > 0 && outcomes[3]!.laterHeardTicks > 0);
assert.deepEqual(outcomes[4]!.heardTicks, outcomes[1]!.heardTicks); assert.deepEqual(outcomes[5]!.heardTicks, outcomes[1]!.heardTicks);
assert.equal(outcomes[4]!.laterHeardTicks, 0); assert.equal(outcomes[5]!.laterHeardTicks, 0);
for (const arm of [mixed, wrapped]) for (const [tick, row] of arm.trace.entries()) {
  const reference: Frame = machineOnly.trace[tick]!;
  assert.deepEqual([row.pose, row.mode, row.alert, row.lastHeard], [reference.pose, reference.mode, reference.alert, reference.lastHeard]);
  for (let k = 0; k < 14; k++) for (const ear of [3, 4]) assert.equal(row.attribution[(k * 5 + ear) * 3 + 2], reference.attribution[(k * 5 + ear) * 3 + 2]);
}
let differenceEnergy = 0, referenceEnergy = 0, maxQuarterError = 0, unequalQuarterSamples = 0;
for (const [tick, row] of wrapped.trace.entries()) {
  assert.deepEqual([row.x, row.y], [mixed.trace[tick]!.x, mixed.trace[tick]!.y]);
  for (let k = 0; k < 210; k += 3) {
    const expected = Math.fround(mixed.trace[tick]!.attribution[k]! * 0.25), delta = row.attribution[k]! - expected;
    differenceEnergy += delta * delta; referenceEnergy += expected * expected; maxQuarterError = Math.max(maxQuarterError, Math.abs(delta)); if (delta) unequalQuarterSamples++;
  }
}
assert(referenceEnergy > 0 && differenceEnergy / referenceEnergy < 1e-12);
const result = { input, sha256: createHash('sha256').update(raw).digest('hex'), passed: true, frames, outcomes,
  totalRelativePeakError: totalError / totalPeak, quarterField: { unequalQuarterSamples, maxQuarterError, relativeDifferenceEnergy: differenceEnergy / referenceEnergy },
  scope: 'Saved-ear detection replay and matched-control consistency; no second physical solve or proof the pump/cloak is necessary to escape.' };
await writeFile(`${input}.audit.json`, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' }); console.log(JSON.stringify(result));
