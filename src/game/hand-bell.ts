import { ACOUSTICS, validateConfig, type AcousticConfig } from '../acoustics/config';
import { insertAcousticMaterials } from '../acoustics/insertion';
import type { AcousticSnapshot } from '../acoustics/cpu/solver';
import { parseMaterialMap, type MaterialMap } from '../content/schema';
import { circleFits, type CircleBody } from '../world/collision';
import { booleanAt, integerAt, literalAt, objectAt } from '../core/validation';
import { parseCommand, type GameCommand } from '../core/commands';

export const HAND_BELL = Object.freeze({ reach: 0.9, width: 7, height: 4 });
export interface BellAnchor { x: number; y: number }
export interface HandBellState { version: 1; held: boolean; placed: (BellAnchor & { step: number }) | null }
export const freshHandBell = (): HandBellState => ({ version: 1, held: false, placed: null });

/** Reject every blocked cell rectangle touched by the reach segment, including
 * corner contacts. Endpoint-only checks would permit placement through walls. */
export function clearBellReach(map: MaterialMap, from: { x: number; y: number }, anchor: BellAnchor) {
  const size = map.cellSizeMeters, to = { x: (anchor.x + 0.5) * size, y: (anchor.y + 0.5) * size };
  for (let y = Math.floor(Math.min(from.y, to.y) / size); y <= Math.floor(Math.max(from.y, to.y) / size); y++) for (let x = Math.floor(Math.min(from.x, to.x) / size); x <= Math.floor(Math.max(from.x, to.x) / size); x++) {
    if (x < 0 || y < 0 || x >= map.width || y >= map.height) return false;
    if (map.walkable[y * map.width + x] && map.materials[y * map.width + x] !== 1) continue;
    let low = 0, high = 1;
    for (const [start, end, minimum] of [[from.x, to.x, x * size], [from.y, to.y, y * size]]) {
      const delta = end! - start!;
      if (delta === 0) { if (start! < minimum! || start! > minimum! + size) high = -1; }
      else { const a = (minimum! - start!) / delta, b = (minimum! + size - start!) / delta; low = Math.max(low, Math.min(a, b)); high = Math.min(high, Math.max(a, b)); }
    }
    if (low <= high) return false;
  }
  return true;
}

export function restoreHandBell(value: unknown, map: MaterialMap, config: AcousticConfig, step: number) {
  const input = objectAt(value, 'handBell', ['version', 'held', 'placed']);
  const state: HandBellState = { version: literalAt(input.version, 'handBell.version', 1), held: booleanAt(input.held, 'handBell.held'), placed: null };
  if (input.placed !== null) {
    const p = objectAt(input.placed, 'handBell.placed', ['x', 'y', 'step']);
    const placed = { x: integerAt(p.x, 'handBell.x'), y: integerAt(p.y, 'handBell.y'), step: integerAt(p.step, 'handBell.step', 0, step - 1) };
    if (state.held || placed.step % ACOUSTICS.substeps || !planHandBellPlacement(map, config, placed, [])) throw Error('Invalid placed hand bell.');
    state.placed = placed;
  }
  return state;
}

export function handBellMap(map: MaterialMap, config: AcousticConfig, state?: HandBellState) {
  if (!state?.placed) return map;
  const plan = planHandBellPlacement(map, config, state.placed, []);
  if (!plan) throw Error('Placed bell disagrees with base geometry.');
  return plan.map;
}

/** Static reachability for a body of the given radius on a lattice of
 * half-cell multiples. Walls are whole cells, so the lattice holds the centre
 * line of every straight gap (cell centres for odd widths, cell edges for even)
 * and the midpoint between any two wall corners. Every step's midpoint must fit
 * too, so diagonal gaps a real body can pass are found without cutting corners
 * it cannot. The search starts from lattice points near the body's actual
 * position, not from its cell centre, which may not fit beside a corner. */
export function reachableArea(map: MaterialMap, from: { x: number; y: number }, radius: number) {
  const step = map.cellSizeMeters / 2, nx = map.width * 2 + 1, ny = map.height * 2 + 1, seen = new Uint8Array(nx * ny);
  const at = (i: number, j: number) => ({ x: i * step, y: j * step }), fits = (x: number, y: number) => circleFits(map, x, y, radius);
  const queue = new Int32Array(nx * ny); let head = 0, tail = 0;
  const ci = Math.round(from.x / step), cj = Math.round(from.y / step);
  for (let j = cj - 2; j <= cj + 2; j++) for (let i = ci - 2; i <= ci + 2; i++) {
    if (i < 0 || j < 0 || i >= nx || j >= ny) continue;
    const p = at(i, j);
    if (Math.hypot(p.x - from.x, p.y - from.y) <= 2 * step && fits(p.x, p.y) && fits((p.x + from.x) / 2, (p.y + from.y) / 2)) { seen[j * nx + i] = 1; queue[tail++] = j * nx + i; }
  }
  while (head < tail) {
    const node = queue[head++]!, i = node % nx, j = Math.floor(node / nx), p = at(i, j);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const ni = i + di, nj = j + dj, next = nj * nx + ni;
      if ((!di && !dj) || ni < 0 || nj < 0 || ni >= nx || nj >= ny || seen[next]) continue;
      const q = at(ni, nj);
      if (!fits(q.x, q.y) || !fits((p.x + q.x) / 2, (p.y + q.y) / 2)) continue;
      seen[next] = 1; queue[tail++] = next;
    }
  }
  /** Whether any reached lattice point lies within `within` metres of `point`. */
  return (point: { x: number; y: number }, within: number) => {
    for (let j = Math.max(0, Math.ceil((point.y - within) / step)); j <= Math.min(ny - 1, Math.floor((point.y + within) / step)); j++)
      for (let i = Math.max(0, Math.ceil((point.x - within) / step)); i <= Math.min(nx - 1, Math.floor((point.x + within) / step)); i++) {
        const p = at(i, j); if (seen[j * nx + i] && Math.hypot(p.x - point.x, p.y - point.y) <= within) return true;
      }
    return false;
  };
}
/** Placement policy: a bell may not newly cut the player's route to the exit
 * (a soft lock). Doors and glass count as open, since they may open later.
 * Narrowing the creature's routes stays allowed: chapter-seven drafts use it.
 * The exit counts as reached anywhere inside its interaction zone. */
export interface BellRoutes { openMap: MaterialMap; exit: { x: number; y: number; radius?: number }; player: number }
export function bellKeepsRoutes(routes: BellRoutes, from: { x: number; y: number }, cells: readonly number[]) {
  const materials = [...routes.openMap.materials], walkable = [...routes.openMap.walkable];
  for (const cell of cells) { materials[cell] = 1; walkable[cell] = false; }
  const placed = { ...routes.openMap, materials, walkable }, zone = Math.max(0.05, (routes.exit.radius ?? 0.45) - 0.05);
  return !reachableArea(routes.openMap, from, routes.player)(routes.exit, zone) || reachableArea(placed, from, routes.player)(routes.exit, zone);
}

export function prepareHandBellCommands(state: HandBellState, commands: readonly GameCommand[], player: { x: number; y: number; step: number }, map: MaterialMap, config: AcousticConfig, bodies: readonly CircleBody[], sourceCells: readonly number[], routes?: BellRoutes) {
  const next: HandBellState = { ...state, placed: state.placed ? { ...state.placed } : null }, forwarded: GameCommand[] = [];
  let placement: ReturnType<typeof planHandBellPlacement>;
  for (const input of commands) {
    const command = parseCommand(input);
    if (command.kind !== 'throw' || state.placed) { forwarded.push(command); continue; }
    if (command.phase === 'hold') next.held = !next.placed;
    else if (command.phase === 'cancel') next.held = false;
    else {
      const anchor = next.held && !next.placed ? handBellAim(player, command.aim) : undefined;
      next.held = false;
      if (!anchor || !clearBellReach(map, player, anchor)) continue;
      placement = planHandBellPlacement(map, config, anchor, bodies, sourceCells);
      if (placement && routes && !bellKeepsRoutes(routes, player, placement.cells)) placement = undefined;
      if (placement) next.placed = { ...anchor, step: player.step };
    }
  }
  return { state: next, commands: forwarded, placement };
}

/** Qualified 2x2 cavity/four-cell neck. Anchor is the strike cell, not a
 * geometric centre. All cells belong to one carried object, including metal. */
export function handBellCells(width: number, anchor: BellAnchor) {
  if (!Number.isSafeInteger(width) || width < HAND_BELL.width || !Number.isSafeInteger(anchor.x) || !Number.isSafeInteger(anchor.y)) throw Error('Invalid hand-bell anchor.');
  const cells: { cell: number; material: 1 | 2 }[] = [];
  for (let dy = -2; dy <= 1; dy++) for (let dx = -2; dx <= 1; dx++) {
    const rigid = dx === -2 || dx === 1 || dy === -2 || dy === 1;
    cells.push({ cell: (anchor.y + dy) * width + anchor.x + dx, material: dx === -2 && dy === 0 ? 2 : rigid ? 1 : 2 });
  }
  for (let dx = -5; dx < -2; dx++) for (let dy = -1; dy <= 1; dy++) cells.push({ cell: (anchor.y + dy) * width + anchor.x + dx, material: dy === 0 ? 2 : 1 });
  return cells;
}

/** Plan first, commit field and actors only after every validation succeeds.
 * Source cells include still-active pulses and fixed world emitters; an object
 * may not cover one even when its next sample happens to be zero. */
export function planHandBellPlacement(mapValue: MaterialMap, config: AcousticConfig, anchor: BellAnchor, bodies: readonly CircleBody[], sourceCells: readonly number[] = []) {
  validateConfig(config);
  const map = parseMaterialMap(mapValue), { width, height, halo = 0 } = config;
  if (map.width !== width || map.height !== height || map.cellSizeMeters !== ACOUSTICS.cellSize) throw Error('Bell map and field disagree.');
  if (!Number.isSafeInteger(anchor.x) || !Number.isSafeInteger(anchor.y)) throw Error('Invalid hand-bell anchor.');
  if (anchor.x - 5 < halo || anchor.x + 1 >= width - halo || anchor.y - 2 < halo || anchor.y + 1 >= height - halo) return undefined;
  for (const body of bodies) if (![body.x, body.y, body.radius].every(Number.isFinite) || body.radius < 0) throw Error('Invalid placement body.');
  for (const cell of sourceCells) if (!Number.isSafeInteger(cell) || cell < 0 || cell >= width * height) throw Error('Invalid reserved source cell.');
  const cells = handBellCells(width, anchor), reserved = new Set(sourceCells);
  if (cells.some(({ cell }) => map.materials[cell] !== 0 || !map.walkable[cell] || reserved.has(cell))) return undefined;
  const materials = [...map.materials], walkable = [...map.walkable];
  for (const { cell, material } of cells) { materials[cell] = material; walkable[cell] = false; }
  const placedMap = parseMaterialMap({ ...map, materials, walkable });
  if (bodies.some((body) => !circleFits(placedMap, body.x, body.y, body.radius))) return undefined;
  return { map: placedMap, anchor: { ...anchor }, sourceCell: anchor.y * width + anchor.x, cells: cells.map(({ cell }) => cell) };
}

/** Normalize PC/touch aim to the same reachable grid location. */
export function handBellAim(player: { x: number; y: number }, aim: { x: number; y: number }): BellAnchor | undefined {
  if (![player.x, player.y, aim.x, aim.y].every(Number.isFinite)) throw Error('Invalid bell aim.');
  const dx = aim.x - player.x, dy = aim.y - player.y, distance = Math.hypot(dx, dy);
  if (!Number.isFinite(distance)) throw Error('Invalid bell aim distance.');
  if (distance < 0.05) return undefined;
  const reach = Math.min(distance, HAND_BELL.reach);
  return { x: Math.floor((player.x + dx / distance * reach) / ACOUSTICS.cellSize), y: Math.floor((player.y + dy / distance * reach) / ACOUSTICS.cellSize) };
}

/** Own a coherent candidate snapshot without mutating retained state. The caller
 * must install it successfully before consuming the carried item. */
export function prepareHandBellInsertion(snapshot: AcousticSnapshot, map: MaterialMap, anchor: BellAnchor, bodies: readonly CircleBody[], sourceCells: readonly number[] = []) {
  if (snapshot.materials.length !== map.materials.length || snapshot.materials.some((id, cell) => id !== map.materials[cell])) throw Error('Bell collision and acoustic geometry disagree.');
  const plan = planHandBellPlacement(map, snapshot.config, anchor, bodies, sourceCells);
  if (!plan) return undefined;
  return { ...plan, acoustic: insertAcousticMaterials(snapshot, Uint8Array.from(plan.map.materials)) };
}
