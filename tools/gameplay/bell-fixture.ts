import { ACOUSTICS } from '../../src/acoustics/config';
import { parseMaterialMap } from '../../src/content/schema';
import { listeningRoom } from '../../src/game/listening-room';
import { bellRoom, bellRoomData } from '../../src/game/bell-room';

/** Unshipped physical bell candidate. A narrow neck couples the playable air
 * to a passive cavity; there is no oscillator or source inside the bell. */
export function bellFixture(interior: 'metal' | 'air' | 'empty' = 'metal', environment: 'isolated' | 'room' | 'chamber' = 'isolated') {
  if (environment === 'chamber' && interior === 'metal') {
    const world = bellRoom();
    return { ...world, spawn: bellRoomData.spawn, doorCells: world.doors[0]!.cells,
      sensors: (p: { x: number; y: number }) => [
        { x: (p.x - 0.12) / ACOUSTICS.cellSize, y: p.y / ACOUSTICS.cellSize },
        { x: (p.x + 0.12) / ACOUSTICS.cellSize, y: p.y / ACOUSTICS.cellSize }, { x: 29, y: 30 }, bellRoomData.rattle,
      ] };
  }
  const base = environment === 'room' ? listeningRoom() : undefined;
  const width = base?.width ?? 88, height = 64, halo = 8, materials = base?.materials.slice() ?? new Uint8Array(width * height);
  const walkable = base ? [...base.map.walkable] : Array.from(materials, (_, i) => i % width >= halo && i % width < width - halo && Math.floor(i / width) >= halo && Math.floor(i / width) < height - halo);
  const box = base ? { left: 10, right: 41, top: 36, bottom: 55, mouth: 41, mouthY: 44 } : { left: 40, right: 71, top: 20, bottom: 41, mouth: 40, mouthY: 30 };
  if (interior !== 'empty') for (let y = box.top; y <= box.bottom; y++) for (let x = box.left; x <= box.right; x++) {
    const boundary = x === box.left || x === box.right || y === box.top || y === box.bottom;
    materials[y * width + x] = boundary ? 1 : interior === 'metal' ? 2 : 0;
    walkable[y * width + x] = false;
  }
  if (interior !== 'empty') for (const y of [box.mouthY, box.mouthY + 1]) materials[y * width + box.mouth] = interior === 'metal' ? 2 : 0;
  const doorCells: number[] = [];
  if (environment === 'chamber') for (let y = halo; y < height - halo; y++) for (let x = 24; x <= 26; x++) {
    materials[y * width + x] = 1; walkable[y * width + x] = false;
    if (y >= 25 && y <= 36) doorCells.push(y * width + x);
  }
  const map = parseMaterialMap({ width, height, cellSizeMeters: ACOUSTICS.cellSize, materials: [...materials], walkable });
  const spawn = { x: (base ? 44.5 : 37.5) * ACOUSTICS.cellSize, y: (box.mouthY + 0.5) * ACOUSTICS.cellSize };
  const sensors = (p: { x: number; y: number }) => [
    { x: (p.x - 0.12) / ACOUSTICS.cellSize, y: p.y / ACOUSTICS.cellSize },
    { x: (p.x + 0.12) / ACOUSTICS.cellSize, y: p.y / ACOUSTICS.cellSize },
    { x: base ? 49 : 29, y: box.mouthY }, { x: base ? 12 : 69, y: box.mouthY },
  ];
  return { width, height, halo, materials, map, spawn, sensors, doorCells, floors: base?.floors ?? new Uint8Array(materials.length), ambient: base?.ambient };
}
