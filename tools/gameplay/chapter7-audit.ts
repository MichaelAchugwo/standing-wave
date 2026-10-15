import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import data from '../../src/content/chapters/chapter-7-draft.json';
import solution from '../../src/content/chapters/chapter-7-draft-solution.json';
import { parseChapter } from '../../src/game/campaign';
import { parseReplay } from '../../src/core/replay';
import { hashJson } from '../../src/core/hash';
import type { PlayerState } from '../../src/game/player';
import type { HandBellState } from '../../src/game/hand-bell';
import type { MonsterBodySnapshot } from '../../src/world/encounter';
import type { SoundDoorSnapshot } from '../../src/world/sound-doors';

interface Arm {
  name: string; replay: unknown; finalHash: string;
  trace: { tick: number; player: { x: number; y: number }; pose: { x: number; y: number; heading: number }; mode: string; lastHeard: number; caught: boolean;
    door: { energy: number; aboveSteps: number; openedAt: number | null }; total: number[]; attribution: number[] }[];
  final: { player: PlayerState; monster: MonsterBodySnapshot; bell: HandBellState; doors: SoundDoorSnapshot; rattleEnergy: number };
  summary: { completed: boolean; hunts: number; catches: number; placed: boolean; openedAt: number | null; doorPeakRms: number; mode: string };
}
const input = process.argv[2]; if (process.argv.length !== 3 || !input) throw Error('Usage: chapter7-audit.ts report.json');
const raw = await readFile(input), report = JSON.parse(raw.toString('utf8')) as { schemaVersion: number; status: string; levelHash: string; protocol: unknown; arms: Arm[] };
assert.equal(report.schemaVersion, 1); assert.equal(report.status, 'completed'); assert.equal(report.levelHash, await hashJson(data));
assert.deepEqual(report.protocol, { ticks: 480, stopHumTick: 150, turnTick: 159, stopMoveTick: 209, pitch: 0.04, detunedPitch: 0.35 });
assert.deepEqual(report.arms.map((a) => a.name), ['hum', 'detuned', 'silent']);
const world = parseChapter(data), definition = world.doors[0]!, decay = Math.exp(-1 / definition.averagingSteps), summaries = [];
for (const arm of report.arms) {
  assert.match(arm.finalHash, /^[0-9a-f]{64}$/); assert.equal(arm.trace.length, 480);
  const expected = structuredClone(solution);
  if (arm.name === 'silent') expected.commands.shift();
  if (arm.name === 'detuned') for (const entry of expected.commands) if (entry.command.kind === 'hum') entry.command.pitch = 0.35;
  assert.deepEqual(parseReplay(arm.replay), parseReplay(expected));
  let energy = 0, aboveSteps = 0, openedAt: number | null = null, hunts = 0, catches = 0, peak = 0;
  for (const [tick, frame] of arm.trace.entries()) {
    assert.equal(frame.tick, tick); assert.equal(frame.total.length, 84); assert.equal(frame.attribution.length, 252);
    assert([...frame.total, ...frame.attribution].every(Number.isFinite));
    for (let k = 0; k < 14; k++) {
      const pressure = frame.total[k * 6 + 5]!; energy = decay * energy + (1 - decay) * pressure * pressure;
      if (openedAt === null) {
        aboveSteps = energy >= definition.thresholdRms ** 2 ? aboveSteps + 1 : 0;
        if (aboveSteps === definition.requiredSteps) openedAt = tick * 14 + k + 1;
      }
    }
    assert.deepEqual(frame.door, { energy, aboveSteps, openedAt }); peak = Math.max(peak, energy);
    if (frame.mode === 'hunt') hunts++; if (frame.caught) catches++;
  }
  assert.deepEqual(arm.final.doors.doors[0], { energy, aboveSteps, openedAt }); assert.equal(arm.final.doors.expected, 6721);
  assert.equal(arm.final.player.step, 6720); assert.equal(arm.final.monster.state.step, 6720);
  assert.deepEqual(arm.final.bell, { version: 1, held: false, placed: { x: 37, y: 18, step: 2100 } });
  const atExit = arm.trace[209]!.player, completed = Math.hypot(atExit.x - world.roomData.exit.x, atExit.y - world.roomData.exit.y) <= world.roomData.exit.radius;
  assert.equal(arm.final.player.completed, completed); assert.equal(completed, arm.name === 'hum'); assert.equal(hunts, 0); assert.equal(catches, 0);
  assert.deepEqual(arm.summary, { completed, hunts, catches, placed: true, openedAt, doorPeakRms: Math.sqrt(peak), mode: arm.final.monster.state.mode });
  if (arm.name === 'hum') assert(openedAt !== null && openedAt < 150 * 14); else assert.equal(openedAt, null);
  summaries.push({ name: arm.name, ...arm.summary });
}
const result = { input, sha256: createHash('sha256').update(raw).digest('hex'), passed: true, doorSamplesRecomputed: 20160, summaries,
  scope: 'Independent saved-pressure door recurrence, content-bound commands and outcome consistency. No second field solve or independent brain replay; draft is not campaign acceptance.' };
await writeFile(input + '.audit.json', JSON.stringify(result, null, 2) + '\n', { flag: 'wx' }); console.log(JSON.stringify(result));
