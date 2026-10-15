import { ACOUSTICS } from '../../src/acoustics/config';

/** Readable generator for the three opening chapters. It reproduces the
 * committed explicit cell maps in src/content/chapters/chapter-{1,2,3}.json:
 * the JSON stays the runtime source of truth, and tests/unit/opening-layout
 * binds it to this description. Cells are inclusive integer coordinates. */

export const MATERIAL = Object.freeze({ air: 0, stone: 1, metal: 2, moss: 3, curtain: 4, water: 5, glass: 6 });
export const FLOOR = Object.freeze({ plain: 0, stone: 1, metal: 2, moss: 3, curtain: 4, water: 5, glass: 6 });

export interface Rect { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }
export const rect = (x0: number, y0: number, x1: number, y1: number): Rect => {
  if (![x0, y0, x1, y1].every(Number.isInteger) || x1 < x0 || y1 < y0) throw Error(`Invalid layout rectangle ${x0},${y0}-${x1},${y1}.`);
  return { x0, y0, x1, y1 };
};

/** Paint layers in order; later operations replace earlier cells. Walkability
 * is never painted: every non-stone cell inside the stone shell is floor. */
export class LayoutGrid {
  readonly materials: Uint8Array;
  readonly floors: Uint8Array;
  /** The outer stone shell, one cell inside the inaccessible air halo. */
  readonly shell: Rect;
  constructor(readonly width: number, readonly height: number, readonly halo: number) {
    this.materials = new Uint8Array(width * height); this.floors = new Uint8Array(width * height);
    this.shell = rect(halo, halo, width - halo - 1, height - halo - 1);
  }
  private cells(area: Rect, visit: (index: number, x: number, y: number) => void) {
    const { shell } = this;
    if (area.x0 < shell.x0 || area.y0 < shell.y0 || area.x1 > shell.x1 || area.y1 > shell.y1) throw Error('Layout rectangle leaves the stone shell.');
    for (let y = area.y0; y <= area.y1; y++) for (let x = area.x0; x <= area.x1; x++) visit(y * this.width + x, x, y);
  }
  /** Set the material and/or floor of every cell in the rectangle. */
  paint(area: Rect, layer: { material?: number; floor?: number }) {
    this.cells(area, (i) => {
      if (layer.material !== undefined) this.materials[i] = layer.material;
      if (layer.floor !== undefined) this.floors[i] = layer.floor;
    });
    return this;
  }
  /** Stone ring around `area`, then a moss lining `lining` cells thick, then an
   * open floor; the floor id applies to lining and open cells separately. */
  room(area: Rect, lining: number, floors: { lining: number; open: number }) {
    this.paint(area, { material: MATERIAL.stone, floor: FLOOR.plain });
    const inner = rect(area.x0 + 1, area.y0 + 1, area.x1 - 1, area.y1 - 1);
    this.paint(inner, { material: MATERIAL.moss, floor: floors.lining });
    return this.paint(rect(inner.x0 + lining, inner.y0 + lining, inner.x1 - lining, inner.y1 - lining), { material: MATERIAL.air, floor: floors.open });
  }
  /** Moss every non-stone cell sharing an edge with stone (floors unchanged). */
  lineCarvedEdges() {
    const { width, materials } = this, stone = (i: number) => materials[i] === MATERIAL.stone;
    const lined: number[] = [];
    this.cells(this.shell, (i) => { if (!stone(i) && (stone(i - 1) || stone(i + 1) || stone(i - width) || stone(i + width))) lined.push(i); });
    for (const i of lined) materials[i] = MATERIAL.moss;
    return this;
  }
  walkable() {
    const { shell, width } = this;
    return Array.from(this.materials, (material, i) => {
      const x = i % width, y = Math.floor(i / width);
      return material !== MATERIAL.stone && x > shell.x0 && x < shell.x1 && y > shell.y0 && y < shell.y1;
    });
  }
}

export interface Cell { readonly x: number; readonly y: number }
export interface Actors { spawn: Cell; exit: Cell; monster: { home: Cell; heading: number; seed: number } | null; carriedStone: boolean }

/** Exact on-disk key order of the committed chapter files. */
export function chapterContent(chapter: number, grid: LayoutGrid, actors: Actors) {
  const { width, height, halo } = grid, at = (cell: number) => (cell + 0.5) * ACOUSTICS.cellSize;
  return {
    level: {
      version: 1 as const, id: `chapter-${chapter}`, titleKey: `chapter${chapter}Title`, chapter,
      map: { width, height, cellSizeMeters: ACOUSTICS.cellSize, materials: [...grid.materials], walkable: grid.walkable() },
      spawn: { ...actors.spawn }, exit: { ...actors.exit }, checkpoints: [{ id: 'entry', position: { ...actors.spawn } }],
    },
    halo, floors: [...grid.floors], carriedStone: actors.carriedStone,
    monster: actors.monster ? { home: { x: at(actors.monster.home.x), y: at(actors.monster.home.y), heading: actors.monster.heading }, seed: actors.monster.seed } : null,
  };
}
export type OpeningChapter = ReturnType<typeof chapterContent>;

/** 1 · Arrival, carved from solid rock; no creature and no carried stone.
 * - West chamber (x 9-34): loud metal floor, moss on three walls; the west wall
 *   stays bare stone. Spawn (16, 44).
 * - Straight ahead on the spawn row, a dead-end recess (x 35-50, y 40-48) with a
 *   bare back wall at x 51: the first clap shows it closed and echoes off it.
 * - The real doorway is the chamber's top-right corner (y 9-18), into a stone
 *   passage (x 35-51) that opens into the far room.
 * - Far room (x 52-86): moss floor that muffles footsteps, a two-cell moss
 *   lining, and a lined stone partition (core x 67-70, y 9-44) hanging from the
 *   north wall. The exit (81, 13) waits in the far top-right corner, reached
 *   down the left half, under the partition and up the right half. */
function arrival() {
  const grid = new LayoutGrid(96, 64, 8);
  const open = (area: Rect, floor: number) => grid.paint(area, { material: MATERIAL.air, floor });
  const moss = (area: Rect) => grid.paint(area, { material: MATERIAL.moss, floor: FLOOR.moss });
  grid.paint(grid.shell, { material: MATERIAL.stone, floor: FLOOR.plain });
  open(rect(9, 9, 34, 54), FLOOR.metal);
  for (const lining of [rect(9, 9, 34, 10), rect(9, 53, 34, 54), rect(33, 19, 34, 39), rect(33, 49, 34, 54)]) moss(lining);
  open(rect(35, 40, 50, 48), FLOOR.metal);
  for (const lining of [rect(35, 40, 50, 40), rect(35, 48, 50, 48)]) moss(lining);
  open(rect(35, 9, 51, 18), FLOOR.stone);
  moss(rect(35, 9, 51, 10));
  grid.paint(rect(52, 9, 86, 54), { material: MATERIAL.moss, floor: FLOOR.moss });
  grid.paint(rect(54, 11, 84, 52), { material: MATERIAL.air });
  grid.paint(rect(52, 11, 53, 18), { material: MATERIAL.air }); // the passage mouth
  moss(rect(65, 9, 72, 46));
  grid.paint(rect(67, 9, 70, 44), { material: MATERIAL.stone });
  return chapterContent(1, grid, { spawn: { x: 16, y: 44 }, exit: { x: 81, y: 13 }, monster: null, carriedStone: false });
}

/** 2 · Behind the bars: the barred western alcove, its ten-cell passage south,
 * the creature's hall beyond the bars, a broad moss band, a stone mass and the
 * upper exit hall reached along the bottom and up the right-hand side. */
function behindTheBars() {
  const grid = new LayoutGrid(128, 96, 8);
  grid.room(grid.shell, 2, { lining: FLOOR.moss, open: FLOOR.plain });
  grid.paint(rect(9, 58, 118, 69), { material: MATERIAL.moss, floor: FLOOR.moss });
  grid.paint(rect(64, 11, 66, 77), { material: MATERIAL.moss });
  grid.paint(rect(67, 9, 95, 77), { material: MATERIAL.stone });
  // Two-cell rods with two-cell air gaps: sound passes, neither body fits.
  for (let y = 9; y <= 57; y += 4) grid.paint(rect(44, y, 45, Math.min(y + 1, 57)), { material: MATERIAL.stone });
  for (const wall of [rect(9, 50, 24, 52), rect(35, 50, 43, 52)]) grid.paint(wall, { material: MATERIAL.stone });
  return chapterContent(2, grid, { spawn: { x: 28, y: 32 }, exit: { x: 56, y: 16 }, carriedStone: true, monster: { home: { x: 56, y: 32 }, heading: Math.PI, seed: 3917 } });
}

/** 3 · Fallen stones: halls carved from solid rock and lined with moss where
 * they meet it. The alcove reaches the side hall through a diagonal opening
 * (a direct throw line) and the corridor through a short straight passage. */
function fallenStones() {
  const grid = new LayoutGrid(128, 96, 8);
  grid.paint(grid.shell, { material: MATERIAL.stone, floor: FLOOR.plain });
  const carve = (area: Rect, floor: number) => grid.paint(area, { material: MATERIAL.air, floor });
  carve(rect(10, 20, 59, 62), FLOOR.moss); // starting alcove
  carve(rect(64, 15, 78, 62), FLOOR.plain); // side hall
  carve(rect(64, 49, 117, 62), FLOOR.plain); // exit corridor
  for (let y = 33; y <= 50; y++) {
    const from = Math.max(60, 63 - Math.floor((y - 33) / 2)), to = Math.min(63, 60 + Math.floor((50 - y) / 2));
    if (from <= to) carve(rect(from, y, to, y), FLOOR.moss);
  }
  carve(rect(60, 51, 63, 60), FLOOR.moss); // narrow passage into the corridor
  grid.lineCarvedEdges();
  return chapterContent(3, grid, { spawn: { x: 55, y: 55 }, exit: { x: 109, y: 55 }, carriedStone: true, monster: { home: { x: 87, y: 55 }, heading: Math.PI, seed: 3917 } });
}

export function openingChapter(chapter: 1 | 2 | 3): OpeningChapter {
  return chapter === 1 ? arrival() : chapter === 2 ? behindTheBars() : fallenStones();
}

/** The committed text layout: compact JSON with each cell array split into one
 * line per map row, so diffs of authored maps stay readable. */
export function formatChapterJson(content: OpeningChapter) {
  const { width } = content.level.map, rows = (cells: readonly (number | boolean)[]) => {
    const lines: string[] = [];
    for (let i = 0; i < cells.length; i += width) lines.push(cells.slice(i, i + width).join(','));
    return `[\n${lines.join(',\n')}\n]`;
  };
  const marker = (name: string) => `"@@${name}@@"`;
  const text = JSON.stringify({ ...content, level: { ...content.level, map: { ...content.level.map, materials: '@@materials@@', walkable: '@@walkable@@' } }, floors: '@@floors@@' });
  return text.replace(marker('materials'), rows(content.level.map.materials)).replace(marker('walkable'), rows(content.level.map.walkable)).replace(marker('floors'), rows(content.floors)) + '\n';
}
