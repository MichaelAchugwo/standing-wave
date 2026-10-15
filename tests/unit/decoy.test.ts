import { expect, it } from 'vitest';
import { loadChapter } from '../../src/game/campaign';
import solution from '../../src/content/chapters/chapter-3-solution.json';
import { parseReplay, assertReplayMatchesLevel } from '../../src/core/replay';
import { hashJson } from '../../src/core/hash';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks } from '../../src/acoustics/tick';
import { PlayerSimulation } from '../../src/game/player';
import { MonsterBody, advanceEncounter } from '../../src/world/encounter';

it('a physical stone opens the passage while the same inputs without its throw remain blocked', async () => {
  const c = loadChapter(3), replay = parseReplay(solution);
  assertReplayMatchesLevel(replay, c.roomData.id, await hashJson(c.content));
  const outcomes = [];
  for (const decoy of [false, true]) {
    const player = new PlayerSimulation(c.map, c.roomData.spawn, c.floors, { carriedStone: true, exit: c.roomData.exit });
    const monster = new MonsterBody(c.map, c.monster!, c.floors);
    const cpu = new CpuAcoustics({ width: c.width, height: c.height, halo: c.halo, components: 3, debug: false }, c.materials);
    const ticks = new AcousticTicks(new CpuAcousticBackend(cpu, [...c.sensors(player.snapshot()), ...monster.ears()]), 5);
    let sideRoom = false, hunts = 0, minimumSeparation = Infinity, cursor = 0;
    for (let tick = 0; tick < replay.durationTicks; tick++) {
      const commands = [];
      while (replay.commands[cursor]?.tick === tick) {
        const command = replay.commands[cursor++]!.command;
        if (decoy || command.kind !== 'throw') commands.push(command);
      }
      const result = await advanceEncounter(player, monster, ticks, commands, c.sensors), m = monster.snapshot(), p = player.snapshot();
      if (m.state.pose.y < c.roomData.spawn.y - 0.6) sideRoom = true;
      if (m.state.mode === 'hunt') hunts++;
      minimumSeparation = Math.min(minimumSeparation, Math.hypot(p.x - m.state.pose.x, p.y - m.state.pose.y));
      expect(result.caught).toBe(false);
    }
    expect(minimumSeparation).toBeGreaterThanOrEqual(0.6 - 1e-12);
    outcomes.push({ completed: player.snapshot().completed, impacts: player.snapshot().impacts, hunts, sideRoom });
    cpu.assertFinite();
  }
  expect(outcomes).toEqual([
    { completed: false, impacts: 0, hunts: 0, sideRoom: false },
    { completed: true, impacts: 1, hunts: 0, sideRoom: true },
  ]);
}, 60000);
