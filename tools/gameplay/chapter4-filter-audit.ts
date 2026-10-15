import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { chapter4Filter } from './chapter4-filter-fixture';
import { parseReplay, assertReplayMatchesLevel } from '../../src/core/replay';
import { canonicalJson, hashJson } from '../../src/core/hash';
import { Hearing } from '../../src/monster/perception';
import type { PlayerState } from '../../src/game/player';
import type { MonsterBodySnapshot } from '../../src/world/encounter';
import { sourceProvenance } from '../perf-preflight/provenance';

interface Row { tick: number; player: PlayerState; monster: { pose: MonsterBodySnapshot['state']['pose']; mode: string; ownSoundUntil: number; lastHeard: number }; caught: boolean; pressure: number[]; attribution: number[] }
interface Arm { arm: string; content: ReturnType<typeof chapter4Filter>; levelHash: string; replay: unknown; trace: Row[];
  final: { player: PlayerState; monster: MonsterBodySnapshot }; summary: { completed: boolean; hunts: number; catches: number; firstListen: number | null; maxDisplacement: number; finalMode: string } }
const [output, ...paths] = process.argv.slice(2);
if (!output || !paths.length) throw Error('Pass an unused output and chapter4-filter world reports.');
const hash = (bytes: Uint8Array | string) => createHash('sha256').update(bytes).digest('hex');
const runtime = await sourceProvenance(process.cwd(), 'room-prototype'), results = [];
for (const path of paths) {
  const bytes = await readFile(path), r = JSON.parse(bytes.toString('utf8')) as { status: string; results: Arm[] };
  assert.equal(r.status, 'completed'); const arms = [];
  for (const a of r.results) {
    assert.deepEqual(a.content, chapter4Filter(!a.arm.startsWith('control'))); assert.equal(a.levelHash, await hashJson(a.content));
    const replay = parseReplay(a.replay); assertReplayMatchesLevel(replay, a.content.level.id, a.levelHash);
    assert.equal(a.trace.length, replay.durationTicks);
    const hearing = new Hearing(); let lastHeard = 0, firstListen: number | null = null, hunts = 0, catches = 0, maxDisplacement = 0;
    for (const [tick, row] of a.trace.entries()) {
      assert.equal(row.tick, tick); assert.equal(row.player.step, (tick + 1) * 14);
      assert.equal(row.pressure.length, 70); assert.equal(row.attribution.length, 210);
      assert.ok([...row.pressure, ...row.attribution].every(Number.isFinite));
      const left = Float32Array.from({ length: 14 }, (_, k) => row.pressure[k * 5 + 3]!);
      const right = Float32Array.from({ length: 14 }, (_, k) => row.pressure[k * 5 + 4]!);
      const heard = hearing.consume({ firstStep: tick * 14 + 1, left, right, pose: row.monster.pose });
      if (heard.heard && heard.step > row.monster.ownSoundUntil) lastHeard = heard.step;
      assert.equal(row.monster.lastHeard, lastHeard);
      if (firstListen === null && row.monster.mode === 'listen') firstListen = tick;
      if (row.monster.mode === 'hunt') hunts++; if (row.caught) catches++;
      maxDisplacement = Math.max(maxDisplacement, Math.hypot(row.monster.pose.x - a.content.monster.home.x, row.monster.pose.y - a.content.monster.home.y));
    }
    assert.equal(canonicalJson(hearing.snapshot()), canonicalJson(a.final.monster.listener.brain.hearing));
    assert.deepEqual(a.final.player, a.trace.at(-1)!.player);
    assert.equal(a.summary.completed, a.final.player.completed); assert.equal(a.summary.firstListen, firstListen);
    assert.equal(a.summary.hunts, hunts); assert.equal(a.summary.catches, catches); assert.equal(a.summary.maxDisplacement, maxDisplacement); assert.equal(a.summary.finalMode, a.trace.at(-1)!.monster.mode);
    arms.push({ arm: a.arm, observations: a.trace.length, ...a.summary });
  }
  results.push({ path, sha256: hash(bytes), arms });
}
const after = await sourceProvenance(process.cwd(), 'room-prototype'); assert.equal(after.commit, runtime.commit); assert.equal(after.fingerprint, runtime.fingerprint);
await writeFile(output, JSON.stringify({ status: 'reproduced', runtime, results,
  scope: 'Saved moving-pose ears replay through production hearing, self-sound eligibility and trace/summary/content consistency. Does not repropagate fields or independently replay pathfinding/collision.' }, null, 2), { flag: 'wx' });
console.log(JSON.stringify({ output, results }));
