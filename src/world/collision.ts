import type { MaterialMap } from '../content/schema';

/** Circle against solid/nonwalkable cell rectangles, used by routing and motion. */
export function circleFits(map: MaterialMap, x: number, y: number, radius: number): boolean {
  const { width, height, cellSizeMeters: size, walkable, materials } = map;
  if (![x, y, radius].every(Number.isFinite) || radius < 0 || x - radius < 0 || y - radius < 0 || x + radius >= width * size || y + radius >= height * size) return false;
  for (let row = Math.floor((y - radius) / size); row <= Math.floor((y + radius) / size); row++) {
    for (let column = Math.floor((x - radius) / size); column <= Math.floor((x + radius) / size); column++) {
      const cell = row * width + column;
      if (walkable[cell] && materials[cell] !== 1) continue;
      const dx = x - Math.max(column * size, Math.min(x, (column + 1) * size));
      const dy = y - Math.max(row * size, Math.min(y, (row + 1) * size));
      if (dx * dx + dy * dy < radius * radius || radius === 0) return false;
    }
  }
  return true;
}
