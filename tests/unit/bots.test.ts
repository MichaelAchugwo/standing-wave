import { expect, it } from 'vitest';
import { BOT_PROTOCOL, botCorpus, RecklessBot } from '../../tools/gameplay/bots';
import { loadChapter } from '../../src/game/campaign';
import { loadChapterDraft } from '../../src/game/chapter-drafts';
import { circleFits } from '../../src/world/collision';
import { PLAYER, PlayerSimulation } from '../../src/game/player';
import { AcousticTicks } from '../../src/acoustics/tick';
import type { SourceIncrement } from '../../src/acoustics/cpu/solver';

it('freezes 100 distinct route and monster seed pairs independently of a diagnostic prefix', () => {
  const corpus = botCorpus();
  expect(corpus).toHaveLength(100); expect(botCorpus()).toEqual(corpus);
  expect(new Set(corpus.map((trial) => trial.routeSeed)).size).toBe(100);
  expect(new Set(corpus.map((trial) => trial.monsterSeed)).size).toBe(100);
  expect(BOT_PROTOCOL.timeoutTicks).toBe(1800); expect(BOT_PROTOCOL.clapTicks).toBe(60);
});

it('all seeded routes reach the exit through real static player collision when no monster blocks them', async () => {
  for (const chapter of [2, 3, 4, 5]) for (const trial of botCorpus()) {
    const c = chapter >= 4 ? loadChapterDraft(chapter) : loadChapter(chapter), player = new PlayerSimulation(c.map, c.roomData.spawn, c.floors, { exit: c.roomData.exit });
    const bot = new RecklessBot(c.map, c.roomData.spawn, c.roomData.exit, trial.routeSeed);
    // No acoustics claim: the real player/collision path runs with a clocked
    // empty sensor backend to isolate errors in the generic navigation driver.
    const backend = { stepIndex: 0, async advance(steps: readonly (readonly SourceIncrement[])[]) {
      const firstStep = this.stepIndex + 1; this.stepIndex += steps.length;
      return { firstStep, count: steps.length, sensorCount: 1, pressure: new Float32Array(steps.length) };
    } };
    const ticks = new AcousticTicks(backend, 1);
    for (let tick = 0; tick < 600 && !player.snapshot().completed; tick++) await player.advance(ticks, bot.commands(tick, player.snapshot()));
    expect(player.snapshot().completed, `chapter=${chapter}, seed=${trial.routeSeed}`).toBe(true);
  }
}, 30000);

it('uses generic clear routes and full-speed input, claps once per second and takes an ordinary exit', () => {
  for (const chapter of [2, 3]) {
    const c = loadChapter(chapter), trial = botCorpus()[0]!;
    const bot = new RecklessBot(c.map, c.roomData.spawn, c.roomData.exit, trial.routeSeed);
    expect(bot.route.length).toBeGreaterThan(0);
    for (const p of bot.route) expect(circleFits(c.map, p.x, p.y, PLAYER.radius)).toBe(true);
    const claps = [];
    for (let tick = 0; tick < 181; tick++) {
      const commands = bot.commands(tick, c.roomData.spawn), movement = commands.find((c) => c.kind === 'move');
      expect(commands).toContainEqual({ kind: 'run', held: true });
      expect(commands).toContainEqual({ kind: 'sneak', held: false });
      expect(movement?.kind).toBe('move');
      if (movement?.kind === 'move') expect(Math.hypot(movement.x, movement.y)).toBeCloseTo(1, 14);
      if (commands.some((c) => c.kind === 'clap')) claps.push(tick);
    }
    expect(claps).toEqual([0, 60, 120, 180]);
    expect(bot.commands(181, c.roomData.exit)).toContainEqual({ kind: 'interact' });
    expect(new RecklessBot(c.map, c.roomData.spawn, c.roomData.exit, trial.routeSeed).route).toEqual(bot.route);
  }
});
