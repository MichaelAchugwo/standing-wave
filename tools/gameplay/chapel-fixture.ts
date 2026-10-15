import { ACOUSTICS } from '../../src/acoustics/config';
import { parseChapter } from '../../src/game/campaign';

/** Rectangles are inclusive cell bounds [left, top, right, bottom]. */
export type CellRect = readonly [number, number, number, number];
export type PerimeterMaterial = 'stone' | 'moss';

/** Parametric echo-chapel layouts for chapter-five development. The bounds,
 * halo, creature home/seed and southwest start match the measured large-hall
 * draft so that its stone/moss misdirection evidence remains the baseline. */
export interface ChapelPlan {
  readonly name: string;
  /** Solid stone features inside the hall: columns, screens and bars. */
  readonly stone: readonly CellRect[];
  /** Non-walkable absorbent moss banks inside the hall. */
  readonly moss?: readonly CellRect[];
  /** Walkable moss floor (floor id 3): quieter footsteps and a hiding place. */
  readonly mossFloor?: readonly CellRect[];
  readonly spawn: readonly [number, number];
  readonly exit: readonly [number, number];
  readonly checkpoints?: readonly { id: string; position: readonly [number, number] }[];
  readonly carriedStone?: boolean;
  readonly home?: readonly [number, number, number];
}

export const CHAPEL = Object.freeze({ width: 256, height: 224, halo: 32, seed: 51005,
  bounds: Object.freeze({ left: 33, right: 222, top: 33, bottom: 190 }) });

export function chapelContent(plan: ChapelPlan, perimeter: PerimeterMaterial = 'stone', id = `chapter-5-chapel-${plan.name}`) {
  const { width, height, halo, seed, bounds: b } = CHAPEL;
  const materials = new Uint8Array(width * height), walkable = Array<boolean>(width * height).fill(false), floors = Array<number>(width * height).fill(0);
  for (let y = b.top; y <= b.bottom; y++) for (let x = b.left; x <= b.right; x++) {
    const edge = x === b.left || x === b.right || y === b.top || y === b.bottom;
    if (edge) materials[y * width + x] = perimeter === 'stone' ? 1 : 3;
    else walkable[y * width + x] = true;
  }
  const paint = (rects: readonly CellRect[] | undefined, apply: (cell: number) => void) => {
    for (const [left, top, right, bottom] of rects ?? []) {
      if (left <= b.left || top <= b.top || right >= b.right || bottom >= b.bottom || left > right || top > bottom) throw Error(`Chapel feature outside the hall: ${String([left, top, right, bottom])}`);
      for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) apply(y * width + x);
    }
  };
  paint(plan.stone, (cell) => { materials[cell] = 1; walkable[cell] = false; });
  paint(plan.moss, (cell) => { materials[cell] = 3; walkable[cell] = false; });
  paint(plan.mossFloor, (cell) => { if (walkable[cell]) floors[cell] = 3; });
  const [hx, hy, heading] = plan.home ?? [128.5, 96.5, 0];
  const point = ([x, y]: readonly [number, number]) => ({ x, y });
  const content = { level: { version: 1, id, titleKey: 'chapter5Title', chapter: 5,
    map: { width, height, cellSizeMeters: ACOUSTICS.cellSize, materials: [...materials], walkable },
    spawn: point(plan.spawn), exit: point(plan.exit),
    checkpoints: [{ id: 'entry', position: point(plan.spawn) }, ...(plan.checkpoints ?? []).map((c) => ({ id: c.id, position: point(c.position) }))] },
  halo, floors, carriedStone: plan.carriedStone ?? false,
  monster: { home: { x: hx * ACOUSTICS.cellSize, y: hy * ACOUSTICS.cellSize, heading }, seed } };
  parseChapter(content); return content;
}
