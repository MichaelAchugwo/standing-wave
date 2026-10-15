import { writeFile } from 'node:fs/promises';
import { bellRoom, bellRoomData } from '../../src/game/bell-room';
import { parseChapter } from '../../src/game/campaign';
import { ACOUSTICS } from '../../src/acoustics/config';

const output = process.argv[2]; if (process.argv.length !== 3 || !output) throw Error('Usage: chapter7-layout.ts unused-output.json');
const world = bellRoom(), { width, height, halo } = world;
const materials = [...world.materials], walkable = [...world.map.walkable], floors = [...world.floors];
// Actual enclosing walls and passive moss lining. Re-measure the cavity in
// this room; the earlier open-boundary Bell Room result is not inherited.
for (let y = halo; y < height - halo; y++) for (let x = halo; x < width - halo; x++) {
  const i = y * width + x;
  if (x === halo || x === width - halo - 1 || y === halo || y === height - halo - 1) { materials[i] = 1; walkable[i] = false; }
  else if (materials[i] === 0 && (x === halo + 1 || x === width - halo - 2 || y === halo + 1 || y === height - halo - 2)) { materials[i] = 3; floors[i] = 3; }
}
const candidate = { level: { version: 1, id: 'chapter-7-draft', titleKey: 'chapter7Title', chapter: 7,
  map: { ...world.map, materials, walkable }, spawn: { x: 37, y: 30 }, exit: { x: 18, y: 30 }, checkpoints: [{ id: 'entry', position: { x: 37, y: 30 } }] },
  halo, floors, carriedStone: false, handBell: true, doors: world.doors, rattle: bellRoomData.rattle,
  monster: { home: { x: 15.5 * ACOUSTICS.cellSize, y: 16.5 * ACOUSTICS.cellSize, heading: 1.1 }, seed: 3917 }, worldSources: [],
  doorFeedback: [{ id: bellRoomData.door.id, x: bellRoomData.cavity.left, y: bellRoomData.cavity.mouthY }] };
parseChapter(candidate);
await writeFile(output, JSON.stringify(candidate), { flag: 'wx' }); console.log('Wrote validated chapter-seven chamber draft: ' + output);
