import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { chapter5Echo } from './chapter5-hall-fixture';
import { parseChapter } from '../../src/game/campaign';
import { hashJson } from '../../src/core/hash';
import { parseReplay } from '../../src/core/replay';

const [input, contentPath, replayPath] = process.argv.slice(2);
if (!input || !contentPath || !replayPath || process.argv.length !== 5) throw Error('Usage: chapter5-hall-layout.ts completed-route-report.json unused-content.json unused-replay.json');
const report = JSON.parse(await readFile(input, 'utf8'));
assert.equal(report.status, 'completed'); assert.equal(report.results.length, 4);
const arm = report.results.find((r: { action: string; layout: string }) => r.action === 'claps' && r.layout === 'stone');
const control = report.results.find((r: { action: string; layout: string }) => r.action === 'claps' && r.layout === 'moss');
assert.ok(arm && control); assert.equal(arm.summary.completed, true); assert.equal(arm.summary.hunts, 0); assert.equal(arm.summary.catches, 0);
assert.equal(control.summary.completed, false); assert.equal(control.summary.catches, 0); assert.equal(control.summary.hunts, 0);
const content = chapter5Echo('stone', 'southwest'); content.level.exit = { x: 88, y: 40 };
assert.deepEqual(arm.content, content); assert.equal(arm.levelHash, await hashJson(content)); assert.deepEqual(arm.replay, control.replay);
assert.deepEqual(arm.replay, [
  { tick: 0, sequence: 0, command: { kind: 'clap' } }, { tick: 60, sequence: 0, command: { kind: 'clap' } },
  { tick: 90, sequence: 0, command: { kind: 'move', x: Math.SQRT1_2, y: -Math.SQRT1_2 } },
  { tick: 201, sequence: 0, command: { kind: 'move', x: 0, y: -1 } },
  { tick: 451, sequence: 0, command: { kind: 'move', x: 0, y: 0 } }, { tick: 451, sequence: 1, command: { kind: 'interact' } },
]);
content.level.id = 'chapter-5-echo-draft'; parseChapter(content);
const replay = parseReplay({ version: 1, levelId: content.level.id, levelHash: await hashJson(content), seed: 1, durationTicks: 480, commands: arm.replay });
await writeFile(contentPath, JSON.stringify(content), { flag: 'wx' }); await writeFile(replayPath, JSON.stringify(replay), { flag: 'wx' });
console.log(JSON.stringify({ contentPath, replayPath, levelHash: replay.levelHash }));
