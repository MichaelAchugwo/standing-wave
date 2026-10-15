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
  /** Walkable moss floor (floor id 3): quieter footsteps, same acoustics. */
  readonly mossFloor?: readonly CellRect[];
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
  for (const [left, top, right, bottom] of plan.mossFloor ?? []) for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) if (map.walkable[y * width + x]) content.floors[y * width + x] = 3;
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
  // d1's guarded corridor without the duct. A second, player-only mouth joins the
  // vertical passage to the antechamber's south side, and moss floors quiet the
  // approach: hum at the north mouth, then slip in by the south-west one.
  d2: { name: 'd2', exit: [136, 22], home: [131.5, 22.5, Math.PI],
    stone: [[124, 12, 139, 15], [124, 30, 139, 34]],
    carve: [[104, 29, 107, 34]],
    mossFloor: [[8, 36, 103, 43], [98, 16, 103, 43], [104, 26, 123, 34], [124, 24, 139, 29]] },
  // d2 woke to sneak steps from the spawn room (tick 85; the open room first heard
  // them at tick 260). Its rigid stone corridor fills ring; these are absorbing moss.
  d3: { name: 'd3', exit: [136, 22], home: [131.5, 22.5, Math.PI],
    moss: [[124, 12, 139, 15], [124, 30, 139, 34]],
    carve: [[104, 29, 107, 34]],
    mossFloor: [[8, 36, 103, 43], [98, 16, 103, 43], [104, 26, 123, 34], [124, 24, 139, 29]] },
  // d3's search walked its front/back mirror probe east into the corridor: facing
  // west, a west sound mirrors east. Sleeping facing north, it mirrors west again.
  d4: { name: 'd4', exit: [136, 22], home: [131.5, 22.5, -Math.PI / 2],
    moss: [[124, 12, 139, 15], [124, 30, 139, 34]],
    carve: [[104, 29, 107, 34]],
    mossFloor: [[8, 36, 103, 43], [98, 16, 103, 43], [104, 26, 123, 34], [124, 24, 139, 29]] },
  // d4's antechamber is too small for two mouths: the search reaches both. Here the
  // player's way in is a long moss-floored passage under the room that enters the
  // guarded corridor by a south gap beside the exit; the measured filter is untouched.
  d5: { name: 'd5', exit: [136, 22], home: [131.5, 22.5, -Math.PI / 2],
    moss: [[124, 12, 139, 15], [124, 30, 130, 34], [137, 30, 139, 34]],
    carve: [[98, 44, 103, 49], [104, 44, 136, 49], [131, 35, 136, 43]],
    mossFloor: [[24, 44, 29, 61], [8, 36, 103, 43], [98, 16, 103, 49], [104, 44, 136, 49], [131, 30, 136, 43], [124, 24, 139, 29]] },
  // To keep the hum lesson, the lower passage starts at the spawn leg, west of the
  // filter, and is lined with absorbing moss: a hum made at its mouth should reach the
  // creature mainly through the filter, and footsteps inside it should stay quiet.
  d6: { name: 'd6', exit: [136, 22], home: [131.5, 22.5, -Math.PI / 2],
    carve: [[30, 51, 136, 58], [131, 35, 136, 50]],
    moss: [[124, 12, 139, 15], [124, 30, 130, 34], [137, 30, 139, 34], [31, 51, 130, 51], [31, 58, 137, 58], [130, 35, 130, 50], [137, 35, 137, 57]],
    mossFloor: [[24, 44, 29, 61], [30, 52, 136, 57], [131, 30, 136, 50], [124, 24, 139, 29]] },
};

export const DRAFT4_ROUTES: Record<string, ChapelRoute> = {
  current: { claps: [], start: 120, gait: 'sneak', hum: { start: 0, end: 120, pitch: 0 }, waypoints: [[27, 72.5], [27, 41], [101, 41], [101, 23], [112, 23], [112, 31], [134.5, 31]] },
  // Sneak to the duct mouth, hum deep, wait while the creature goes to the far corner, then cross.
  d1: { claps: [710], start: 0, gait: 'sneak', hum: { start: 700, end: 820, pitch: 0 }, waypoints: [[27, 72.5], [27, 41], [91, 40, 1000], [101, 41], [101, 23], [114, 23], [118, 27], [126, 26], [136, 22]] },
  // Sneak to the top of the vertical passage, hum deep there, then go back down and in by the south-west mouth.
  d2: { claps: [], start: 0, gait: 'sneak', hum: { start: 960, end: 1080, pitch: 0 }, waypoints: [[27, 72.5], [27, 41], [101, 41], [101, 22, 1080], [101, 31.5], [112, 31.5], [124, 27.5], [133, 26]] },
  d3: { claps: [], start: 0, gait: 'sneak', hum: { start: 960, end: 1080, pitch: 0 }, waypoints: [[27, 72.5], [27, 41], [101, 41], [101, 22, 1080], [101, 31.5], [112, 31.5], [124, 27.5], [133, 26]] },
  d4: { claps: [], start: 0, gait: 'sneak', hum: { start: 960, end: 1080, pitch: 0 }, waypoints: [[27, 72.5], [27, 41], [101, 41], [101, 22, 1080], [101, 31.5], [112, 31.5], [124, 27.5], [133, 26]] },
  // Sneak to the junction, hum deep there for a second, then take the lower passage while the creature searches the west.
  // (A first version hummed from tick 640 while still in the filter corridor; the creature was home again too soon, d5-1.json.)
  d5: { claps: [], start: 0, gait: 'sneak', hum: { start: 845, end: 905, pitch: 0 }, waypoints: [[27, 72.5], [27, 41], [101, 41], [101, 46.5, 905], [133.5, 46.5], [133.5, 30], [135, 26]] },
  // Straight through the lower passage with no wait or hum: the loophole check for d5 (run arm).
  d5direct: { claps: [], start: 0, gait: 'sneak', waypoints: [[27, 72.5], [27, 41], [101, 41], [101, 46.5], [133.5, 46.5], [133.5, 30], [135, 26]] },
  // Walk to the lower passage's mouth, wait out any early wake, hum deep, then walk the passage.
  d6: { claps: [], start: 0, gait: 'walk', hum: { start: 700, end: 820, pitch: 0 }, waypoints: [[27, 72.5], [27, 54.5, 820], [133.5, 54.5], [133.5, 30], [135, 26]] },
};
