import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { chapelContent } from './chapel-fixture';
import { CHAPEL_PLANS } from './chapel-plans';
import { parseChapter } from '../../src/game/campaign';
import { hashJson } from '../../src/core/hash';
import { parseReplay } from '../../src/core/replay';

/** Export the chapter-five chapel draft from a completed probe report. The
 * report must show the guarded crossing: the lure route completes without a
 * hunt and every probed reckless arm is caught. Other arms (sneak, quiet, moss)
 * are reported as measured; none is assumed. Content is regenerated from the
 * plan, never copied from the report, and must hash to the report's level. */
const [input, contentPath, replayPath] = process.argv.slice(2);
if (!input || !contentPath || !replayPath || process.argv.length !== 5) throw Error('Usage: chapel-layout.ts completed-probe.json unused-content.json unused-replay.json');
const report = JSON.parse(await readFile(input, 'utf8')) as { plan: string; results: { arm: string; levelHash: string; completedAt: number | null; caughtAt: number | null; huntEntries: number; replay: unknown[] }[] };
assert.equal(report.plan, 'chapel');
const arm = (name: string) => { const found = report.results.find((r) => r.arm === name); assert.ok(found, `Missing ${name} arm`); return found; };
const claps = arm('claps');
assert.notEqual(claps.completedAt, null); assert.equal(claps.caughtAt, null); assert.equal(claps.huntEntries, 0);
const reckless = report.results.filter((r) => r.arm.startsWith('reckless:'));
assert.ok(reckless.length >= 1 && reckless.every((r) => r.caughtAt !== null), 'Every probed reckless arm must be caught.');
const probed = chapelContent(CHAPEL_PLANS.chapel!);
assert.equal(claps.levelHash, await hashJson(probed));
const content = chapelContent(CHAPEL_PLANS.chapel!, 'stone', 'chapter-5-echo-draft');
parseChapter(content);
const durationTicks = claps.completedAt! + 1;
const replay = parseReplay({ version: 1, levelId: content.level.id, levelHash: await hashJson(content), seed: 1, durationTicks, commands: claps.replay });
await writeFile(contentPath, JSON.stringify(content), { flag: 'wx' }); await writeFile(replayPath, JSON.stringify(replay, null, 2), { flag: 'wx' });
console.log(JSON.stringify({ contentPath, replayPath, levelHash: replay.levelHash, durationTicks, commands: replay.commands.length }));
