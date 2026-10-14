import authored from '../content/bell-room.json';
import { ACOUSTICS } from '../acoustics/config';
import { parseMaterialMap } from '../content/schema';
import { AmbientSources } from '../world/ambient';
import { SoundDoors } from '../world/sound-doors';

export const bellRoomData = authored;
export const bellRoomSensors = (p: { x: number; y: number }) => [
  { x: (p.x - 0.12) / ACOUSTICS.cellSize, y: p.y / ACOUSTICS.cellSize },
  { x: (p.x + 0.12) / ACOUSTICS.cellSize, y: p.y / ACOUSTICS.cellSize },
  authored.rattle,
];

/** A passive metal-filled cavity with a small open neck. The source is always
 * the ordinary player's hum outside it; no signal is generated inside it. */
export function bellRoom() {
  const { width, height, halo, cavity, divider, door } = authored;
  const materials = new Uint8Array(width * height), floors = new Uint8Array(materials.length);
  const walkable = Array.from(materials, (_, i) => i % width >= halo && i % width < width - halo && Math.floor(i / width) >= halo && Math.floor(i / width) < height - halo);
  for (let y = cavity.top; y <= cavity.bottom; y++) for (let x = cavity.left; x <= cavity.right; x++) {
    materials[y * width + x] = x === cavity.left || x === cavity.right || y === cavity.top || y === cavity.bottom ? 1 : 2;
    walkable[y * width + x] = false;
  }
  for (const y of [cavity.mouthY, cavity.mouthY + 1]) materials[y * width + cavity.left] = 2;
  const cells: number[] = [];
  for (let y = halo; y < height - halo; y++) for (let x = divider.left; x <= divider.right; x++) {
    materials[y * width + x] = 1; walkable[y * width + x] = false;
    if (y >= door.top && y <= door.bottom) cells.push(y * width + x);
  }
  const map = parseMaterialMap({ width, height, cellSizeMeters: ACOUSTICS.cellSize, materials: [...materials], walkable });
  const doors = new SoundDoors([{ id: door.id, cells, sensorCell: authored.rattle.y * width + authored.rattle.x,
    thresholdRms: door.thresholdRms, averagingSteps: door.averagingSteps, requiredSteps: door.requiredSteps }], map, halo).snapshot().definitions;
  const ambient = new AmbientSources(authored.worldSources, { width, height, halo, materials });
  return { width, height, halo, materials, floors, map, doors, ambient };
}
