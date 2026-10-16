import { describe, expect, it } from 'vitest';
import { loadChapter, parseChapter } from '../../src/game/campaign';
import chapter2 from '../../src/content/chapters/chapter-2.json';
import { circleFits } from '../../src/world/collision';
import { PLAYER, PlayerSimulation } from '../../src/game/player';
import { MONSTER_BODY, MonsterBody, advanceEncounter } from '../../src/world/encounter';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks } from '../../src/acoustics/tick';

describe('authored campaign opening', () => {
  it('rejects wrong physical scale, actor clearance and malformed per-cell maps', () => {
    const changed = structuredClone(chapter2); changed.level.map.cellSizeMeters *= 2;
    expect(() => parseChapter(changed)).toThrow();
    const blocked = structuredClone(chapter2); blocked.level.spawn = { x: 43, y: 32 };
    expect(() => parseChapter(blocked)).toThrow(/clearance/);
    const floor = structuredClone(chapter2); floor.floors.pop();
    expect(() => parseChapter(floor)).toThrow(/floor map/);
    const halo = structuredClone(chapter2); halo.level.map.walkable[0] = true;
    expect(() => parseChapter(halo)).toThrow(/halo/);
    expect(() => loadChapter(4)).toThrow(/not available/);
    expect(loadChapter(1).monster).toBeUndefined();
    expect(loadChapter(1).carriedStone).toBe(false);
    const pipe = { id: 'pipe', kind: 'drip', cell: chapter2.level.spawn.y * chapter2.level.map.width + chapter2.level.spawn.x,
      firstStep: 0, periodSteps: 1260, durationSteps: 126, frequency: 24, amplitude: 0.012 };
    expect(parseChapter({ ...chapter2, worldSources: [pipe] }).ambient.at(20)).toHaveLength(1);
    expect(loadChapter(2).ambient.at(20)).toEqual([]);
    expect(() => parseChapter({ ...chapter2, worldSources: [{ ...pipe, cell: 0 }] })).toThrow(/halo/);
  });

  it('has a safe barred alcove and a later space reachable by both bodies', () => {
    for (const number of [2, 3]) {
    const c = loadChapter(number), { width, height, cellSizeMeters: size } = c.map;
    const reachable = (radius: number, from: { x: number; y: number }) => {
      const start = Math.floor(from.y / size) * width + Math.floor(from.x / size), visited = new Set([start]), queue = [start];
      for (let head = 0; head < queue.length; head++) {
        const cell = queue[head]!, x = cell % width, y = Math.floor(cell / width);
        for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
          if (nx! < 0 || ny! < 0 || nx! >= width || ny! >= height) continue;
          const next = ny! * width + nx!;
          if (!visited.has(next) && circleFits(c.map, (nx! + 0.5) * size, (ny! + 0.5) * size, radius)) { visited.add(next); queue.push(next); }
        }
      }
      return visited;
    };
    const player = reachable(PLAYER.radius, c.roomData.spawn), monster = reachable(MONSTER_BODY.radius, c.monster!.home);
    const spawn = c.level.spawn.y * width + c.level.spawn.x, exit = c.level.exit.y * width + c.level.exit.x;
    expect(player.has(exit)).toBe(true);
    // The creature can guard the exit: in chapter 2 it can stand over it (within half a
    // metre). Chapter 3's exit lies in a passage too narrow for it (a creature drawn east
    // past the exit let a player follow it out), so there it must be able to stand across
    // that passage's mouth at x 97, the only way to the exit.
    const guard = number === 3 ? { x: 96, y: 55 } : c.level.exit;
    expect([...monster].some((cell) => Math.hypot(cell % width - guard.x, Math.floor(cell / width) - guard.y) * size <= 0.5)).toBe(true);
    expect(monster.has(spawn)).toBe(false);
    // Acoustic gaps are air, though their width prevents either actor passing.
    if (number === 2) {
      expect(c.materials[15 * width + 44]).toBe(0);
      expect(circleFits(c.map, 44.5 * size, 15.5 * size, PLAYER.radius)).toBe(false);
    }
    }
  });

  it('the actual field carries a clap through the bars and elicits listening', async () => {
    const c = loadChapter(2), player = new PlayerSimulation(c.map, c.roomData.spawn, c.floors, { carriedStone: c.carriedStone, exit: c.roomData.exit });
    const monster = new MonsterBody(c.map, c.monster!, c.floors);
    const cpu = new CpuAcoustics({ width: c.width, height: c.height, halo: c.halo, components: 3, debug: false }, c.materials);
    const ticks = new AcousticTicks(new CpuAcousticBackend(cpu, [...c.sensors(player.snapshot()), ...monster.ears()]), 5);
    let listens = 0, earPeak = 0;
    for (let tick = 0; tick < 100; tick++) {
      const result = await advanceEncounter(player, monster, ticks, tick === 0 ? [{ kind: 'clap' }] : [], c.sensors);
      for (let k = 0; k < 14; k++) earPeak = Math.max(earPeak, Math.abs(result.samples.pressure[k * 5 + 3]!));
      if (monster.snapshot().state.mode === 'listen') listens++;
      expect(result.caught).toBe(false);
    }
    expect(earPeak).toBeGreaterThan(0.00002); expect(listens).toBeGreaterThan(0);
    expect(monster.snapshot().listener.capture.lastAudiblePlayer).not.toBeNull();
  });
});
