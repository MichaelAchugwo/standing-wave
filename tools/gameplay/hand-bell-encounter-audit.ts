import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { BlindMonster, type MonsterMode } from '../../src/monster/behavior';
import type { HearingObservation } from '../../src/monster/perception';
import type { Pose, RouteReply } from '../../src/monster/contracts';
import { CapturePermission } from '../../src/world/capture';
import type { MonsterBodySnapshot } from '../../src/world/encounter';
import type { PlayerCommand, PlayerState } from '../../src/game/player';
import type { HandBellState } from '../../src/game/hand-bell';
import { toneBurst } from '../../src/acoustics/sources';
import { hashJson } from '../../src/core/hash';

interface Arm {
  item: 'silent' | 'stone' | 'bell'; walking: boolean; target: { x: number; y: number };
  commands: { tick: number; input: PlayerCommand[] }[]; bell?: HandBellState;
  sources: { step: number; cell: number; component: number; value: number }[];
  trace: { tick: number; firstStep: number; player: { x: number; y: number }; pose: Pose; left: number[]; right: number[]; classes: number[];
    routeReply: RouteReply | null; ownSound: boolean; hearing: HearingObservation; mode: MonsterMode; caught: boolean; brainHash: string }[];
  summary: { catches: number; huntTicks: number; heardTicks: number; lastHeard: number; closestToBell: number; approach: number; playerTravel: number; finalMode: string };
  finalPlayer: PlayerState; finalMonster: MonsterBodySnapshot; finalHash: string;
}
const input = process.argv[2]; if (process.argv.length !== 3 || !input) throw Error('Usage: hand-bell-encounter-audit.ts report.json');
const raw = await readFile(input), report = JSON.parse(raw.toString('utf8')) as { schemaVersion: number; status: string; protocol: unknown; arms: Arm[]; contactTolerance?: number };
const p = { width: 128, height: 80, halo: 12, ticks: 480, walkTick: 60, stopTick: 360,
  spawn: { x: 4.5, y: 3.125 }, aim: { x: 3.6, y: 3.125 }, home: { x: 1.8, y: 3.125, heading: 0.45 }, seed: 3917 };
assert.equal(report.schemaVersion, 1); assert.equal(report.status, 'completed'); assert.deepEqual(report.protocol, p);
assert.deepEqual(report.arms.map((a) => [a.item, a.walking]), [false, true].flatMap((walking) => ['silent', 'stone', 'bell'].map((item) => [item, walking])));
const target = { x: 46.5 * (5 / 64), y: 40.5 * (5 / 64) }, strike = [...toneBurst(18, 0.3, 0.12)];
let decisions = 0; const summaries = [];
for (const arm of report.arms) {
  assert.deepEqual(arm.target, target); assert.match(arm.finalHash, /^[a-f0-9]{64}$/); assert.equal(arm.trace.length, p.ticks);
  assert.deepEqual(arm.commands, [{ tick: 0, input: [{ kind: 'throw', phase: 'hold', aim: p.aim },
    arm.item === 'silent' ? { kind: 'throw', phase: 'cancel' } : { kind: 'throw', phase: 'release', aim: p.aim }] }, ...(arm.walking ? [
    { tick: 60, input: [{ kind: 'sneak', held: true }, { kind: 'move', x: 1, y: 0 }] }, { tick: 360, input: [{ kind: 'move', x: 0, y: 0 }] }] : [])]);
  const brain = new BlindMonster(p.home, p.seed), capture = new CapturePermission();
  let catches = 0, huntTicks = 0, heardTicks = 0, lastHeard = 0, closestToBell = Infinity;
  for (const [tick, frame] of arm.trace.entries()) {
    assert.equal(frame.tick, tick); assert.equal(frame.firstStep, tick * 14 + 1);
    assert.equal(frame.left.length, 14); assert.equal(frame.right.length, 14); assert.equal(frame.classes.length, 84);
    assert([...frame.left, ...frame.right, ...frame.classes].every(Number.isFinite));
    const intent = brain.update({ firstStep: frame.firstStep, pose: frame.pose, left: Float32Array.from(frame.left), right: Float32Array.from(frame.right) }, frame.routeReply, frame.ownSound);
    assert.deepEqual(intent.hearing, frame.hearing); assert.equal(await hashJson(brain.snapshot()), frame.brainHash); assert.equal(intent.mode, frame.mode); decisions++;
    const left = Float32Array.from({ length: 14 }, (_, k) => frame.classes[k * 6]!);
    const right = Float32Array.from({ length: 14 }, (_, k) => frame.classes[k * 6 + 3]!);
    capture.observe(intent.hearing, left, right);
    // Reports record the contact tolerance they ran under; older ones used 1e-9 m.
    const contact = Math.hypot(frame.player.x - frame.pose.x, frame.player.y - frame.pose.y) <= 0.18 + 0.42 + (report.contactTolerance ?? 1e-9);
    assert.equal(frame.caught, capture.permits((tick + 1) * 14, intent.mode, intent.attack, contact));
    if (frame.caught) catches++;
    if (intent.mode === 'hunt') huntTicks++;
    if (intent.hearing.heard && !frame.ownSound) { heardTicks++; lastHeard = (tick + 1) * 14; }
    closestToBell = Math.min(closestToBell, Math.hypot(frame.pose.x - target.x, frame.pose.y - target.y));
    for (let k = 0; k < 14; k++) for (let ear = 0; ear < 2; ear++) {
      const j = k * 6 + ear * 3, components = frame.classes.slice(j, j + 3), total = ear ? frame.right[k]! : frame.left[k]!;
      assert(Math.abs(total - components.reduce((a, b) => a + b, 0)) <= 1e-7 * Math.max(1, ...components.map(Math.abs)));
      assert.equal(components[2], 0); // No world emitter in this open-space comparison.
    }
  }
  assert.deepEqual(brain.snapshot(), arm.finalMonster.listener.brain); assert.deepEqual(capture.snapshot(), arm.finalMonster.listener.capture);
  const last = arm.trace.at(-1)!; assert.deepEqual(last.player, { x: arm.finalPlayer.x, y: arm.finalPlayer.y });
  assert.deepEqual(last.pose, arm.finalMonster.state.pose);
  const summary = { catches, huntTicks, heardTicks, lastHeard, closestToBell, approach: Math.hypot(p.home.x - target.x, p.home.y - target.y) - closestToBell,
    playerTravel: Math.hypot(last.player.x - p.spawn.x, last.player.y - p.spawn.y), finalMode: brain.snapshot().mode };
  assert.deepEqual(arm.summary, summary);
  for (const source of arm.sources) assert(Number.isInteger(source.step) && source.step >= 0 && source.step < 6720 && Number.isInteger(source.cell) && source.cell >= 0 && source.cell < 128 * 80 && [0, 1].includes(source.component) && Number.isFinite(source.value));
  const playerSources = arm.sources.filter((s) => s.component === 0), impact = playerSources.filter((s) => s.cell === 40 * 128 + 46);
  if (arm.item === 'silent') { assert.equal(impact.length, 0); assert.deepEqual(arm.bell, { version: 1, held: false, placed: null }); }
  else {
    assert.deepEqual(impact.map((s) => s.value), strike);
    assert(impact.every((s, i) => s.step === impact[0]!.step + i));
    if (arm.item === 'bell') { assert.equal(impact[0]!.step, 0); assert.deepEqual(arm.bell, { version: 1, held: false, placed: { x: 46, y: 40, step: 0 } }); }
    else { assert.equal(arm.bell, undefined); assert.equal(arm.finalPlayer.impacts, 1); }
  }
  if (!arm.walking) {
    assert.equal(playerSources.length, arm.item === 'silent' ? 0 : 252); assert.equal(summary.playerTravel, 0);
    if (arm.item === 'silent') { assert.equal(heardTicks, 0); assert.equal(summary.approach, 0); assert.equal(last.mode, 'sleep'); }
  }
  summaries.push({ item: arm.item, walking: arm.walking, ...summary, impactStart: impact[0]?.step ?? null, impactEnd: impact.at(-1)?.step ?? null });
}
for (const walking of [false, true]) {
  const [a, b, c] = report.arms.filter((arm) => arm.walking === walking); assert(a && b && c);
  assert(a.trace.every((frame, i) => frame.player.x === b.trace[i]!.player.x && frame.player.x === c.trace[i]!.player.x && frame.player.y === b.trace[i]!.player.y && frame.player.y === c.trace[i]!.player.y));
}
const result = { input, sha256: createHash('sha256').update(raw).digest('hex'), passed: true, decisions, summaries,
  scope: 'Saved-ear brain/capture replay, finite-strike and matched player-path consistency. No independent field solve, authenticated final-field hash or sustained-decoy/campaign acceptance.' };
await writeFile(`${input}.audit.json`, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' }); console.log(JSON.stringify(result));
