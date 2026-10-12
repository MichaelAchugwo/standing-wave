/** Exact disjoint rectangle cover of an already verified coefficient mask.
 * Classification is an execution choice, never a change to the physical map. */
export function coefficientRegions(width: number, height: number, indices: Uint32Array, mask: number) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || indices.length !== width * height) throw new Error('Invalid region dimensions.');
  const groups: [number[][], number[][]] = [[], []];
  let previous = new Map<string, number[]>();
  for (let y = 0; y < height; y++) {
    const current = new Map<string, number[]>();
    for (let x = 0; x < width;) {
      const start = x, air = (indices[y * width + x]! & mask) !== 0 ? 1 : 0;
      while (++x < width && Number((indices[y * width + x]! & mask) !== 0) === air) { /* Maximal row run. */ }
      const key = `${air}:${start}:${x}`, existing = previous.get(key);
      const rectangle = existing ?? [start, y, x, y + 1];
      rectangle[3] = y + 1;
      if (!existing) groups[air]!.push(rectangle);
      current.set(key, rectangle);
    }
    previous = current;
  }
  return { general: new Float32Array(groups[0].flat()), air: new Float32Array(groups[1].flat()) };
}

/** Rectangle endpoints are pixel boundaries; rasterization covers each owned
 * cell center exactly once. Rectangles repeat over every attribution plane. */
export function regionVertex(width: number, height: number) {
  return `#version 300 es
layout(location=0)in vec4 bounds;
void main(){const vec2 corners[6]=vec2[6](vec2(0,0),vec2(1,0),vec2(0,1),vec2(0,1),vec2(1,0),vec2(1,1));
vec2 p=mix(bounds.xy,bounds.zw,corners[gl_VertexID]);gl_Position=vec4(p/vec2(${width}.0,${height}.0)*2.0-1.0,0,1);}`;
}

/** Remove a union of source-dependency boxes without overlapping the output
 * pieces. A two-step air update depends on source additions at radius one. */
export function splitSourceRegions(rectangles: Float32Array, width: number, components: number, cells: readonly number[], radius: number) {
  if (cells.length > 64) return { affected: rectangles.slice(), untouched: new Float32Array() };
  const boxes = cells.flatMap((cell) => Array.from({ length: components }, (_, c) => [c * width + cell % width - radius, Math.floor(cell / width) - radius, c * width + cell % width + radius + 1, Math.floor(cell / width) + radius + 1]));
  const affected: number[] = [], untouched: number[] = [];
  for (let i = 0; i < rectangles.length; i += 4) {
    let pieces = [Array.from(rectangles.subarray(i, i + 4))];
    for (const box of boxes) {
      const remainder: number[][] = [];
      for (const r of pieces) {
        const x0 = Math.max(r[0]!, box[0]!), y0 = Math.max(r[1]!, box[1]!), x1 = Math.min(r[2]!, box[2]!), y1 = Math.min(r[3]!, box[3]!);
        if (x0 >= x1 || y0 >= y1) { remainder.push(r); continue; }
        affected.push(x0, y0, x1, y1);
        if (r[1]! < y0) remainder.push([r[0]!, r[1]!, r[2]!, y0]);
        if (y1 < r[3]!) remainder.push([r[0]!, y1, r[2]!, r[3]!]);
        if (r[0]! < x0) remainder.push([r[0]!, y0, x0, y1]);
        if (x1 < r[2]!) remainder.push([x1, y0, r[2]!, y1]);
      }
      pieces = remainder;
    }
    untouched.push(...pieces.flat());
  }
  return { affected: new Float32Array(affected), untouched: new Float32Array(untouched) };
}
