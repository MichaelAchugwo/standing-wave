import type { MaterialMap } from '../content/schema';
import { parseMaterialMap } from '../content/schema';
import { dataObject, type RouteReply, type RouteRequest } from '../monster/contracts';
import { integerAt, numberAt } from '../core/validation';
import { circleFits } from '../world/collision';

/** Static geometry only. There is no entity list, player callback or target
 * identifier; destinations originate in the monster's acoustic belief. */
export class GridRoutes {
  private readonly map: MaterialMap;
  constructor(map: MaterialMap, radius = 0) {
    numberAt(radius, 'route.radius', 0);
    const source = parseMaterialMap(map);
    this.map = { ...source, walkable: source.walkable.map((open, i) => open && circleFits(source, (i % source.width + 0.5) * source.cellSizeMeters, (Math.floor(i / source.width) + 0.5) * source.cellSizeMeters, radius)) };
  }
  /** Whether a route may begin at this point: its cell is open for the body. */
  routable(point: { x: number; y: number }) {
    const { width, height, cellSizeMeters: size, materials, walkable } = this.map, x = Math.floor(point.x / size), y = Math.floor(point.y / size);
    return x >= 0 && y >= 0 && x < width && y < height && walkable[y * width + x]! && materials[y * width + x] !== 1;
  }
  next(value: RouteRequest): RouteReply {
    const request = dataObject(value, 'routeRequest', ['id', 'from', 'to']);
    const point = (value: unknown) => { const p = dataObject(value, 'point', ['x', 'y']); return { x: numberAt(p.x, 'x'), y: numberAt(p.y, 'y') }; };
    const id = integerAt(request.id, 'routeRequest.id', 1), from = point(request.from), to = point(request.to);
    const { width, height, cellSizeMeters: size, materials, walkable } = this.map;
    const open = (cell: number) => cell >= 0 && cell < width * height && walkable[cell] && materials[cell] !== 1;
    const sx = Math.floor(from.x / size), sy = Math.floor(from.y / size), start = sy * width + sx;
    if (sx < 0 || sy < 0 || sx >= width || sy >= height || !open(start)) throw new Error('Route begins outside walkable geometry.');
    // An uncertain acoustic estimate may lie in a wall/outside the map. Search
    // reachable cells and choose the nearest one, with a stable tie order.
    const parent = new Int32Array(width * height).fill(-1), queue = new Int32Array(width * height);
    let head = 0, tail = 1, best = start, distance = Infinity; queue[0] = start; parent[start] = start;
    while (head < tail) {
      const cell = queue[head++]!, x = cell % width, y = Math.floor(cell / width);
      const d = ((x + 0.5) * size - to.x) ** 2 + ((y + 0.5) * size - to.y) ** 2;
      if (d < distance) { distance = d; best = cell; }
      for (const next of [x > 0 ? cell - 1 : -1, x + 1 < width ? cell + 1 : -1, y > 0 ? cell - width : -1, y + 1 < height ? cell + width : -1]) {
        if (open(next) && parent[next] === -1) { parent[next] = cell; queue[tail++] = next; }
      }
    }
    if (best === start) return { id, next: null, reached: true };
    const path = [best]; while (parent[path[path.length - 1]!] !== start) path.push(parent[path[path.length - 1]!]!);
    path.reverse(); let next = path[0]!;
    // Return the end of a straight corridor; one-cell replies would force a
    // stop at every cell while waiting for the next acoustic tick's reply.
    const direction = next - start;
    for (let i = 1; i < path.length && path[i]! - path[i - 1]! === direction; i++) next = path[i]!;
    return { id, next: { x: (next % width + 0.5) * size, y: (Math.floor(next / width) + 0.5) * size }, reached: false };
  }
}
