import { expect, it } from 'vitest';
import { chapterPlayerRoom, loadChapter } from '../../src/game/campaign';
import solution from '../../src/content/chapters/chapter-3-solution.json';
import { parseReplay, assertReplayMatchesLevel } from '../../src/core/replay';
import { hashJson } from '../../src/core/hash';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks } from '../../src/acoustics/tick';
import { PlayerSimulation, type PlayerCommand } from '../../src/game/player';
import { MonsterBody, advanceEncounter } from '../../src/world/encounter';

const c = loadChapter(3), replay = parseReplay(solution);

/** Replay the ordinary log, with each tick's commands optionally edited, on a
 * complete CPU world. Every tick must end without a capture. */
async function play(edit: (tick: number, commands: PlayerCommand[]) => PlayerCommand[], until = replay.durationTicks) {
  const player = new PlayerSimulation(c.map, c.roomData.spawn, c.floors, chapterPlayerRoom(c));
  const monster = new MonsterBody(c.map, c.monster!, c.floors);
  const cpu = new CpuAcoustics({ width: c.width, height: c.height, halo: c.halo, components: 3, debug: false }, c.materials);
  const ticks = new AcousticTicks(new CpuAcousticBackend(cpu, [...c.sensors(player.snapshot()), ...monster.ears()]), 5);
  let sideRoom = false, hunts = 0, minimumSeparation = Infinity, cursor = 0, maxAlert = 0;
  for (let tick = 0; tick < until; tick++) {
    const logged: PlayerCommand[] = [];
    while (replay.commands[cursor]?.tick === tick) logged.push(replay.commands[cursor++]!.command);
    const result = await advanceEncounter(player, monster, ticks, edit(tick, logged), c.sensors), m = monster.snapshot(), p = player.snapshot();
    if (m.state.pose.y < c.roomData.spawn.y - 0.6) sideRoom = true;
    if (m.state.mode === 'hunt') hunts++;
    maxAlert = Math.max(maxAlert, m.listener.brain.alert);
    minimumSeparation = Math.min(minimumSeparation, Math.hypot(p.x - m.state.pose.x, p.y - m.state.pose.y));
    expect(result.caught).toBe(false);
  }
  cpu.assertFinite();
  return { player: player.snapshot(), sideRoom, hunts, minimumSeparation, maxAlert };
}

it('a physical stone opens the passage while the same inputs without its throw remain blocked', async () => {
  assertReplayMatchesLevel(replay, c.roomData.id, await hashJson(c.content));
  const outcomes = [];
  for (const decoy of [false, true]) {
    const run = await play((_, commands) => commands.filter((command) => decoy || command.kind !== 'throw'));
    expect(run.minimumSeparation).toBeGreaterThanOrEqual(0.6 - 1e-12);
    outcomes.push({ completed: run.player.completed, impacts: run.player.impacts, hunts: run.hunts, sideRoom: run.sideRoom });
  }
  expect(outcomes).toEqual([
    { completed: false, impacts: 0, hunts: 0, sideRoom: false },
    { completed: true, impacts: 1, hunts: 0, sideRoom: true },
  ]);
}, 120000);

it('from the bay the creature hears a walk across the iron grate, not the recorded sneak', async () => {
  // The ordinary log sneaks east across the grate once the creature is up in
  // the bay. The edited log walks that same leg; everything else is equal.
  const crossing = replay.commands.find((entry) => entry.tick > 6 && entry.command.kind === 'move' && entry.command.x === 1)!.tick;
  // Each run stops once its gait has carried the body past the grate's east end.
  const sneak = await play((_, commands) => commands, crossing + 180);
  const walk = await play((tick, commands) => tick === crossing ? [{ kind: 'sneak', held: false }, ...commands] : commands, crossing + 70);
  // The stone's landing is the only sound it hears while the player sneaks.
  expect(sneak.maxAlert).toBe(1);
  expect(walk.maxAlert).toBeGreaterThan(1);
  for (const run of [sneak, walk]) { expect(run.sideRoom).toBe(true); expect(run.player.x).toBeGreaterThan(82 * c.map.cellSizeMeters); }
}, 120000);
