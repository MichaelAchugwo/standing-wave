import { describe, expect, it } from 'vitest';
import solution from '../../src/content/chapters/chapter-1-solution.json';
import { loadChapter } from '../../src/game/campaign';
import { parseReplay, assertReplayMatchesLevel } from '../../src/core/replay';
import { hashJson } from '../../src/core/hash';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks } from '../../src/acoustics/tick';
import { PlayerSimulation, type PlayerCommand } from '../../src/game/player';
import { Rattle } from '../../src/game/rattle';
import { ExitReveal, exitRevealMeasured } from '../../src/game/exit-reveal';
import { recordArrival } from '../../tools/gameplay/arrival-route';

const c = loadChapter(1), size = c.map.cellSizeMeters, cell = (p: { x: number; y: number }) => ({ x: Math.floor(p.x / size), y: Math.floor(p.y / size) });

/** Ordinary commands from a chosen standing cell through the real CPU field. */
async function play(from: { x: number; y: number }, ticks: number, commands: (tick: number) => PlayerCommand[]) {
  const player = new PlayerSimulation(c.map, { x: (from.x + 0.5) * size, y: (from.y + 0.5) * size }, c.floors, { exit: c.roomData.exit });
  const cpu = new CpuAcoustics({ width: c.width, height: c.height, halo: c.halo, components: 3, debug: false }, c.materials);
  const acoustic = new AcousticTicks(new CpuAcousticBackend(cpu, c.sensors(player.snapshot())), 3);
  const rattle = new Rattle(), reveal = new ExitReveal(exitRevealMeasured(c.roomData)), alpha: number[] = [];
  for (let tick = 0; tick < ticks; tick++) {
    const block = await player.advance(acoustic, commands(tick), c.sensors);
    rattle.update(block.pressure, block.sensorCount, 2);
    alpha.push(reveal.observe(player.snapshot().step, rattle.energy));
  }
  cpu.assertFinite();
  return { player: player.snapshot(), alpha };
}

describe('Arrival', () => {
  it('puts a closed recess on the spawn row and the doorway and exit elsewhere', async () => {
    const { spawn, exit } = c.level, at = (x: number, y: number) => y * c.width + x;
    expect(c.monster).toBeUndefined(); expect(c.carriedStone).toBe(false);
    expect(Math.abs(exit.y - spawn.y)).toBeGreaterThanOrEqual(20);
    // Loud metal where the player starts; muffling moss where the exit waits.
    expect(c.floors[at(spawn.x, spawn.y)]).toBe(2); expect(c.floors[at(exit.x, exit.y)]).toBe(3);
    // The first chamber's west wall is bare stone facing open air.
    for (let y = 11; y <= 52; y++) { expect(c.materials[at(8, y)]).toBe(1); expect(c.materials[at(9, y)]).toBe(0); }
    // Holding right from the entrance walks into the recess and stops at its back wall.
    const straight = await play(spawn, 150, (tick) => tick === 0 ? [{ kind: 'move', x: 1, y: 0 }, { kind: 'interact' }] : tick === 149 ? [{ kind: 'interact' }] : []);
    const end = cell(straight.player);
    expect(end.y).toBe(spawn.y); expect(end.x).toBeGreaterThan(44); expect(c.materials[at(51, spawn.y)]).toBe(1);
    expect(straight.player.completed).toBe(false);
    expect(Math.hypot(straight.player.x - c.roomData.exit.x, straight.player.y - c.roomData.exit.y)).toBeGreaterThan(2);
  }, 60000);

  it('reveals the exit to a clap in its own half of the far room, not to the first clap', async () => {
    const first = await play(c.level.spawn, 150, (tick) => tick === 0 ? [{ kind: 'clap' }] : []);
    expect(Math.max(...first.alpha)).toBeLessThan(0.05);
    const near = await play({ x: 78, y: 32 }, 150, (tick) => tick === 0 ? [{ kind: 'clap' }] : []);
    expect(near.alpha.slice(0, 20)).toContain(1);
    // Two seconds after the clap only a faint trace is left; half a second later less still.
    expect(near.alpha[119]).toBeLessThan(0.15); expect(near.alpha[149]).toBeLessThan(0.08);
    // Around the partition, the same clap leaves only a faint glimmer.
    const around = await play({ x: 58, y: 30 }, 90, (tick) => tick === 0 ? [{ kind: 'clap' }] : []);
    expect(Math.max(...around.alpha)).toBeLessThan(0.25);
  }, 60000);

  it('ships the recorded ordinary route, bound to the content hash', async () => {
    const replay = parseReplay(solution);
    assertReplayMatchesLevel(replay, c.roomData.id, await hashJson(c.content));
    const recorded = await recordArrival();
    expect(replay).toEqual(recorded.replay);
    expect(replay.commands.map((entry) => entry.command.kind)).toEqual(['clap', 'move', 'move', 'move', 'move', 'clap', 'move', 'move', 'interact']);
    expect(recorded.seconds).toBeGreaterThanOrEqual(8); expect(recorded.seconds).toBeLessThanOrEqual(20);
  }, 60000);
});
