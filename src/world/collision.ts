import type { MaterialMap } from '../content/schema';

export interface CircleBody { x: number; y: number; radius: number }

/** Clamp one axis to first contact with a circle. Apply x, then y against
 * the accepted x position, just like static wall sliding. No body pushing. */
export function circleAxis(position: { x: number; y: number }, delta: number, axis: 'x' | 'y', radius: number, other?: CircleBody): number {
  const start = position[axis], end = start + delta;
  if (!other || delta === 0) return end;
  const cross = axis === 'x' ? 'y' : 'x', offset = position[cross] - other[cross], reach = radius + other.radius;
  if (Math.abs(offset) >= reach) return end;
  const span = Math.sqrt(Math.max(0, reach * reach - offset * offset)), low = other[axis] - span, high = other[axis] + span;
  // A restored tangent can be a few ulps inside the circle. Block further
  // inward motion without projecting backwards; outward motion remains free.
  if (delta > 0 && start < other[axis] && end > low) return Math.max(start, Math.min(end, low));
  if (delta < 0 && start > other[axis] && end < high) return Math.min(start, Math.max(end, high));
  return end;
}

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
