import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { parseChapter } from '../../src/game/campaign';

// Fixed factorial comparison: preserve all bend walls, source and listener
// positions. Replace the acoustic aperture with body-blocking bars, remove
// the final corridor walls, or apply both changes. No waveform/threshold edits.
const [directory] = process.argv.slice(2);
if (!directory || process.argv.length !== 3) throw new Error('Usage: corner-enclosures.ts unused-directory');
const original = JSON.parse(await readFile('src/content/chapters/chapter-4-draft.json', 'utf8'));
await mkdir(dirname(directory), { recursive: true });
await mkdir(directory, { recursive: false });
for (const [name, bars, corridor] of [['bars', true, true], ['no-corridor', false, false], ['bars-no-corridor', true, false]] as const) {
  const draft = structuredClone(original), map = draft.level.map;
  if (bars) for (let y = 41; y < 72; y++) {
    // A solid row every seventh cell leaves six-cell openings: passable for
    // the player, narrower than the monster's body.
    map.materials[y * map.width + 64] = (y - 40) % 7 === 0 ? 1 : 0;
  }
  if (!corridor) for (let x = 160; x <= 205; x++) {
    map.materials[50 * map.width + x] = 0; map.materials[63 * map.width + x] = 0;
  }
  for (let y = 18; y <= 109; y++) for (let x = 18; x <= 205; x++) map.walkable[y * map.width + x] = map.materials[y * map.width + x] === 0;
  parseChapter(draft);
  const bytes = JSON.stringify(draft), path = join(directory, `${name}.json`);
  await writeFile(path, bytes, { flag: 'wx' });
  console.log(JSON.stringify({ path, sha256: createHash('sha256').update(bytes).digest('hex') }));
}
