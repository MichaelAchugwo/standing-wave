import { writeFile } from 'node:fs/promises';
import { chapter7Extension, extensionCommands, extensionTicks } from './chapter7-extension-fixture';
import { hashJson } from '../../src/core/hash';
import { parseChapter } from '../../src/game/campaign';
import { parseReplay } from '../../src/core/replay';

const [contentPath, replayPath] = process.argv.slice(2);
if (process.argv.length !== 4 || !contentPath || !replayPath) throw Error('Usage: chapter7-draft-layout.ts unused-content.json unused-solution.json');
const content = chapter7Extension(); content.level.id = 'chapter-7-draft';
// Mid-level checkpoint: corridor before the glass gallery, covering the bell
// placement/hum position on the authored route, outside the creature's chamber.
content.level = { ...content.level, checkpoints: [...content.level.checkpoints, { id: 'gallery-approach', position: { x: 99, y: 71 } }] };
parseChapter(content);
const commands = Array.from({ length: extensionTicks }, (_, tick) => extensionCommands(tick, 'bell-hum')
  .map((command, sequence) => ({ tick, sequence, command }))).flat();
// The prototype's exact 12.3 pitch is between slider steps. This measured
// route uses a value selectable by the ordinary fine-tuning controls.
for (const entry of commands) if (entry.command.kind === 'hum' && entry.tick >= 511) entry.command = { ...entry.command, pitch: 0.242 };
const replay = parseReplay({ version: 1, levelId: content.level.id, levelHash: await hashJson(content), seed: 1, durationTicks: extensionTicks, commands });
await writeFile(contentPath, JSON.stringify(content), { flag: 'wx' });
await writeFile(replayPath, JSON.stringify(replay, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify({ contentPath, replayPath, levelHash: replay.levelHash }));
