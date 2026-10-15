import { describe, expect, it } from 'vitest';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks } from '../../src/acoustics/tick';
import { PlayerSimulation } from '../../src/game/player';
import { roomData, roomSensors } from '../../src/game/listening-room';
import { encounterRoom } from '../../src/game/encounter-room';
import { MonsterBody, advanceEncounter, MONSTER_BODY } from '../../src/world/encounter';
import { circleFits } from '../../src/world/collision';
import { restoreRoomCheckpoint, type RoomCheckpoint } from '../../src/game/checkpoint';
import definition from '../../src/content/encounter-room.json';
import { hashJson } from '../../src/core/hash';
import { BlindMonster } from '../../src/monster/behavior';
import { normalizeMovement } from '../../src/core/commands';

async function fixture() {
  const world = encounterRoom(), config = { width: world.width, height: world.height, halo: world.halo, components: 3 as const, debug: false };
  const player = new PlayerSimulation(world.map, roomData.spawn, world.floors, { carriedStone: true, exit: roomData.exit });
  const monster = new MonsterBody(world.map, definition.monster, world.floors), cpu = new CpuAcoustics(config, world.materials);
  const ticks = new AcousticTicks(new CpuAcousticBackend(cpu, [...roomSensors(player.snapshot()), ...monster.ears()]), 5);
  const level = { hash: await hashJson({ ...roomData, ...definition }), config, map: world.map, floors: world.floors, room: { carriedStone: true, exit: roomData.exit }, monster: definition.monster };
  return { world, player, monster, cpu, ticks, level };
}

describe('physical encounter', () => {
  it('does not commit either body when a prepared acoustic transaction fails', async () => {
    const f = await fixture(), player = f.player.snapshot(), monster = f.monster.snapshot();
    const failed = new AcousticTicks({ stepIndex: 0, async advance() { throw new Error('Deliberate backend failure.'); } }, 5);
    await expect(advanceEncounter(f.player, f.monster, failed, [{ kind: 'move', x: 1, y: 0 }, { kind: 'clap' }], roomSensors)).rejects.toThrow(/backend failure/);
    expect(f.player.snapshot()).toEqual(player); expect(f.monster.snapshot()).toEqual(monster);
    expect(f.player.inFlight).toBe(false);
  });
  it('hears ordinary claps, emits its own field sounds and moves without entering walls', async () => {
    const f = await fixture(), start = f.monster.snapshot().state.pose;
    let moved = 0, sourcePeak = 0, listens = 0;
    for (let tick = 0; tick < 180; tick++) {
      await advanceEncounter(f.player, f.monster, f.ticks, tick % 60 === 0 ? [{ kind: 'clap' }] : [], roomSensors);
      const state = f.monster.snapshot().state;
      if (state.mode !== 'sleep') listens++;
      moved = Math.max(moved, Math.hypot(state.pose.x - start.x, state.pose.y - start.y));
      expect(circleFits(f.world.map, state.pose.x, state.pose.y, MONSTER_BODY.radius)).toBe(true);
      for (const value of f.cpu.state.p.subarray(f.cpu.cellCount, f.cpu.cellCount * 2)) sourcePeak = Math.max(sourcePeak, Math.abs(value));
    }
    expect(listens).toBeGreaterThan(0); expect(sourcePeak).toBeGreaterThan(0); expect(moved).toBeGreaterThan(0.1);
    expect(f.cpu.stepIndex).toBe(2520);
  });
  it('restores the complete active encounter and matches uninterrupted samples and state', async () => {
    const f = await fixture();
    for (let tick = 0; tick < 24; tick++) await advanceEncounter(f.player, f.monster, f.ticks, tick === 0 ? [{ kind: 'clap' }] : [], roomSensors);
    const checkpoint: RoomCheckpoint = { version: 2, levelHash: f.level.hash, acoustic: f.cpu.snapshot(), player: f.player.snapshot(), monster: f.monster.snapshot(), rattleEnergy: 0 };
    expect(checkpoint.monster!.state.pulses.length).toBeGreaterThan(0);
    expect(checkpoint.monster!.state.mode).not.toBe('sleep');
    const restored = restoreRoomCheckpoint(checkpoint, f.level), cpu = CpuAcoustics.restore(restored.acoustic);
    const ticks = new AcousticTicks(new CpuAcousticBackend(cpu, [...roomSensors(restored.player.snapshot()), ...restored.monster!.ears()]), 5);
    for (let tick = 0; tick < 60; tick++) {
      const commands = tick === 12 ? [{ kind: 'clap' as const }] : [];
      const a = await advanceEncounter(f.player, f.monster, f.ticks, commands, roomSensors);
      const b = await advanceEncounter(restored.player, restored.monster!, ticks, commands, roomSensors);
      expect(b).toEqual(a); expect(restored.monster!.snapshot()).toEqual(f.monster.snapshot());
    }
    expect(restored.player.snapshot()).toEqual(f.player.snapshot()); expect(cpu.snapshot()).toEqual(f.cpu.snapshot());
    const invalid = structuredClone(checkpoint); invalid.monster!.state.step += 14;
    expect(() => restoreRoomCheckpoint(invalid, f.level)).toThrow();
    delete invalid.monster; expect(() => restoreRoomCheckpoint(invalid, f.level)).toThrow();
    const overlap = structuredClone(checkpoint);
    overlap.player.x = overlap.monster!.state.pose.x; overlap.player.y = overlap.monster!.state.pose.y;
    expect(() => restoreRoomCheckpoint(overlap, f.level)).toThrow(/overlap/);
  });
  it('a stationary silent player cannot grant a capture receipt', async () => {
    const f = await fixture();
    for (let tick = 0; tick < 120; tick++) {
      const result = await advanceEncounter(f.player, f.monster, f.ticks, [], roomSensors);
      expect(result.caught).toBe(false); expect(f.monster.snapshot().listener.capture.lastAudiblePlayer).toBeNull();
    }
  });
  it('captures ordinary noisy contact only after the acoustic hunt tell', async () => {
    const f = await fixture(); let huntAt = -1, caughtAt = -1;
    for (let tick = 0; tick < 300; tick++) {
      const p = f.player.snapshot(), m = f.monster.snapshot().state.pose, dx = m.x - p.x, dy = m.y - p.y, distance = Math.hypot(dx, dy);
      const commands = [normalizeMovement(distance > 0.45 ? dx / distance : 0, distance > 0.45 ? dy / distance : 0), ...(tick % 60 === 0 ? [{ kind: 'clap' as const }] : [])];
      const result = await advanceEncounter(f.player, f.monster, f.ticks, commands, roomSensors);
      if (f.monster.snapshot().state.mode === 'hunt' && huntAt < 0) huntAt = tick;
      if (result.caught) { caughtAt = tick; break; }
    }
    expect(huntAt).toBeGreaterThanOrEqual(0); expect(caughtAt).toBeGreaterThanOrEqual(huntAt + 21);
    expect(caughtAt).toBeLessThan(300);
  });
  it('own motor sound does not wake or escalate the brain, while remaining in its ears', () => {
    const brain = new BlindMonster({ x: 2, y: 2, heading: 0 }, 3);
    for (let tick = 0; tick < 90; tick++) {
      const signal = Float32Array.from({ length: 14 }, (_, k) => tick % 24 < 8 ? 0.02 * Math.sin((tick * 14 + k) * 0.13) : 0);
      const intent = brain.update({ firstStep: tick * 14 + 1, pose: { x: 2, y: 2, heading: 0 }, left: signal, right: signal }, null, true);
      expect(intent.mode).toBe('sleep'); expect(intent.attack).toBe(false);
    }
    expect(brain.snapshot().hearing.noisePower).toBeGreaterThan(0.00000001);
  });
});
