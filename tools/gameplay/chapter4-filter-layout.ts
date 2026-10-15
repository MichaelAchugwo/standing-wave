import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { chapter4Filter } from './chapter4-filter-fixture';
import { parseChapter } from '../../src/game/campaign';
import { hashJson } from '../../src/core/hash';
import { parseReplay, assertReplayMatchesLevel } from '../../src/core/replay';

const [input, contentPath, replayPath] = process.argv.slice(2);
if (process.argv.length !== 5 || !input || !contentPath || !replayPath) throw Error('Usage: chapter4-filter-layout.ts completed-report.json unused-content.json unused-replay.json');
const report = JSON.parse(await readFile(input, 'utf8'));
assert.equal(report.status, 'completed');
const arm = report.results.find((r: { arm: string }) => r.arm === 'route-deep');
assert.ok(arm); assert.deepEqual(arm.content, chapter4Filter());
assert.equal(arm.summary.completed, true); assert.equal(arm.summary.hunts, 0); assert.equal(arm.summary.catches, 0);
const originalReplay = parseReplay(arm.replay); assertReplayMatchesLevel(originalReplay, arm.content.level.id, await hashJson(arm.content));
const content = chapter4Filter(); content.level.id = 'chapter-4-filter-draft';
// Mid-level checkpoint just past the filter passage, below the listener room.
content.level = { ...content.level, checkpoints: [...content.level.checkpoints, { id: 'passage-end', position: { x: 100, y: 40 } }] }; parseChapter(content);
const replay = parseReplay({ ...originalReplay, levelId: content.level.id, levelHash: await hashJson(content) });
await writeFile(contentPath, JSON.stringify(content), { flag: 'wx' }); await writeFile(replayPath, JSON.stringify(replay), { flag: 'wx' });
console.log(JSON.stringify({ contentPath, replayPath, hash: replay.levelHash, commands: replay.commands.length }));
