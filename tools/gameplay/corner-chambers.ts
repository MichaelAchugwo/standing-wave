/** Geometry-only chapter authoring controls. Repeated expansions and alternating
 * openings may retain deep sound while rejecting a short clap; measurement must
 * establish that, rather than inferring it from a normalized transfer ratio. */
export function cornerChambers(width: number, height: number, halo: number, gap: number, barriers: boolean, lining = false) {
  const compact = width === 112 && height === 80 && halo === 8;
  if ((!compact && (width !== 224 || height !== 128 || halo !== 16)) || ![8, 12, 16].includes(gap)) throw new Error('Unknown chamber comparison.');
  const materials = new Uint8Array(width * height);
  for (let y: number = halo; y < height - halo; y++) for (let x: number = halo; x < width - halo; x++) {
    if (x === halo || x === width - halo - 1 || y === halo || y === height - halo - 1) materials[y * width + x] = 1;
    else if (x === halo + 1 || x === width - halo - 2 || y === halo + 1 || y === height - halo - 2) materials[y * width + x] = 3;
  }
  const openings = compact ? [[40, 56], [56, 24], [72, 56]] as const : [[80, 88], [112, 40], [144, 88]] as const;
  if (barriers) for (const [x, center] of openings) {
    for (let y = halo + 2; y < height - halo - 2; y++) {
      if (y < center - gap / 2 || y >= center + gap / 2) {
        materials[y * width + x] = 1;
        if (lining) for (const dx of [-2, -1, 1, 2]) materials[y * width + x + dx] = 3;
      }
    }
  }
  return materials;
}
