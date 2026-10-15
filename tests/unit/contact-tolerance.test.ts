import { expect, it } from 'vitest';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks } from '../../src/acoustics/tick';
import { AmbientBackend } from '../../src/world/ambient';
import { loadChapterDraft } from '../../src/game/chapter-drafts';
import { PLAYER, PlayerSimulation } from '../../src/game/player';
import { CONTACT_TOLERANCE, MonsterBody, MONSTER_BODY, advanceEncounter } from '../../src/world/encounter';
import { botCorpus, RecklessBot } from '../../tools/gameplay/bots';

it('catches a heard runner pinned diagonally against a hunting creature', async () => {
  // Draft-four reckless seed 2 previously stopped 20-80 micrometres short of exact
  // tangency against an attacking creature and walked out of the exit untouched.
  const c = loadChapterDraft(4), trial = botCorpus()[2]!;
  const cpu = new CpuAcoustics({ width: c.width, height: c.height, halo: c.halo, components: 3, debug: false }, c.materials);
  const player = new PlayerSimulation(c.map, c.roomData.spawn, c.floors, { carriedStone: c.carriedStone, exit: c.roomData.exit });
  const monster = new MonsterBody(c.map, { ...c.monster!, seed: trial.monsterSeed }, c.floors);
  const ticks = new AcousticTicks(new AmbientBackend(new CpuAcousticBackend(cpu, [...c.sensors(c.roomData.spawn), ...monster.ears()]), c.ambient), 5);
  const bot = new RecklessBot(c.map, c.roomData.spawn, c.roomData.exit, trial.routeSeed);
  let caughtAt: number | null = null, gap = Infinity;
  for (let tick = 0; tick < 300 && caughtAt === null && !player.snapshot().completed; tick++) {
    const result = await advanceEncounter(player, monster, ticks, bot.commands(tick, player.snapshot()), c.sensors), p = player.snapshot(), m = monster.snapshot().state.pose;
    gap = Math.min(gap, Math.hypot(p.x - m.x, p.y - m.y) - PLAYER.radius - MONSTER_BODY.radius);
    if (result.caught) caughtAt = tick;
  }
  expect(gap).toBeGreaterThanOrEqual(0); expect(gap).toBeLessThan(CONTACT_TOLERANCE);
  expect(caughtAt).not.toBeNull(); expect(player.snapshot().completed).toBe(false);
  expect(CONTACT_TOLERANCE).toBeLessThan(0.002);
}, 120000);
