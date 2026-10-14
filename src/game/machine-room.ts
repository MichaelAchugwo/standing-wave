import authored from '../content/machine-room.json';
import { ACOUSTICS } from '../acoustics/config';
import { parseMaterialMap } from '../content/schema';
import { AmbientSources } from '../world/ambient';

export const machineRoomData = authored;
export const machineRoomSensors = (p: { x: number; y: number }) => [
  { x: (p.x - 0.12) / ACOUSTICS.cellSize, y: p.y / ACOUSTICS.cellSize },
  { x: (p.x + 0.12) / ACOUSTICS.cellSize, y: p.y / ACOUSTICS.cellSize }, authored.rattle,
];
export function machineRoom() {
  const { width, height, halo, alcove, pump, liningThickness } = authored, materials = new Uint8Array(width * height), floors = new Uint8Array(materials.length);
  const walkable = Array<boolean>(materials.length).fill(false);
  for (let y = halo; y < height - halo; y++) for (let x = halo; x < width - halo; x++) {
    const cell = y * width + x, wall = x === halo || x === width - halo - 1 || y === halo || y === height - halo - 1;
    materials[cell] = wall ? 1 : x < halo + 1 + liningThickness || x >= width - halo - 1 - liningThickness || y < halo + 1 + liningThickness || y >= height - halo - 1 - liningThickness ? 3 : 0;
    floors[cell] = materials[cell] === 3 ? 3 : 0; walkable[cell] = !wall;
  }
  // Eight-cell entrance: the player fits, the larger creature does not.
  for (let y = alcove.top; y < height - halo; y++) for (let x = halo; x <= alcove.right; x++) {
    if (y >= alcove.top + alcove.thickness && x <= alcove.right - alcove.thickness) continue;
    if (y >= alcove.doorTop && y <= alcove.doorBottom && x > alcove.right - alcove.thickness) continue;
    materials[y * width + x] = 1; walkable[y * width + x] = false;
  }
  // The pump occupies physical metal cells; its sound enters world component 2.
  for (let y = pump.top; y <= pump.bottom; y++) for (let x = pump.left; x <= pump.right; x++) {
    materials[y * width + x] = 2; floors[y * width + x] = 2; walkable[y * width + x] = false;
  }
  const map = parseMaterialMap({ width, height, cellSizeMeters: ACOUSTICS.cellSize, materials: [...materials], walkable });
  return { width, height, halo, materials, floors, map, glass: [] as const, doors: [] as const,
    ambient: new AmbientSources(authored.worldSources, { width, height, halo, materials }) };
}
