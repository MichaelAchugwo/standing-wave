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
export interface Actors { spawn: Cell; exit: Cell; monster: { home: Cell; heading: number; seed: number } | null; carriedStone: boolean; groundStones?: readonly Cell[] }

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
    ...(actors.groundStones ? { groundStones: actors.groundStones.map((stone) => ({ ...stone })) } : {}),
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

/** 2 · Behind the bars, carved from solid rock. Thickets are walkable moss
 * (absorbing material with a moss floor): sound from a step inside one dies
 * before it reaches open air, so sneaking there goes unheard.
 * - Barred alcove x 9-43, y 9-49 (spawn (30, 36)); two-cell rods with two-cell
 *   air gaps at x 44-45 carry sound but stop both bodies. A thicket fills its
 *   south side (y 40-49) and its 0.78 m way out (x 13-22, y 50-54), which the
 *   creature cannot pass.
 * - The creature's room x 46-65, y 23-52, bare stone so a clap at the bars
 *   rings. It sleeps at (57, 37), leaving the player's centre 0.12 m of room
 *   on a metal grate lane (x 46-51, y 11-54) beside the bars: the SHORT, LOUD
 *   lane from the thicket band up to the exit hall (x 46-59, y 9-20), which
 *   the room enters through its bars-side opening (x 46-57, y 21-22).
 * - The LONG, QUIET lane is a thicket band under everything (y 55-72), an east
 *   corridor (x 70-83) and a top corridor (x 60-83, y 9-20) ending at the exit
 *   hall; stone walls separate it from the room, so the creature is never
 *   within a metre of it unless it walks in after a sound.
 * - A bare niche in the room's east wall (x 66-67, y 29-34) for a stone thrown
 *   through the bars. Exit (56, 15). */
function behindTheBars() {
  const grid = new LayoutGrid(128, 96, 8);
  grid.paint(grid.shell, { material: MATERIAL.stone, floor: FLOOR.plain });
  const open = (area: Rect, floor: number) => grid.paint(area, { material: MATERIAL.air, floor });
  const thicket = (area: Rect) => grid.paint(area, { material: MATERIAL.moss, floor: FLOOR.moss });
  open(rect(9, 9, 43, 49), FLOOR.plain); // barred alcove
  thicket(rect(9, 9, 43, 10)); thicket(rect(9, 9, 10, 49));
  thicket(rect(9, 40, 43, 49)); // moss along the alcove's south side
  thicket(rect(13, 50, 22, 54)); // overgrown 0.78 m way out
  open(rect(46, 23, 65, 52), FLOOR.plain); // the creature's room
  open(rect(46, 9, 59, 20), FLOOR.plain); // exit hall
  open(rect(46, 21, 57, 22), FLOOR.plain); // the room's opening into it, on the bars side
  thicket(rect(46, 9, 59, 10));
  open(rect(46, 11, 51, 54), FLOOR.metal); // grate lane by the bars, down to the band
  thicket(rect(9, 55, 83, 72)); // thicket band
  thicket(rect(70, 9, 83, 72)); // east thicket corridor
  thicket(rect(60, 9, 83, 20)); // top thicket corridor
  open(rect(66, 29, 67, 34), FLOOR.plain); // bare niche in the room's east wall
  // Two-cell rods with two-cell air gaps: sound passes, neither body fits.
  open(rect(44, 9, 45, 49), FLOOR.plain);
  for (let y = 9; y <= 49; y += 4) grid.paint(rect(44, y, 45, Math.min(y + 1, 49)), { material: MATERIAL.stone });
  return chapterContent(2, grid, { spawn: { x: 30, y: 36 }, exit: { x: 56, y: 15 }, carriedStone: true, monster: { home: { x: 57, y: 37 }, heading: Math.PI, seed: 3917 } });
}

/** 3 · Fallen stones: halls carved from solid rock and lined with moss where
 * they meet it.
 * - Starting alcove x 10-59, y 20-62 (moss floor), spawn (55, 55), two loose
 *   stones on its floor at (50, 58) and (46, 52) besides the one carried in.
 * - A diagonal opening (x 60-63, y 33-50) is a throw line into a shallow
 *   moss-floored bay (x 64-80, y 35-48) that opens straight onto the exit
 *   corridor (x 64-117, y 49-62); a short passage (x 60-63, y 51-60, too low
 *   for the creature) leads from the alcove into that corridor.
 * - The creature sleeps across the corridor at (87, 55); the exit is (109, 55).
 * - An iron grate (metal floor) covers the corridor under the bay, x 64-82: a
 *   creature drawn into the bay listens from little more than a metre away,
 *   close enough to hear a step on the grate but not a sneaking one. */
function fallenStones() {
  const grid = new LayoutGrid(128, 96, 8);
  grid.paint(grid.shell, { material: MATERIAL.stone, floor: FLOOR.plain });
  const carve = (area: Rect, floor: number) => grid.paint(area, { material: MATERIAL.air, floor });
  carve(rect(10, 20, 59, 62), FLOOR.moss); // starting alcove
  carve(rect(64, 35, 80, 62), FLOOR.plain); // shallow side bay above the corridor
  carve(rect(64, 49, 117, 62), FLOOR.plain); // exit corridor
  for (let y = 33; y <= 50; y++) {
    const from = Math.max(60, 63 - Math.floor((y - 33) / 2)), to = Math.min(63, 60 + Math.floor((50 - y) / 2));
    if (from <= to) carve(rect(from, y, to, y), FLOOR.moss);
  }
  carve(rect(60, 51, 63, 60), FLOOR.moss); // narrow passage into the corridor
  grid.lineCarvedEdges();
  grid.paint(rect(64, 49, 82, 62), { floor: FLOOR.metal }); // iron grate under the bay
  grid.paint(rect(64, 35, 80, 48), { floor: FLOOR.moss }); // the bay's soft floor
  return chapterContent(3, grid, { spawn: { x: 55, y: 55 }, exit: { x: 109, y: 55 }, carriedStone: true, monster: { home: { x: 87, y: 55 }, heading: Math.PI, seed: 3917 },
    groundStones: [{ x: 50, y: 58 }, { x: 46, y: 52 }] });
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
