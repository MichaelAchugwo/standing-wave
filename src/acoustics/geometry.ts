/** Opening a barrier changes coefficients without resetting any pressure or
 * velocity history. Closing barriers needs a separate state projection and is
 * deliberately not represented by this operation. Validate before mutation. */
export function openedMaterials(materials: Uint8Array, cells: readonly number[]): Uint8Array {
  if (!Array.isArray(cells) || cells.length > materials.length) throw new Error('Invalid barrier cells.');
  const unique = new Set<number>();
  for (const cell of cells) {
    if (!Number.isInteger(cell) || cell < 0 || cell >= materials.length || unique.has(cell)
      || (materials[cell] !== 1 && materials[cell] !== 6)) throw new Error('Only distinct stone or glass cells can be opened.');
    unique.add(cell);
  }
  const result = materials.slice();
  for (const cell of cells) result[cell] = 0;
  return result;
}
