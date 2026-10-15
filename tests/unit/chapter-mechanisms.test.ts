import { describe, expect, it } from 'vitest';
import data from '../../src/content/chapters/chapter-7-draft.json';
import solution from '../../src/content/chapters/chapter-7-draft-solution.json';
import { parseChapter, loadChapter } from '../../src/game/campaign';
import { loadChapterDraft } from '../../src/game/chapter-drafts';
import { parseReplay, assertReplayMatchesLevel } from '../../src/core/replay';
import { hashJson } from '../../src/core/hash';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks } from '../../src/acoustics/tick';
import { PlayerSimulation, type PlayerCommand } from '../../src/game/player';
import { MonsterBody } from '../../src/world/encounter';
import { GlassMechanisms } from '../../src/world/glass';
import { SoundDoors } from '../../src/world/sound-doors';
import { freshHandBell } from '../../src/game/hand-bell';
import { advanceRoomTick } from '../../src/world/room-tick';
import { restoreRoomCheckpoint, type RoomCheckpoint } from '../../src/game/checkpoint';

async function setup(checkpoint?: RoomCheckpoint) {
  const world = loadChapterDraft(7), config = { width: world.width, height: world.height, halo: world.halo, components: 3 as const, debug: false };
  const room = { handBell: true, carriedStone: false, exit: world.roomData.exit }, level = { ...world, monster: world.monster!, config, room, hash: await hashJson(data), sourceCells: world.ambient.cells };
  const fresh: RoomCheckpoint = { version: 6, levelHash: level.hash, acoustic: new CpuAcoustics(config, world.materials).snapshot(),
    player: new PlayerSimulation(world.map, world.roomData.spawn, world.floors, room).snapshot(), monster: new MonsterBody(world.map, world.monster!, world.floors).snapshot(),
    bell: freshHandBell(), glass: new GlassMechanisms(world.glass, world.map, world.halo).snapshot(), doors: new SoundDoors(world.doors, world.map, world.halo).snapshot(), rattleEnergy: 0 };
  let state = restoreRoomCheckpoint(checkpoint ?? fresh, level);
  const cpu = CpuAcoustics.restore(state.acoustic), backend = new CpuAcousticBackend(cpu, [...world.sensors(state.player.snapshot()), ...state.monster!.ears(), ...state.glass!.sensors, ...state.doors!.sensors]);
  const ticks = new AcousticTicks(backend, 7);
  return { world, level, get state() { return state; }, async advance(commands: PlayerCommand[] = []) {
    const result = await advanceRoomTick(state, ticks, backend, commands, world.sensors, level);
    state = { ...state, ...result, map: result.map ?? state.map }; state.rattle.update(result.samples.pressure, 7, 2); return result;
  }, save(): RoomCheckpoint { return { version: 6, levelHash: level.hash, acoustic: cpu.snapshot(), player: state.player.snapshot(), monster: state.monster!.snapshot(),
    glass: state.glass!.snapshot(), doors: state.doors!.snapshot(), bell: state.bell!, rattleEnergy: state.rattle.energy }; } };
}

describe('authored chapter mechanisms', () => {
  it('validates material-bound mechanisms, feedback references, item ownership and draft isolation', () => {
    const c = parseChapter(data); expect(c.doors).toHaveLength(1); expect(c.handBell).toBe(true); expect(c.glass).toHaveLength(1);
    expect(() => loadChapter(7)).toThrow(/not available/); expect(() => loadChapterDraft(4)).toThrow(/not available/);
    expect(() => parseChapter({ ...data, carriedStone: true })).toThrow(/two carried/);
    expect(() => parseChapter({ ...data, glass: [{ ...data.doors[0], sensorCell: data.doors[0]!.cells[0] }] })).toThrow(/blocked glass/);
    expect(() => parseChapter({ ...data, doorFeedback: [{ id: 'missing', x: 40, y: 30 }] })).toThrow(/authored door/);
    expect(() => parseChapter({ ...data, doorFeedback: [...data.doorFeedback, ...data.doorFeedback] })).toThrow(/distinct/);
    expect(() => parseChapter({ ...data, rattle: { x: 0, y: 0 } })).toThrow();
    expect(() => parseChapter({ ...data, doors: [{ ...data.doors[0], cells: [0] }] })).toThrow(/blocked stone/);
  });

  it('restores the opened door, placed bell and moving listener as one live field', async () => {
    const a = await setup(), replay = parseReplay(solution);
    assertReplayMatchesLevel(replay, a.world.level.id, a.level.hash);
    for (let tick = 0; tick <= 511; tick++) await a.advance(replay.commands.filter((entry) => entry.tick === tick).map((entry) => entry.command));
    const checkpoint = a.save(); expect(checkpoint.doors!.doors[0]!.openedAt).not.toBeNull(); expect(checkpoint.bell!.placed).not.toBeNull();
    expect(checkpoint.monster!.state.mode).not.toBe('sleep'); expect(checkpoint.rattleEnergy).toBeGreaterThan(0);
    const b = await setup(checkpoint);
    for (let tick = 512; tick < 535; tick++) {
      const commands = replay.commands.filter((entry) => entry.tick === tick).map((entry) => entry.command);
      expect((await b.advance(commands)).samples).toEqual((await a.advance(commands)).samples);
    }
    expect(b.save()).toEqual(a.save()); expect(checkpoint.acoustic.step).toBe(512 * 14);
    const corrupt = structuredClone(checkpoint); corrupt.doors!.doors[0]!.openedAt = null;
    expect(() => restoreRoomCheckpoint(corrupt, a.level)).toThrow();
  }, 60000);
});
