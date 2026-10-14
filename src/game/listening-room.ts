import authored from '../content/listening-room.json';
import { ACOUSTICS } from '../acoustics/config';
import { parseMaterialMap } from '../content/schema';
import { AmbientSources } from '../world/ambient';
import { GlassMechanisms } from '../world/glass';

export const roomData = authored;
export const roomSensors = (p: { x: number; y: number }) => [
  { x: (p.x - 0.12) / ACOUSTICS.cellSize, y: p.y / ACOUSTICS.cellSize },
  { x: (p.x + 0.12) / ACOUSTICS.cellSize, y: p.y / ACOUSTICS.cellSize }, authored.rattle,
];
export function listeningRoom() {
  const { width, height, halo } = authored, cells = width * height;
  const materials = new Uint8Array(cells), floors = new Uint8Array(cells), walkable = Array<boolean>(cells).fill(false);
  for (let y = halo; y < height - halo; y++) for (let x = halo; x < width - halo; x++) {
    const wall = x === halo || x === width - halo - 1 || y === halo || y === height - halo - 1;
    materials[y * width + x] = wall ? 1 : 0; walkable[y * width + x] = !wall;
  }
  for (const [x, y, w, h] of authored.walls) for (let j = y!; j < y! + h!; j++) for (let i = x!; i < x! + w!; i++) { materials[j * width + i] = 1; walkable[j * width + i] = false; }
  for (const [x, y, w, h, id] of authored.floors) for (let j = y!; j < y! + h!; j++) for (let i = x!; i < x! + w!; i++) floors[j * width + i] = id!;
  for (const pane of authored.glass) for (const cell of pane.cells) {
    if (materials[cell] !== 1) throw new Error('Authored glass must replace a blocked wall cell.');
    materials[cell] = 6;
  }
  const map = parseMaterialMap({ width, height, cellSizeMeters: ACOUSTICS.cellSize, materials: Array.from(materials), walkable });
  const glass = new GlassMechanisms(authored.glass, map, halo).snapshot().definitions;
  const ambient = new AmbientSources(authored.worldSources, { width, height, halo, materials });
  return { width, height, halo, materials, floors, ambient, map, glass };
}
