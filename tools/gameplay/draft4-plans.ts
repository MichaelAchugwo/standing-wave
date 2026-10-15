import { parseChapter } from '../../src/game/campaign';
import { ACOUSTICS } from '../../src/acoustics/config';
import { chapter4Filter } from './chapter4-filter-fixture';
import type { CellRect } from './chapel-fixture';
import type { ChapelRoute } from './chapel-plans';

/** Chapter-four candidates built on the measured filter geometry, unchanged
 * from the entry to the listener room. Edits apply on top of it: carved air
 * (walkable when wide enough for nobody to care), stone and moss fills, and
 * the exit and creature home. */
export interface Draft4Plan {
  readonly name: string;
  readonly carve?: readonly CellRect[];
  readonly stone?: readonly CellRect[];
  readonly moss?: readonly CellRect[];
  readonly exit: readonly [number, number];
  readonly home: readonly [number, number, number];
}

export function draft4Content(plan: Draft4Plan, id = `chapter-4-candidate-${plan.name}`) {
  const content = chapter4Filter(), map = content.level.map, width = map.width;
  const paint = (rects: readonly CellRect[] | undefined, material: number, walkable: boolean) => {
    for (const [left, top, right, bottom] of rects ?? []) for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) {
      if (x < content.halo || y < content.halo || x >= width - content.halo || y >= map.height - content.halo) throw Error('Draft-four edit reaches the halo.');
      map.materials[y * width + x] = material; map.walkable[y * width + x] = walkable;
    }
  };
  paint(plan.carve, 0, true); paint(plan.stone, 1, false); paint(plan.moss, 3, false);
  content.level.id = id; content.level.exit = { x: plan.exit[0], y: plan.exit[1] };
  content.monster = { home: { x: plan.home[0] * ACOUSTICS.cellSize, y: plan.home[1] * ACOUSTICS.cellSize, heading: plan.home[2] }, seed: content.monster.seed };
  parseChapter(content); return content;
}

export const DRAFT4_PLANS: Record<string, Draft4Plan> = {
  // The measured draft: exit 0.89 m from the sleeping creature.
  current: { name: 'current', exit: [134, 29], home: [125.5, 22.5, 0] },
  // Exit at the end of a 1.09 m corridor the creature sleeps in, and a sound-only
  // duct (0.23 m) from the filter passage to the room's far north-west corner.
  d1: { name: 'd1', exit: [136, 22], home: [131.5, 22.5, Math.PI],
    stone: [[124, 12, 139, 15], [124, 30, 139, 34]],
    carve: [[90, 12, 92, 37], [90, 12, 107, 14]] },
};

export const DRAFT4_ROUTES: Record<string, ChapelRoute> = {
  current: { claps: [], start: 120, gait: 'sneak', hum: { start: 0, end: 120, pitch: 0 }, waypoints: [[27, 72.5], [27, 41], [101, 41], [101, 23], [112, 23], [112, 31], [134.5, 31]] },
  // Sneak to the duct mouth, hum deep, wait while the creature goes to the far corner, then cross.
  d1: { claps: [710], start: 0, gait: 'sneak', hum: { start: 700, end: 820, pitch: 0 }, waypoints: [[27, 72.5], [27, 41], [91, 40, 1000], [101, 41], [101, 23], [114, 23], [118, 27], [126, 26], [136, 22]] },
};
