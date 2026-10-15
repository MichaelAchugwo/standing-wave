import { expect, it } from 'vitest';
import data from '../../src/content/chapters/chapter-4-filter-draft.json';
import solution from '../../src/content/chapters/chapter-4-filter-draft-solution.json';
import { loadChapterDraft } from '../../src/game/chapter-drafts';
import { loadChapter } from '../../src/game/campaign';
import { parseReplay, assertReplayMatchesLevel } from '../../src/core/replay';
import { hashJson } from '../../src/core/hash';
import { GridRoutes } from '../../src/navigation/grid';
import { PLAYER } from '../../src/game/player';
import { MONSTER_BODY } from '../../src/world/encounter';

it('binds the new draft to its solution and keeps the narrow discovery passage safe by body clearance', async () => {
  const world = loadChapterDraft(4), replay = parseReplay(solution);
  expect(world.content).toEqual(data); expect(world.level.id).toBe('chapter-4-filter-draft');
  expect(() => loadChapter(4)).toThrow(/not available/);
  assertReplayMatchesLevel(replay, world.level.id, await hashJson(world.content));
  const route = (radius: number, from: { x: number; y: number }, to: { x: number; y: number }) => {
    const paths = new GridRoutes(world.map, radius); let at = { x: from.x, y: from.y };
    const target = { x: to.x, y: to.y };
    for (let i = 1; i <= 100; i++) { const next = paths.next({ id: i, from: at, to: target }).next; if (!next) break; at = next; }
    return Math.hypot(at.x - to.x, at.y - to.y);
  };
  expect(route(PLAYER.radius, world.roomData.spawn, world.roomData.exit)).toBeLessThan(world.map.cellSizeMeters);
  expect(route(MONSTER_BODY.radius, world.monster!.home, world.roomData.spawn)).toBeGreaterThan(1);
  expect(replay.commands.some((c) => c.command.kind === 'hum' && c.command.held && c.command.pitch === 0)).toBe(true);
});
