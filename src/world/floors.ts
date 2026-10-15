/** Surface source gains shared by both actors. IDs follow the material catalog:
 * air/neutral, stone, metal, moss, curtain, water, glass. These are source
 * amplitudes; propagation still uses the independently authored wall map. */
export const FLOOR_GAIN = Object.freeze([1, 1, 2, 0.5, 0.65, 1.7, 1.2]);

export function copyFloors(floors: Uint8Array, cells: number): Uint8Array {
  if (!(floors instanceof Uint8Array) || floors.length !== cells || floors.some((id) => id >= FLOOR_GAIN.length)) throw new Error('Invalid actor floor configuration.');
  return floors.slice();
}
