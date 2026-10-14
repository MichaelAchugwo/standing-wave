import authored from '../content/encounter-room.json';
import { listeningRoom } from './listening-room';
import { parseMaterialMap } from '../content/schema';
import { AmbientSources } from '../world/ambient';

/** Physical moss linings, authored as data. Closed, perfectly rigid toy walls
 * retain repeated impulses indefinitely; this room includes passive absorption. */
export function encounterRoom() {
  const room = listeningRoom();
  for (const rectangle of authored.linings) {
    const [x, y, width, height, material] = rectangle as [number, number, number, number, number];
    if (rectangle.length !== 5 || !rectangle.every(Number.isInteger) || x < 0 || y < 0 || width < 1 || height < 1 || x + width > room.width || y + height > room.height || material !== 3) throw new Error('Invalid encounter lining.');
    for (let row = y; row < y + height; row++) for (let column = x; column < x + width; column++) {
      const cell = row * room.width + column;
      if (room.materials[cell] !== 1 && room.materials[cell] !== 6) { room.materials[cell] = material; room.floors[cell] = material; }
    }
  }
  return { ...room, ambient: new AmbientSources(authored.worldSources, room), map: parseMaterialMap({ ...room.map, materials: [...room.materials] }) };
}
