import { describe, expect, it } from 'vitest';
import { chapterPlayerRoom, loadChapter } from '../../src/game/campaign';
import solution from '../../src/content/chapters/chapter-2-solution.json';
import { parseReplay, assertReplayMatchesLevel } from '../../src/core/replay';
import { hashJson } from '../../src/core/hash';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks } from '../../src/acoustics/tick';
import { PlayerSimulation } from '../../src/game/player';
import { MonsterBody, advanceEncounter } from '../../src/world/encounter';
import { playScenario, type Step } from '../../tools/gameplay/opening-play';
import { BARS_ARMS } from '../../tools/gameplay/opening-arms';

const c = loadChapter(2);
/** Play ordinary held inputs on the complete CPU world until the exit is used,
 * the player is caught, or a held leg runs out its own time cap without reaching
 * its landmark. A blocked arm must end that way: an early cut-off after some
 * seconds pressed against the creature would pass a hold it later gives up (in
 * some arms it went back to bed after 7-10 s and the player then got through). */
async function arm(steps: readonly Step[]) {
  let held = 0;
  const run = await playScenario(c.content, steps, { lenient: true, maxTicks: 6000, stop: (world) => {
    const pose = world.monster!.state.pose;
    if (Math.hypot(world.player.x - pose.x, world.player.y - pose.y) < 0.62) held++;
    return world.player.completed;
  } });
  // Northmost point reached east of the bars (the alcove itself lies further north).
  return { completed: run.completed, catches: run.catches, held, blockedLeg: run.failed ?? null, northmost: Math.min(...run.records.filter((r) => r.player.x > 44).map((r) => r.player.y)) };
}

describe('behind the bars: the short lane is closed; walking the long lane past a settled creature is stopped', () => {
  it('replays the committed long-lane solution without a hunt, bound to the map', async () => {
    const replay = parseReplay(solution);
    assertReplayMatchesLevel(replay, c.roomData.id, await hashJson(c.content));
    const player = new PlayerSimulation(c.map, c.roomData.spawn, c.floors, chapterPlayerRoom(c)), monster = new MonsterBody(c.map, c.monster!, c.floors);
    const cpu = new CpuAcoustics({ width: c.width, height: c.height, halo: c.halo, components: 3, debug: false }, c.materials);
    const ticks = new AcousticTicks(new CpuAcousticBackend(cpu, [...c.sensors(player.snapshot()), ...monster.ears()]), 5);
    let cursor = 0, hunts = 0, nearest = Infinity;
    for (let tick = 0; tick < replay.durationTicks; tick++) {
      const commands = [];
      while (replay.commands[cursor]?.tick === tick) commands.push(replay.commands[cursor++]!.command);
      const result = await advanceEncounter(player, monster, ticks, commands, c.sensors), m = monster.snapshot().state, p = player.snapshot();
      expect(result.caught).toBe(false);
      if (m.mode === 'hunt') hunts++;
      nearest = Math.min(nearest, Math.hypot(p.x - m.pose.x, p.y - m.pose.y));
    }
    expect(player.snapshot().completed).toBe(true); expect(hunts).toBe(0);
    // The creature hears only the clap; it never comes within a metre of the sneaking player.
    expect(nearest).toBeGreaterThan(1);
  }, 180000);

  it('walking or running the short lane without a clap never gets past the sleeping creature', async () => {
    for (const name of ['shortWalk', 'shortRun'] as const) {
      const run = await arm(BARS_ARMS[name]);
      expect({ name, completed: run.completed }).toEqual({ name, completed: false });
      expect(run.catches > 0 || run.blockedLeg !== null).toBe(true);
      // The body in its bed, or in the hall above it, keeps the player out of the hall (y 20 and less).
      expect(run.northmost).toBeGreaterThan(21);
    }
  }, 900000);

  it('clapping and going straight up the short lane while it is in the hall never reaches the exit', async () => {
    // Reviews found this reached the old exit (48, 15), whose reach extended into the top of
    // the bed, and that a stone thrown into the gallery mouth drew the body there and left a
    // strip beside it. The exit is now (55, 11) and stone jambs narrow the gallery mouth.
    for (const name of ['shortClapWalk', 'shortClapRun', 'shortClapWalkMiddle', 'laneFootThrowGallery'] as const) {
      const run = await arm(BARS_ARMS[name]);
      expect({ name, completed: run.completed }).toEqual({ name, completed: false });
      expect(run.catches > 0 || run.blockedLeg !== null).toBe(true);
    }
  }, 900000);

  it('a quiet approach, or a clap and a wait until it sleeps, does not open the short lane', async () => {
    for (const name of ['shortQuietThenRun', 'shortClapWaitWalk'] as const) {
      const run = await arm(BARS_ARMS[name]);
      expect({ name, completed: run.completed }).toEqual({ name, completed: false });
      expect(run.catches > 0 || run.blockedLeg !== null).toBe(true);
      expect(run.northmost).toBeGreaterThan(21);
    }
  }, 900000);

  it('walking the long lane from the spawn, or running it after a clap, is stopped in the gallery', async () => {
    for (const name of ['longWalk', 'longClapRun'] as const) {
      const run = await arm(BARS_ARMS[name]);
      expect({ name, completed: run.completed }).toEqual({ name, completed: false });
      // The gallery is too low for the creature; it holds the hall the player has to cross.
      expect(run.catches > 0 || run.blockedLeg !== null).toBe(true);
    }
  }, 900000);
});
