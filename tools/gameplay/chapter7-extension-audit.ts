import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { chapter7Extension, extensionCommands, extensionTicks, extensionArms, type ExtensionArm } from './chapter7-extension-fixture';
import { parseChapter } from '../../src/game/campaign';
import { parseReplay } from '../../src/core/replay';
import { hashJson } from '../../src/core/hash';
import type { PlayerState } from '../../src/game/player';
import type { MonsterBodySnapshot } from '../../src/world/encounter';
import type { HandBellState } from '../../src/game/hand-bell';
import type { GlassSnapshot } from '../../src/world/glass';
import type { SoundDoorSnapshot } from '../../src/world/sound-doors';

interface Frame {
  tick: number; player: PlayerState; monster: MonsterBodySnapshot; bell: HandBellState; caught: boolean;
  door: SoundDoorSnapshot['doors'][number]; pane: GlassSnapshot['panes'][number]; total: number[]; attribution: number[];
}
interface Arm {
  name: ExtensionArm; replay: unknown; trace: Frame[]; finalHash: string;
  final: { player: PlayerState; monster: MonsterBodySnapshot; bell: HandBellState; doors: SoundDoorSnapshot; glass: GlassSnapshot };
  summary: { completed: boolean; hunts: number; catches: number; placed: boolean; openedAt: number | null; brokenAt: number | null; doorPeakRms: number; glassPeakRms: number };
}
const input = process.argv[2]; if (!input || process.argv.length !== 3) throw Error('Usage: chapter7-extension-audit.ts report.json');
const raw = await readFile(input), report = JSON.parse(raw.toString('utf8')) as {
  schemaVersion: number; status: string; content: unknown; levelHash: string; protocol: { ticks: number; arms: ExtensionArm[] }; arms: Arm[];
};
assert.equal(report.schemaVersion, 1); assert.equal(report.status, 'completed');
assert.deepEqual(report.content, chapter7Extension()); assert.equal(report.levelHash, await hashJson(report.content));
assert.equal(report.protocol.ticks, extensionTicks); assert.deepEqual(report.arms.map((a) => a.name), report.protocol.arms);
assert.equal(new Set(report.protocol.arms).size, report.arms.length); assert(report.arms.length > 0);
const world = parseChapter(report.content), d = world.doors[0]!, g = world.glass[0]!, summaries = [];
const dd = Math.exp(-1 / d.averagingSteps), gd = Math.exp(-1 / g.averagingSteps);
for (const arm of report.arms) {
  assert(extensionArms.includes(arm.name)); assert.equal(arm.trace.length, extensionTicks); assert.match(arm.finalHash, /^[0-9a-f]{64}$/);
  const commands = Array.from({ length: extensionTicks }, (_, tick) => extensionCommands(tick, arm.name).map((command, sequence) => ({ tick, sequence, command }))).flat();
  assert.deepEqual(parseReplay(arm.replay), { version: 1, levelId: world.level.id, levelHash: report.levelHash, seed: 1, durationTicks: extensionTicks, commands });
  let doorEnergy = 0, glassEnergy = 0, doorAbove = 0, glassAbove = 0, openedAt: number | null = null, brokenAt: number | null = null;
  let hunts = 0, catches = 0, doorPeak = 0, glassPeak = 0, completed = false;
  for (const [tick, frame] of arm.trace.entries()) {
    assert.equal(frame.tick, tick); assert.equal(frame.total.length, 98); assert.equal(frame.attribution.length, 294);
    assert([...frame.total, ...frame.attribution].every(Number.isFinite));
    assert.equal(frame.player.step, (tick + 1) * 14); assert.equal(frame.monster.state.step, frame.player.step);
    for (let k = 0; k < 14; k++) {
      const dp = frame.total[k * 7 + 6]!, gp = frame.total[k * 7 + 5]!;
      doorEnergy = dd * doorEnergy + (1 - dd) * dp * dp;
      if (openedAt === null) { doorAbove = doorEnergy >= d.thresholdRms ** 2 ? doorAbove + 1 : 0; if (doorAbove === d.requiredSteps) openedAt = tick * 14 + k + 1; }
      if (brokenAt === null) {
        glassEnergy = gd * glassEnergy + (1 - gd) * gp * gp;
        glassAbove = glassEnergy >= g.thresholdRms ** 2 ? glassAbove + 1 : 0; if (glassAbove === g.requiredSteps) brokenAt = tick * 14 + k + 1;
      }
    }
    assert.deepEqual(frame.door, { energy: doorEnergy, aboveSteps: doorAbove, openedAt });
    assert.deepEqual(frame.pane, { energy: glassEnergy, aboveSteps: glassAbove, brokenAt });
    doorPeak = Math.max(doorPeak, doorEnergy); glassPeak = Math.max(glassPeak, glassEnergy);
    if (frame.monster.state.mode === 'hunt') hunts++; if (frame.caught) catches++;
    // Interact checks the position before this tick's movement.
    const p = tick === 0 ? world.roomData.spawn : arm.trace[tick - 1]!.player;
    if (extensionCommands(tick, arm.name).some((c) => c.kind === 'interact') && Math.hypot(p.x - world.roomData.exit.x, p.y - world.roomData.exit.y) <= world.roomData.exit.radius) completed = true;
    assert.equal(frame.player.completed, completed);
  }
  const last = arm.trace.at(-1)!;
  assert.deepEqual(arm.final.player, last.player); assert.deepEqual(arm.final.monster, last.monster); assert.deepEqual(arm.final.bell, last.bell);
  assert.deepEqual(arm.final.doors.doors, [last.door]); assert.deepEqual(arm.final.glass.panes, [last.pane]);
  assert.equal(arm.final.doors.expected, extensionTicks * 14 + 1); assert.equal(arm.final.glass.expected, extensionTicks * 14 + 1);
  assert.deepEqual(arm.final.doors.definitions, world.doors); assert.deepEqual(arm.final.glass.definitions, world.glass);
  assert.deepEqual(arm.summary, { completed, hunts, catches, placed: !!last.bell.placed, openedAt, brokenAt, doorPeakRms: Math.sqrt(doorPeak), glassPeakRms: Math.sqrt(glassPeak) });
  summaries.push({ name: arm.name, ...arm.summary });
}
const result = { input, sha256: createHash('sha256').update(raw).digest('hex'), passed: true, summaries,
  mechanismSamplePairs: report.arms.length * extensionTicks * 14,
  scope: 'Saved-pressure door/glass recurrence, exact authored commands, clocks and outcome consistency. No independent field/brain solve or final-field hash authentication.' };
await writeFile(input + '.audit.json', JSON.stringify(result, null, 2) + '\n', { flag: 'wx' }); console.log(JSON.stringify(result));
