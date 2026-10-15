import { ACOUSTICS } from '../../src/acoustics/config';
import { parseChapter } from '../../src/game/campaign';

/** Authored candidate using the measured eleven-chamber geometry unchanged. */
export function chapter4Filter(expansions = true) {
  const width = 152, height = 96, halo = 8, materials = new Uint8Array(width * height);
  const fill = (left: number, top: number, right: number, bottom: number, value: number) => {
    for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) materials[y * width + x] = value;
  };
  fill(8, 8, 143, 87, 1);
  fill(12, 60, 35, 82, 0); fill(24, 38, 29, 67, 0); fill(24, 38, 103, 43, 0);
  if (expansions) for (let i = 0; i < 11; i++) fill(33 + i * 6, 35, 35 + i * 6, 46, 0);
  fill(98, 20, 103, 43, 0); fill(98, 20, 113, 25, 0); fill(108, 12, 139, 34, 0);
  const original = materials.slice();
  for (let y = 9; y < 87; y++) for (let x = 9; x < 143; x++) {
    const cell = y * width + x;
    if ((x < 36 || x >= 108) && original[cell] === 1 && [cell - 1, cell + 1, cell - width, cell + width].some((i) => original[i] === 0)) materials[cell] = 3;
  }
  const walkable = Array.from(materials, (v, i) => v === 0 && i % width >= halo && i % width < width - halo && Math.floor(i / width) >= halo && Math.floor(i / width) < height - halo);
  const content = { level: { version: 1, id: 'chapter-4-filter-candidate', titleKey: 'chapter4Title', chapter: 4,
    map: { width, height, cellSizeMeters: ACOUSTICS.cellSize, materials: [...materials], walkable },
    spawn: { x: 20, y: 72 }, exit: { x: 134, y: 29 }, checkpoints: [{ id: 'entry', position: { x: 20, y: 72 } }] },
  halo, floors: Array<number>(width * height).fill(0), carriedStone: false,
  monster: { home: { x: 125.5 * ACOUSTICS.cellSize, y: 22.5 * ACOUSTICS.cellSize, heading: 0 }, seed: 3917 } };
  parseChapter(content); return content;
}

// Normalized movement commands follow these authored floor positions. No
// creature state or privileged target coordinate influences the route.
export const filterRoute = [[27, 72.5], [27, 41], [101, 41], [101, 23], [112, 23], [112, 31], [134.5, 31]] as const;
