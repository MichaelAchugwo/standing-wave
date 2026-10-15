import { expect, it } from 'vitest';
import data from '../../src/content/chapters/chapter-5-echo-draft.json';
import solution from '../../src/content/chapters/chapter-5-echo-draft-solution.json';
import { loadChapterDraft } from '../../src/game/chapter-drafts';
import { loadChapter } from '../../src/game/campaign';
import { parseReplay, assertReplayMatchesLevel } from '../../src/core/replay';
import { hashJson } from '../../src/core/hash';
import { circleFits } from '../../src/world/collision';
import { PLAYER } from '../../src/game/player';
import { MONSTER_BODY } from '../../src/world/encounter';
import type { MaterialMap } from '../../src/content/schema';
import { chapelContent } from '../../tools/gameplay/chapel-fixture';
import { CHAPEL_PLANS, CHAPEL_ROUTES } from '../../tools/gameplay/chapel-plans';

/** Cells whose centre a body of this radius can reach from start, optionally
 * treating a parked creature as a solid circle. Static geometry only. */
function reachable(map: MaterialMap, start: { x: number; y: number }, radius: number, blocker?: { x: number; y: number; radius: number }) {
  const { width, height, cellSizeMeters: size } = map, seen = new Uint8Array(width * height);
  const open = (cell: number) => {
    const x = (cell % width + 0.5) * size, y = (Math.floor(cell / width) + 0.5) * size;
    return circleFits(map, x, y, radius) && (!blocker || Math.hypot(x - blocker.x, y - blocker.y) >= radius + blocker.radius);
  };
  const first = Math.floor(start.y / size) * width + Math.floor(start.x / size), queue = [first]; seen[first] = 1;
  for (let head = 0; head < queue.length; head++) {
    const at = queue[head]!, x = at % width;
    for (const next of [x > 0 ? at - 1 : -1, x + 1 < width ? at + 1 : -1, at - width, at + width]) {
      if (next >= 0 && next < width * height && !seen[next] && open(next)) { seen[next] = 1; queue.push(next); }
    }
  }
  return (p: { x: number; y: number }) => seen[Math.floor(p.y / size) * width + Math.floor(p.x / size)] === 1;
}

it('binds the echo chapel draft to its generated map and ordinary lure route without opening campaign progression', async () => {
  const world = loadChapterDraft(5), expected = chapelContent(CHAPEL_PLANS.chapel!, 'stone', 'chapter-5-echo-draft');
  expect(data).toEqual(expected); expect(world.content).toEqual(data);
  expect(() => loadChapter(5)).toThrow(/not available/);
  const replay = parseReplay(solution); assertReplayMatchesLevel(replay, world.level.id, await hashJson(data));
  expect(replay.commands.filter(c => c.command.kind === 'clap').map(c => c.tick)).toEqual(CHAPEL_ROUTES.chapel!.claps);
  expect(replay.commands.some(c => c.command.kind === 'sneak' && c.command.held)).toBe(false);
  const control = chapelContent(CHAPEL_PLANS.chapel!, 'moss', 'chapter-5-echo-draft');
  expect(control.level.map.walkable).toEqual(data.level.map.walkable); expect(control.monster).toEqual(data.monster);
  expect(world.width).toBe(256); expect(world.height).toBe(224); expect(world.halo).toBe(32); expect(world.carriedStone).toBe(true);
});

it('keeps the narthex out of the creature’s reach while its parked body closes the choir gate', () => {
  const world = loadChapterDraft(5), { map, roomData } = world, home = world.monster!.home;
  const creature = reachable(map, home, MONSTER_BODY.radius), player = reachable(map, roomData.spawn, PLAYER.radius);
  // Safe introduction: neither gap in the narthex screen admits the creature.
  expect(creature(roomData.spawn)).toBe(false);
  expect(player(roomData.exit)).toBe(true); expect(player(home)).toBe(true);
  // Guarded crossing: with the creature asleep at home, no route reaches the apse exit.
  const guarded = reachable(map, roomData.spawn, PLAYER.radius, { ...home, radius: MONSTER_BODY.radius });
  expect(guarded(roomData.exit)).toBe(false);
  // The creature can reach both narthex gaps from the nave side, so a lure is physically answerable.
  for (const gap of [{ x: 62.5, y: 142.5 }, { x: 108.5, y: 142.5 }]) expect(creature({ x: gap.x * map.cellSizeMeters, y: gap.y * map.cellSizeMeters })).toBe(true);
});
