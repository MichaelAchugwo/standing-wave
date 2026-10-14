/** Frozen P3 geometry, shared with the hearing fixture. */
export const PIPE = Object.freeze({ width: 256, height: 192, halo: 32, spacing: 12, radius: 4.2,
  rows: 8, columns: 10, firstX: 72, firstY: 42 });
export function pipeMaterials() {
  const ids = new Uint8Array(PIPE.width * PIPE.height);
  for (let row = 0; row < PIPE.rows; row++) for (let column = 0; column < PIPE.columns; column++) {
    const cx = PIPE.firstX + row * PIPE.spacing, cy = PIPE.firstY + column * PIPE.spacing;
    for (let y = Math.floor(cy - PIPE.radius); y <= cy + PIPE.radius; y++) for (let x = Math.floor(cx - PIPE.radius); x <= cx + PIPE.radius; x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 <= PIPE.radius ** 2) ids[y * PIPE.width + x] = 1;
    }
  }
  return ids;
}
