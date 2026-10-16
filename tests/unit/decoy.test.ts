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
import { throwAndWatch } from '../../tools/gameplay/opening-arms';

const c = loadChapter(3), replay = parseReplay(solution), cell = c.map.cellSizeMeters;

/** Replay the ordinary log, with each tick's commands optionally edited, on a
 * complete CPU world. Every tick must end without a capture. */
async function play(edit: (tick: number, commands: PlayerCommand[]) => PlayerCommand[], until = replay.durationTicks) {
  const player = new PlayerSimulation(c.map, c.roomData.spawn, c.floors, chapterPlayerRoom(c));
  const monster = new MonsterBody(c.map, c.monster!, c.floors);
  const cpu = new CpuAcoustics({ width: c.width, height: c.height, halo: c.halo, components: 3, debug: false }, c.materials);
  const ticks = new AcousticTicks(new CpuAcousticBackend(cpu, [...c.sensors(player.snapshot()), ...monster.ears()]), 5);
  let inHall = false, hunts = 0, minimumSeparation = Infinity, cursor = 0;
  for (let tick = 0; tick < until; tick++) {
    const logged: PlayerCommand[] = [];
    while (replay.commands[cursor]?.tick === tick) logged.push(replay.commands[cursor++]!.command);
    const result = await advanceEncounter(player, monster, ticks, edit(tick, logged), c.sensors), m = monster.snapshot(), p = player.snapshot();
    // The hall's mouth is row 49; north of row 45 the body is clear of the corridor.
    if (m.state.pose.y < 45.5 * cell) inHall = true;
    if (m.state.mode === 'hunt') hunts++;
    minimumSeparation = Math.min(minimumSeparation, Math.hypot(p.x - m.state.pose.x, p.y - m.state.pose.y));
    expect(result.caught).toBe(false);
  }
  cpu.assertFinite();
  return { player: player.snapshot(), inHall, hunts, minimumSeparation };
}

it('a physical stone opens the corridor while the same inputs without its throw remain blocked', async () => {
  assertReplayMatchesLevel(replay, c.roomData.id, await hashJson(c.content));
  const outcomes = [];
  for (const decoy of [false, true]) {
    const run = await play((_, commands) => commands.filter((command) => decoy || command.kind !== 'throw'));
    expect(run.minimumSeparation).toBeGreaterThanOrEqual(0.6 - 1e-12);
    outcomes.push({ completed: run.player.completed, impacts: run.player.impacts, hunts: run.hunts, inHall: run.inHall });
  }
  expect(outcomes).toEqual([
    { completed: false, impacts: 0, hunts: 0, inHall: false },
    { completed: true, impacts: 1, hunts: 0, inHall: true },
  ]);
}, 120000);

it('stones that land anywhere in the hall, its middle included, draw the creature off the corridor for a crossing', async () => {
  // Landings across the hall's open interior (x 69-97, y 27-46), aimed and landed
  // there, not clipped on an edge: its corners and the middle, thrown from the
  // middle of the tunnel mouth, plus the middle from its two ends and from further
  // in, inside the thicket at the corridor's west end. (The hall's south-east part
  // has rock below it, so the low corner there is (96, 40); a throw aimed lower
  // there strikes the rock and drops just above the bed.)
  const throws: { aim: [number, number]; from: [number, number] }[] = [
    { aim: [84, 38], from: [62, 55] }, { aim: [72, 30], from: [62, 55] }, { aim: [96, 30], from: [62, 55] },
    { aim: [72, 46], from: [62, 55] }, { aim: [96, 40], from: [62, 55] }, { aim: [84, 38], from: [62, 52] }, { aim: [84, 38], from: [62, 58] },
    { aim: [84, 38], from: [66, 55] },
  ];
  for (const { aim, from } of throws) {
    const r = await throwAndWatch(aim, from);
    expect({ aim, from, impacts: r.impacts, hunts: r.huntEntries, heardBeforeThrow: r.heardBeforeThrow }).toEqual({ aim, from, impacts: 1, hunts: 0, heardBeforeThrow: 0 });
    expect(Math.hypot(r.landed!.x - aim[0], r.landed!.y - aim[1])).toBeLessThan(1);
    // It is in the hall within 7 s of the landing and stays off the corridor for
    // at least 3.5 s at a stretch: a walk from the tunnel past its bed takes 2 s.
    expect(r.firstInHall).not.toBeNull(); expect(r.firstInHall!).toBeLessThan(420);
    expect(r.longestInHall).toBeGreaterThanOrEqual(210);
  }
}, 300000);

it('without a throw, walking round it through the hall or following it east fails', async () => {
  // Reviews found: sneaking up into the hall, across it and down past the bed (closed by
  // rock east of the bed); clapping so that it walked off east past the exit and
  // following it (closed by the narrowing below the creature's width before the exit).
  // Clapping it west and going round it through the hall is NOT closed: see DECOYS.md.
  const { STONES_ARMS } = await import('../../tools/gameplay/opening-arms');
  const { playScenario } = await import('../../tools/gameplay/opening-play');
  for (const name of ['hallSneak', 'hallWalk', 'hallRun', 'hallSneakAfterSleep', 'clapTailgate', 'mouthClapTailgate'] as const) {
    const run = await playScenario(c.content, STONES_ARMS[name], { lenient: true, maxTicks: 4000 });
    expect({ name, completed: run.completed, catches: run.catches }).toEqual({ name, completed: false, catches: 0 });
  }
}, 900000);
