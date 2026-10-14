import { writeFile } from 'node:fs/promises';
import { parseChapter } from '../../src/game/campaign';
import { ACOUSTICS } from '../../src/acoustics/config';

const [output = 'src/content/chapters/chapter-4-draft.json'] = process.argv.slice(2);
if (process.argv.length > 3) throw new Error('Usage: chapter4-layout.ts [unused-output.json]');
// Candidate only: not in the shipped campaign until ordinary replay and browser
// behavior are proven. All walls/materials are explicit physical cells.
const width = 224, height = 128, halo = 16;
const materials = new Uint8Array(width * height), floors = new Uint8Array(width * height);
const set = (x: number, y: number, material: number) => { materials[y * width + x] = material; };
for (let y = 16; y <= 111; y++) for (let x = 16; x <= 207; x++) {
  if (x === 16 || x === 207 || y === 16 || y === 111) set(x, y, 1);
  else if (x === 17 || x === 206 || y === 17 || y === 110) set(x, y, 3);
}
for (const wall of [{ x: 80, top: 18, bottom: 80 }, { x: 112, top: 48, bottom: 109 }, { x: 144, top: 18, bottom: 80 }]) {
  for (let y = wall.top; y <= wall.bottom; y++) set(wall.x, y, 1);
}
for (let y = 40; y <= 72; y++) for (let x = 24; x <= 64; x++) {
  if (x === 24 || x === 64 || y === 40 || y === 72) set(x, y, 1);
  else floors[y * width + x] = 3;
}
for (let y = 54; y <= 59; y++) set(64, y, 0);
for (let x = 160; x <= 206; x++) { set(x, 50, 1); set(x, 63, 1); }
const walkable = Array.from(materials, (material, cell) => {
  const x = cell % width, y = Math.floor(cell / width);
  return material === 0 && x >= 18 && x <= 205 && y >= 18 && y <= 109;
});
const candidate = { level: { version: 1, id: 'chapter-4', titleKey: 'chapter4Title', chapter: 4,
  map: { width, height, cellSizeMeters: ACOUSTICS.cellSize, materials: [...materials], walkable }, spawn: { x: 56, y: 56 }, exit: { x: 197, y: 56 },
  checkpoints: [{ id: 'entry', position: { x: 56, y: 56 } }] }, halo, floors: [...floors], carriedStone: false,
  monster: { home: { x: 180.5 * ACOUSTICS.cellSize, y: 56.5 * ACOUSTICS.cellSize, heading: 0 }, seed: 3917 } };
parseChapter(candidate);
await writeFile(output, JSON.stringify(candidate), { flag: 'wx' });
console.log(`Created validated, unshipped draft: ${output}`);
