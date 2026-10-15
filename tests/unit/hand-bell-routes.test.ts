import { expect, it } from 'vitest';
import { freshHandBell, prepareHandBellCommands, bellKeepsRoutes, handBellCells } from '../../src/game/hand-bell';
import { ACOUSTICS } from '../../src/acoustics/config';
import { PLAYER } from '../../src/game/player';

const cs = ACOUSTICS.cellSize, width = 64, height = 64, config = { width, height, components: 3 as const, halo: 4 };
/** Open rooms above and below a vertical corridor x 28..(28+w-1), y 22-41. */
function map(corridor: number) {
  const materials = Array<number>(width * height).fill(1), walkable = Array<boolean>(width * height).fill(false);
  const open = (x0: number, y0: number, x1: number, y1: number) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { materials[y * width + x] = 0; walkable[y * width + x] = true; } };
  open(8, 8, 55, 21); open(28, 22, 28 + corridor - 1, 41); open(8, 42, 55, 55);
  return { width, height, cellSizeMeters: cs, materials, walkable };
}
const at = (x: number, y: number) => ({ x: (x + 0.5) * cs, y: (y + 0.5) * cs });
const hold = { kind: 'throw' as const, phase: 'hold' as const }, release = { kind: 'throw' as const, phase: 'release' as const };

it('refuses a bell placement that would seal the corridor between the player and the exit', () => {
  // A 7-cell (0.55 m) corridor: the 7-cell bell at anchor x 33 fills it exactly.
  const m = map(7), player = { ...at(31, 18), step: 0 }, aim = at(33, 25), bodies = [{ ...player, radius: PLAYER.radius }];
  const routes = { openMap: m, exit: at(31, 50), player: PLAYER.radius };
  const unguarded = prepareHandBellCommands(freshHandBell(), [{ ...hold, aim }, { ...release, aim }], player, m, config, bodies, []);
  expect(unguarded.state.placed).toEqual({ x: 33, y: 25, step: 0 });
  const guarded = prepareHandBellCommands(freshHandBell(), [{ ...hold, aim }, { ...release, aim }], player, m, config, bodies, [], routes);
  expect(guarded.state.placed).toBeNull(); expect(guarded.placement).toBeUndefined(); expect(guarded.state.held).toBe(false);
  // The same bell placed in the open room keeps the route and is accepted.
  const roomAim = at(20, 14), open = prepareHandBellCommands(freshHandBell(), [{ ...hold, aim: roomAim }, { ...release, aim: roomAim }], { ...at(20, 18), step: 0 }, m, config, [], [], routes);
  expect(open.state.placed).not.toBeNull();
});

it('allows narrowing a route that only the creature could use, and routes that were already closed', () => {
  // A 13-cell (1.02 m) corridor: the bell leaves 0.47 m, enough for the player but not the 0.84 m creature.
  const wide = map(13), cells = handBellCells(width, { x: 33, y: 25 }).map((c) => c.cell);
  expect(bellKeepsRoutes({ openMap: wide, exit: at(31, 50), player: PLAYER.radius }, at(31, 18), cells)).toBe(true);
  // A start that never had a route to the exit cannot be soft-locked by the bell.
  const sealed = map(7); for (let x = 28; x <= 34; x++) { sealed.materials[30 * width + x] = 1; sealed.walkable[30 * width + x] = false; }
  expect(bellKeepsRoutes({ openMap: sealed, exit: at(31, 50), player: PLAYER.radius }, at(31, 18), handBellCells(width, { x: 33, y: 25 }).map((c) => c.cell))).toBe(true);
});

it('judges real draft-seven placements by the body, not by cell centres', async () => {
  const { loadChapterDraft } = await import('../../src/game/chapter-drafts');
  const c = loadChapterDraft(7), cells = [...c.glass, ...c.doors].flatMap((d) => d.cells), open = new Set(cells);
  const openMap = { ...c.map, materials: c.map.materials.map((id, cell) => open.has(cell) ? 0 : id), walkable: c.map.walkable.map((w, cell) => w || open.has(cell)) };
  const routes = { openMap, exit: c.roomData.exit, player: PLAYER.radius };
  // Reviewer case: standing against the corridor step, a bell behind the player would wall it in.
  const trapped = { x: 21.4 * cs, y: 53.1 * cs };
  expect(bellKeepsRoutes(routes, trapped, handBellCells(c.width, { x: 17, y: 51 }).map((x) => x.cell))).toBe(false);
  // Reviewer case: beside the open bell door a bell leaves a 0.39 m diagonal gap the 0.36 m body passes.
  expect(bellKeepsRoutes(routes, at(37, 30), handBellCells(c.width, { x: 32, y: 31 }).map((x) => x.cell))).toBe(true);
}, 60000);
