import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { BlindMonster } from '../../src/monster/behavior';
import type { HearingObservation } from '../../src/monster/perception';
import type { Pose, RouteReply } from '../../src/monster/contracts';
import type { PlayerCommand } from '../../src/game/player';
import { hashJson } from '../../src/core/hash';

interface Arm {
  name: string; distance: number; definition: { home: Pose; seed: number };
  commands: { tick: number; input: PlayerCommand[] }[];
  sources: { step: number; cell: number; value: number }[];
  trace: { tick: number; firstStep: number; pose: Pose; left: number[]; right: number[]; playerEars: number[];
    player: { x: number; y: number }; routeReply: RouteReply | null; ownSound: boolean; hearing: HearingObservation;
    mode: string; alert: number; caught: boolean; brainHash: string }[];
  summary: { catches: number; heardTicks: number; huntTicks: number; footEvents: number; peakAlert: number; playerEarEnergy: number; finalMode: string };
}
const input = process.argv[2]; if (process.argv.length !== 3 || !input) throw Error('Usage: cloak-encounter-audit.ts report.json');
const raw = await readFile(input), data = JSON.parse(raw.toString('utf8')) as { schemaVersion: number; status: string; protocol: unknown;
  trials: { distance: number; matchedMovement: boolean; quarterSources: boolean; silentControls: boolean; arms: Arm[] }[] };
assert.equal(data.schemaVersion, 1); assert.equal(data.status, 'completed');
assert.deepEqual(data.protocol, { width: 160, height: 80, halo: 12, ticks: 300, useTick: 90, walkTick: 120, stopTick: 141,
  spawn: { x: 2, y: 3.125 }, distances: [1.5, 2.5, 3.5, 4.5], seed: 61873 });
assert.equal(data.trials.length, 4); let decisions = 0;
for (const [index, trial] of data.trials.entries()) {
  assert.equal(trial.distance, [1.5, 2.5, 3.5, 4.5][index]);
  assert.deepEqual(trial.arms.map((arm) => arm.name), ['still', 'still-cloak', 'walk', 'walk-cloak']);
  for (const arm of trial.arms) {
    assert.equal(arm.distance, trial.distance);
    assert.deepEqual(arm.definition, { home: { x: 2 + trial.distance, y: 3.125, heading: Math.PI }, seed: 61873 });
    const walking = arm.name.startsWith('walk'), cloak = arm.name.endsWith('cloak');
    assert.deepEqual(arm.commands, [...(cloak ? [{ tick: 90, input: [{ kind: 'interact' }] }] : []), ...(walking ? [
      { tick: 120, input: [{ kind: 'move', x: 0, y: 1 }] }, { tick: 141, input: [{ kind: 'move', x: 0, y: 0 }] }] : [])]);
    assert.equal(arm.trace.length, 300);
    const brain = new BlindMonster(arm.definition.home, arm.definition.seed);
    let catches = 0, heardTicks = 0, huntTicks = 0, peakAlert = 0, playerEarEnergy = 0;
    for (const [tick, frame] of arm.trace.entries()) {
      assert.equal(frame.tick, tick); assert.equal(frame.firstStep, tick * 14 + 1);
      assert.equal(frame.left.length, 14); assert.equal(frame.right.length, 14); assert.equal(frame.playerEars.length, 28);
      assert(frame.playerEars.every(Number.isFinite)); assert.equal(typeof frame.caught, 'boolean');
      const result = brain.update({ firstStep: frame.firstStep, pose: frame.pose, left: Float32Array.from(frame.left), right: Float32Array.from(frame.right) }, frame.routeReply, frame.ownSound);
      assert.deepEqual(result.hearing, frame.hearing); assert.equal(await hashJson(brain.snapshot()), frame.brainHash);
      assert.equal(result.mode, frame.mode); assert.equal(brain.snapshot().alert, frame.alert); decisions++;
      if (frame.caught) catches++;
      if (tick >= 120) { if (result.hearing.heard && !frame.ownSound) heardTicks++; if (result.mode === 'hunt') huntTicks++; peakAlert = Math.max(peakAlert, frame.alert); }
      playerEarEnergy += frame.playerEars.reduce((sum, v) => sum + v * v, 0);
    }
    assert.deepEqual(arm.summary, { catches, heardTicks, huntTicks, footEvents: walking ? 1 : 0, peakAlert, playerEarEnergy, finalMode: brain.snapshot().mode });
    assert(arm.sources.every((s) => Number.isInteger(s.step) && s.step >= 120 * 14 && s.step < 300 * 14 && Number.isInteger(s.cell) && s.cell >= 0 && s.cell < 160 * 80 && Number.isFinite(s.value)));
  }
  const [still, silentCloak, walk, wrapped] = trial.arms;
  assert(still && silentCloak && walk && wrapped);
  assert([still, silentCloak].every((arm) => !arm.sources.length && !arm.summary.catches && !arm.summary.heardTicks && arm.summary.playerEarEnergy === 0));
  assert(walk.trace.every((f, i) => f.player.x === wrapped.trace[i]!.player.x && f.player.y === wrapped.trace[i]!.player.y));
  assert(walk.sources.length > 0 && walk.sources.length === wrapped.sources.length);
  assert(walk.sources.every((s, i) => s.step === wrapped.sources[i]!.step && s.cell === wrapped.sources[i]!.cell && Math.fround(s.value * 0.25) === wrapped.sources[i]!.value));
  assert(trial.matchedMovement && trial.quarterSources && trial.silentControls);
}
const result = { input, sha256: createHash('sha256').update(raw).digest('hex'), trials: 4, arms: 16, decisions, passed: true,
  scope: 'Saved permitted-input decision replay and matched-control consistency, not an independent physical solve or campaign acceptance.' };
await writeFile(`${input}.audit.json`, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' }); console.log(JSON.stringify(result));
