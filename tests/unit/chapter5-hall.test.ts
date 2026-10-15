import { expect, it } from 'vitest';
import data from '../../src/content/chapters/chapter-5-echo-draft.json';
import solution from '../../src/content/chapters/chapter-5-echo-draft-solution.json';
import { loadChapterDraft } from '../../src/game/chapter-drafts';
import { loadChapter } from '../../src/game/campaign';
import { parseReplay, assertReplayMatchesLevel } from '../../src/core/replay';
import { hashJson } from '../../src/core/hash';
import { chapter5Echo, CHAPEL_PROTOCOL } from '../../tools/gameplay/chapter5-hall-fixture';

it('binds the echo draft to its measured physical map and ordinary route without opening campaign progression', async () => {
  const world = loadChapterDraft(5), expected = chapter5Echo('stone', 'southwest');
  expected.level.id = 'chapter-5-echo-draft'; expected.level.exit = { x: 88, y: 40 };
  expect(data).toEqual(expected); expect(world.content).toEqual(data);
  expect(() => loadChapter(5)).toThrow(/not available/);
  const replay = parseReplay(solution); assertReplayMatchesLevel(replay, world.level.id, await hashJson(data));
  expect(replay.commands.filter(c => c.command.kind === 'clap').map(c => c.tick)).toEqual(CHAPEL_PROTOCOL.clapTicks);
  expect(replay.commands.filter(c => c.command.kind === 'move').map(c => c.tick)).toEqual([90, 201, 451]);
  expect(replay.durationTicks).toBe(480);
  const control = chapter5Echo('moss', 'southwest');
  expect(control.level.map.walkable).toEqual(data.level.map.walkable); expect(control.monster).toEqual(data.monster);
  expect(world.width).toBe(256); expect(world.height).toBe(224); expect(world.halo).toBe(32);
});
