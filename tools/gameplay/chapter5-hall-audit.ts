import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { BlindMonster } from '../../src/monster/behavior';
import { wrapAngle } from '../../src/monster/contracts';
import type { HearingObservation } from '../../src/monster/perception';
import { hashJson } from '../../src/core/hash';
import { parseReplay, assertReplayMatchesLevel } from '../../src/core/replay';
import { CHAPEL_ACTIONS, CHAPEL_LAYOUTS, CHAPEL_POSITIONS, CHAPEL_PROTOCOL, chapter5Echo, chapelCommands,
  type ChapelPosition, type ChapelAction, type ChapelLayout } from './chapter5-hall-fixture';
import { sourceProvenance } from '../perf-preflight/provenance';

type Brain = ReturnType<BlindMonster['snapshot']>;
interface Row {
  tick: number; player: { x: number; y: number }; pose: Brain['home']; firstStep: number; left: number[]; right: number[];
  pressure: number[]; attribution: number[]; routeReply: unknown; ownSound: boolean; hearing: HearingObservation;
  mode: string; memory: Brain['memory']; alert: number; errorDegrees: number | null; caught: boolean; brainHash: string;
}
interface Arm {
  position: ChapelPosition; action: ChapelAction; layout: ChapelLayout; content: ReturnType<typeof chapter5Echo>; levelHash: string;
  replay: unknown; sources: { step: number; cell: number; value: number }[]; trace: Row[];
  final: { monster: { listener: { brain: Brain } } }; summary: { everyFieldZero: boolean; worldClassZero: boolean };
}
const [output, path] = process.argv.slice(2);
if (!output || !path || process.argv.length !== 4) throw Error('Usage: chapter5-hall-audit.ts unused-audit.json completed-world-report.json');
const runtime = await sourceProvenance(process.cwd(), 'room-prototype');
const bytes = await readFile(path), report = JSON.parse(bytes.toString('utf8')) as {
  schemaVersion: number; status: string; qualified: boolean; protocol: unknown; positions: ChapelPosition[]; results: Arm[]; comparisons: unknown;
};
assert.equal(report.schemaVersion, 1); assert.equal(report.status, 'completed'); assert.equal(report.qualified, false); assert.deepEqual(report.protocol, CHAPEL_PROTOCOL);
assert.ok(report.positions.length > 0); assert.equal(new Set(report.positions).size, report.positions.length);
assert.ok(report.positions.every((p) => Object.hasOwn(CHAPEL_POSITIONS, p)));
assert.equal(report.results.length, report.positions.length * CHAPEL_ACTIONS.length * CHAPEL_LAYOUTS.length);
let index = 0; const arms = [], comparisons = [];
for (const position of report.positions) for (const action of CHAPEL_ACTIONS) {
  const pair = [];
  for (const layout of CHAPEL_LAYOUTS) {
    const arm = report.results[index++]!;
    assert.equal(arm.position, position); assert.equal(arm.action, action); assert.equal(arm.layout, layout);
    assert.deepEqual(arm.content, chapter5Echo(layout, position)); assert.equal(arm.levelHash, await hashJson(arm.content));
    const replay = parseReplay(arm.replay); assertReplayMatchesLevel(replay, arm.content.level.id, arm.levelHash);
    assert.equal(replay.durationTicks, CHAPEL_PROTOCOL.ticks); assert.equal(arm.trace.length, CHAPEL_PROTOCOL.ticks);
    assert.deepEqual(replay.commands, Array.from({ length: CHAPEL_PROTOCOL.ticks }, (_, tick) => chapelCommands(action, tick).map((command, sequence) => ({ tick, sequence, command }))).flat());
    const audit = new BlindMonster(arm.content.monster.home, arm.content.monster.seed), errors = [];
    let firstListen: number | null = null, hunts = 0, catches = 0, maxDisplacement = 0, minPlayerDistance = Infinity, eligibleTicks = 0;
    for (const [tick, row] of arm.trace.entries()) {
      assert.equal(row.tick, tick); assert.equal(row.firstStep, tick * 14 + 1);
      assert.equal(row.pressure.length, 70); assert.equal(row.attribution.length, 210); assert.ok([...row.pressure, ...row.attribution].every(Number.isFinite));
      assert.deepEqual(row.left, Array.from({ length: 14 }, (_, k) => row.pressure[k * 5 + 3]!));
      assert.deepEqual(row.right, Array.from({ length: 14 }, (_, k) => row.pressure[k * 5 + 4]!));
      const intent = audit.update({ firstStep: row.firstStep, pose: row.pose, left: Float32Array.from(row.left), right: Float32Array.from(row.right) }, row.routeReply, row.ownSound);
      const brain = audit.snapshot(); assert.equal(await hashJson(brain), row.brainHash);
      assert.deepEqual(intent.hearing, row.hearing); assert.equal(intent.mode, row.mode); assert.equal(brain.alert, row.alert); assert.deepEqual(brain.memory, row.memory);
      const eligible = intent.hearing.heard && !row.ownSound;
      const errorDegrees = eligible && intent.hearing.bearing !== null && !intent.hearing.ambiguous
        ? Math.abs(wrapAngle(intent.hearing.bearing - Math.atan2(row.player.y - row.pose.y, row.player.x - row.pose.x))) * 180 / Math.PI : null;
      assert.equal(row.errorDegrees, errorDegrees); if (errorDegrees !== null) errors.push(errorDegrees);
      if (eligible) eligibleTicks++; if (row.mode === 'hunt') hunts++; assert.equal(typeof row.caught, 'boolean'); if (row.caught) catches++;
      if (firstListen === null && row.mode === 'listen') firstListen = tick;
      maxDisplacement = Math.max(maxDisplacement, Math.hypot(row.pose.x - arm.content.monster.home.x, row.pose.y - arm.content.monster.home.y));
      minPlayerDistance = Math.min(minPlayerDistance, Math.hypot(row.pose.x - row.player.x, row.pose.y - row.player.y));
    }
    assert.deepEqual(audit.snapshot(), arm.final.monster.listener.brain);
    errors.sort((a, b) => a - b);
    const summary = { firstListen, hunts, catches, eligibleTicks, resolvedEligibleTicks: errors.length,
      medianBearingError: errors.length ? (errors[Math.floor((errors.length - 1) / 2)]! + errors[Math.floor(errors.length / 2)]!) / 2 : null,
      maxDisplacement, minPlayerDistance, finalMode: audit.snapshot().mode, everyFieldZero: arm.summary.everyFieldZero, worldClassZero: arm.summary.worldClassZero };
    assert.equal(summary.worldClassZero, true); assert.deepEqual(arm.summary, summary);
    if (action === 'quiet') {
      assert.ok(summary.everyFieldZero && firstListen === null && hunts === 0 && catches === 0 && maxDisplacement === 0);
      assert.equal(arm.sources.length, 0); assert.ok(arm.trace.every((r) => [...r.pressure, ...r.attribution].every((v) => v === 0)));
    }
    arms.push({ position, action, layout, observations: arm.trace.length, ...summary }); pair.push(arm);
  }
  const [moss, stone] = pair; assert(moss && stone); assert.deepEqual(moss.sources, stone.sources);
  assert.deepEqual(moss.trace.map((r) => r.player), stone.trace.map((r) => r.player)); assert.deepEqual(moss.content.level.map.walkable, stone.content.level.map.walkable);
  comparisons.push({ position, action, identicalPlayerSources: true, identicalPlayerMotion: true, identicalCollisionMap: true });
}
assert.deepEqual(report.comparisons, comparisons);
const after = await sourceProvenance(process.cwd(), 'room-prototype'); assert.equal(runtime.commit, after.commit); assert.equal(runtime.fingerprint, after.fingerprint);
await writeFile(output, JSON.stringify({ status: 'reproduced', runtime, input: path, inputSha256: createHash('sha256').update(bytes).digest('hex'), arms, comparisons,
  scope: 'Every saved-ear blind-brain decision, bearing error, recorded outcome summary, fixed input and matched player sources reproduced. Does not independently repropagate fields, validate final-field hashes, collision/routes or the recorded own-sound eligibility.' }, null, 2), { flag: 'wx' });
console.log(JSON.stringify({ output, arms }));
