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
 * before it reaches open air.
 * - Barred alcove x 9-43, y 9-49 (spawn (30, 36)), thicket on its west and
 *   south sides and in its 0.78 m way out (x 13-22, y 50-54), which the
 *   creature cannot pass. Bars (two-cell rods, two-cell air gaps) only at
 *   x 44-45, y 9-20, opening onto the exit hall: a clap carries in there, and
 *   the bare north wall carries the creature's sounds in the hall back to the
 *   spawn (with moss there they stayed just under what a listener there hears).
 * - Exit hall x 46-59, y 9-20, moss floor, exit (48, 15).
 * - The creature sleeps at (52, 38), facing west, in a bed of thicket
 *   (x 46-58, y 21-43) under the hall: about 1.3 m of moss between its ears and
 *   the hall keeps sneaking steps out of its hearing, even when it lies down
 *   again up to 0.25 m short of its bed. Woken, it walks up into the hall,
 *   which it fills, and searches there.
 * - SHORT LANE: the overgrown passage (x 46-55, y 44-52, foot x 46-51,
 *   y 53-54) up from the band into that bed. Neither it nor the gallery
 *   admits the creature, so it is always in the bed (which its body fills) or
 *   the hall, and the lane never reaches the exit past it.
 * - LONG LANE: the thicket band (y 55-72, quiet) runs east to an echoing end
 *   (x 90-105, moss floor, open air), an echoing east corridor (x 106-118,
 *   y 21-72) and an echoing gallery (x 60-118, y 11-20, too low for the
 *   creature) back west into the hall. Its last 9 m carry a walking step to a
 *   settled, sleeping creature; a sneaking one stays under its hearing. Right
 *   after a clap or after it lies down, or at a run, a player can still get
 *   through without sneaking (docs/CAMPAIGN.md lists every arm). */
function behindTheBars() {
  const grid = new LayoutGrid(128, 96, 8);
  grid.paint(grid.shell, { material: MATERIAL.stone, floor: FLOOR.plain });
  const open = (area: Rect, floor: number) => grid.paint(area, { material: MATERIAL.air, floor });
  const thicket = (area: Rect) => grid.paint(area, { material: MATERIAL.moss, floor: FLOOR.moss });
  open(rect(9, 9, 43, 49), FLOOR.plain); // barred alcove
  thicket(rect(9, 9, 10, 49));
  thicket(rect(9, 40, 43, 49)); // moss along the alcove's south side
  thicket(rect(13, 50, 22, 54)); // overgrown 0.78 m way out
  // Two-cell rods with two-cell air gaps onto the exit hall: sound passes, neither body fits.
  open(rect(44, 9, 45, 20), FLOOR.plain);
  for (let y = 9; y <= 20; y += 4) grid.paint(rect(44, y, 45, y + 1), { material: MATERIAL.stone });
  open(rect(46, 9, 59, 20), FLOOR.moss); // exit hall
  thicket(rect(46, 9, 59, 10));
  thicket(rect(46, 21, 58, 43)); // the creature's bed
  thicket(rect(46, 44, 55, 52)); // short lane: the overgrown passage up into the bed
  thicket(rect(46, 53, 51, 54)); // its narrow foot on the band
  open(rect(60, 11, 118, 20), FLOOR.moss); // echoing gallery, too low for the creature
  // Stone jambs narrow the gallery's mouth to rows 13-18 (0.47 m), so the creature's
  // body cannot bulge into it and leave a strip on the hall's west side wide enough
  // for a player from the short lane (a review found a thrown stone could put it there).
  grid.paint(rect(60, 11, 61, 12), { material: MATERIAL.stone }); grid.paint(rect(60, 19, 61, 20), { material: MATERIAL.stone });
  thicket(rect(9, 55, 89, 72)); // thicket band
  open(rect(90, 55, 105, 72), FLOOR.moss); // the band's echoing east end
  open(rect(106, 21, 118, 72), FLOOR.moss); // echoing east corridor
  return chapterContent(2, grid, { spawn: { x: 30, y: 36 }, exit: { x: 55, y: 11 }, carriedStone: true, monster: { home: { x: 52, y: 38 }, heading: Math.PI, seed: 3917 } });
}

/** 3 · Fallen stones: halls carved from solid rock and lined with moss where
 * they meet it.
 * - Starting alcove x 10-59, y 20-62 (moss floor), spawn (55, 55), two loose
 *   stones on its floor at (50, 58) and (46, 52) besides the one carried in.
 * - A low thicket tunnel (x 60-63, y 51-60, too low for the creature) leads
 *   into the exit corridor (x 64-117, y 50-61), whose first cells (x 64-72)
 *   are thicket too: a sneaking step anywhere from the tunnel mouth to x 68
 *   stays unheard, so it cannot reach the creature just before the stone lands
 *   and set where it thinks the sound came from. The creature sleeps
 *   across the corridor at (84, 55), facing east; the exit is (109, 55).
 * - A wide hall (x 64-102, y 22-49; open interior x 69-97, y 27-49 inside a
 *   five-cell moss lining) opens straight onto the corridor above the bed.
 *   From the tunnel mouth every part of it is within a throw. Because the
 *   creature faces along the corridor, a landing anywhere in the hall reaches
 *   its ears from the side: its belief and every search probe stay in the
 *   hall, so it stays off the corridor for its whole search. */
function fallenStones() {
  const grid = new LayoutGrid(128, 96, 8);
  grid.paint(grid.shell, { material: MATERIAL.stone, floor: FLOOR.plain });
  const carve = (area: Rect, floor: number) => grid.paint(area, { material: MATERIAL.air, floor });
  const moss = (area: Rect) => grid.paint(area, { material: MATERIAL.moss });
  carve(rect(10, 20, 59, 62), FLOOR.moss); // starting alcove
  carve(rect(60, 51, 63, 60), FLOOR.moss); // low tunnel into the corridor
  carve(rect(64, 50, 117, 61), FLOOR.plain); // exit corridor
  carve(rect(64, 22, 102, 49), FLOOR.moss); // the hall above the bed
  grid.lineCarvedEdges();
  moss(rect(64, 22, 102, 26)); moss(rect(64, 22, 68, 49)); moss(rect(98, 22, 102, 49)); // the hall's lining
  // Rock between the hall and the corridor from just east of the bed's centre, lined
  // like every other face: the hall opens onto the corridor only above and west of
  // the bed, so a player in the hall can come down only on the creature's west side.
  // (Variants that moved the bed under rock beside a narrower opening, or turned the
  // creature to face west, closed other routes but let the player's own noise send
  // it searching into the hall; see docs/DECOYS.md.)
  grid.paint(rect(82, 47, 102, 49), { material: MATERIAL.stone });
  grid.lineCarvedEdges();
  moss(rect(64, 59, 117, 61)); moss(rect(103, 50, 117, 52)); moss(rect(115, 50, 117, 61)); // the corridor's
  // East of x 97 the corridor narrows to a 0.47 m passage (rows 52-57) that holds the
  // exit: the player fits, the creature does not. A creature drawn east (a clap it
  // hears in front of it) stops at the narrowing's mouth and still fills the corridor
  // between the player and the exit, instead of walking on past the exit.
  grid.paint(rect(97, 50, 117, 51), { material: MATERIAL.stone });
  grid.paint(rect(97, 58, 117, 61), { material: MATERIAL.stone });
  grid.lineCarvedEdges();
  // The tunnel and the corridor's west end are thicket: steps there die in the moss, so the throw is made unheard.
  grid.paint(rect(60, 51, 72, 60), { material: MATERIAL.moss, floor: FLOOR.moss });
  grid.paint(rect(64, 50, 72, 50), { material: MATERIAL.moss, floor: FLOOR.moss }); // and the corridor's top row there
  return chapterContent(3, grid, { spawn: { x: 55, y: 55 }, exit: { x: 109, y: 55 }, carriedStone: true, monster: { home: { x: 84, y: 55 }, heading: 0, seed: 3917 },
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
