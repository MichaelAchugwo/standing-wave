import { expect, it } from 'vitest';
import draft from '../../src/content/chapters/chapter-4-draft.json';
import { parseChapter, loadChapter } from '../../src/game/campaign';
import { PLAYER } from '../../src/game/player';
import { MONSTER_BODY } from '../../src/world/encounter';
import { circleFits } from '../../src/world/collision';

it('keeps the draft alcove safe by body clearance while retaining player and monster routes to the exit', () => {
  const c = parseChapter(draft), size = c.map.cellSizeMeters;
  const cell = (p: { x: number; y: number }) => Math.floor(p.y / size) * c.width + Math.floor(p.x / size);
  const reachable = (radius: number, start: number) => {
    const legal = c.map.walkable.map((_, i) => circleFits(c.map, (i % c.width + 0.5) * size, (Math.floor(i / c.width) + 0.5) * size, radius));
    const visited = new Set([start]), queue = [start];
    for (let head = 0; head < queue.length; head++) {
      const at = queue[head]!, x = at % c.width, y = Math.floor(at / c.width);
      const neighbors = [x ? at - 1 : -1, x + 1 < c.width ? at + 1 : -1, y ? at - c.width : -1, y + 1 < c.height ? at + c.width : -1];
      for (const next of neighbors) if (next >= 0 && legal[next] && !visited.has(next)) { visited.add(next); queue.push(next); }
    }
    return visited;
  };
  const player = reachable(PLAYER.radius, cell(c.roomData.spawn));
  const monster = reachable(MONSTER_BODY.radius, cell(c.monster!.home));
  expect(player.has(cell(c.roomData.exit))).toBe(true);
  expect(monster.has(cell(c.roomData.exit))).toBe(true);
  expect(monster.has(cell(c.roomData.spawn))).toBe(false);
  for (const x of [174.5, 177.5, 180.5, 183.5, 186.5]) {
    expect(circleFits(c.map, x * size, 56.5 * size, MONSTER_BODY.radius)).toBe(true);
    for (const y of [56.5 - 0.375 / size, 56.5 + 0.375 / size]) expect(c.materials[Math.floor(y) * c.width + Math.floor(x)]).toBe(0);
  }
  // The failed acoustic candidate must not become playable simply by existing.
  expect(() => loadChapter(4)).toThrow(/not available/);
});
