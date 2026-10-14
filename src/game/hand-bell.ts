import { ACOUSTICS, validateConfig, type AcousticConfig } from '../acoustics/config';
import { insertAcousticMaterials } from '../acoustics/insertion';
import type { AcousticSnapshot } from '../acoustics/cpu/solver';
import { parseMaterialMap, type MaterialMap } from '../content/schema';
import { circleFits, type CircleBody } from '../world/collision';

export const HAND_BELL = Object.freeze({ reach: 0.9, width: 7, height: 4 });
export interface BellAnchor { x: number; y: number }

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
