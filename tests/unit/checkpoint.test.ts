import { describe, expect, it } from 'vitest';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks } from '../../src/acoustics/tick';
import { PlayerSimulation } from '../../src/game/player';
import { Rattle } from '../../src/game/rattle';
import { restoreRoomCheckpoint, type RoomCheckpoint } from '../../src/game/checkpoint';
import { listeningRoom, roomData, roomSensors } from '../../src/game/listening-room';
import { hashJson } from '../../src/core/hash';
import { AmbientBackend } from '../../src/world/ambient';

async function fixture() {
  const data = listeningRoom(), config = { width: data.width, height: data.height, halo: data.halo, components: 3 as const, debug: false };
  const level = { hash: await hashJson(roomData), config, map: data.map, floors: data.floors, room: { carriedStone: true, exit: roomData.exit } };
  const cpu = new CpuAcoustics(config, data.materials), player = new PlayerSimulation(data.map, roomData.spawn, data.floors, level.room), rattle = new Rattle();
  const ticks = new AcousticTicks(new AmbientBackend(new CpuAcousticBackend(cpu, roomSensors(player.snapshot())), data.ambient), 3);
  for (let tick = 0; tick < 7; tick++) {
    const aim = { x: roomData.spawn.x + 2, y: roomData.spawn.y };
    const block = await player.advance(ticks, tick ? [] : [{ kind: 'clap' }, { kind: 'hum', held: true, pitch: 0.4 }, { kind: 'move', x: 1, y: 0 }, { kind: 'throw', phase: 'hold', aim }, { kind: 'throw', phase: 'release', aim }], roomSensors);
    rattle.update(block.pressure, 3, 2);
  }
  const checkpoint: RoomCheckpoint = { version: 1, levelHash: level.hash, acoustic: cpu.snapshot(), player: player.snapshot(), rattleEnergy: rattle.energy };
  return { level, cpu, player, ticks, rattle, checkpoint };
}

describe('coherent room checkpoint', () => {
  it('matches uninterrupted physical play after restoring a moving stone, active pulses and humming', async () => {
    const a = await fixture(), restored = restoreRoomCheckpoint(a.checkpoint, a.level);
    expect(a.checkpoint.player.stone!.remaining).toBeGreaterThan(0);
    expect(a.checkpoint.player.pulses.length).toBeGreaterThan(0);
    expect(a.checkpoint.acoustic.state.p.some((v) => v !== 0)).toBe(true);
    const cpu = CpuAcoustics.restore(restored.acoustic), ticks = new AcousticTicks(new AmbientBackend(new CpuAcousticBackend(cpu, roomSensors(restored.player.snapshot())), listeningRoom().ambient), 3);
    for (let tick = 0; tick < 30; tick++) {
      const commands = tick === 5 ? [{ kind: 'move' as const, x: 0, y: 0 }, { kind: 'hum' as const, held: false, pitch: 0.4 }] : [];
      const ab = await a.player.advance(a.ticks, commands, roomSensors), bb = await restored.player.advance(ticks, commands, roomSensors);
      expect(bb).toEqual(ab);
      a.rattle.update(ab.pressure, 3, 2); restored.rattle.update(bb.pressure, 3, 2);
    }
    expect(restored.player.snapshot().impacts).toBe(1);
    expect(restored.player.snapshot()).toEqual(a.player.snapshot());
    expect(restored.rattle.energy).toBe(a.rattle.energy);
    expect(cpu.snapshot()).toEqual(a.cpu.snapshot());
    expect(a.checkpoint.player.step).toBe(98);
  });

  it('owns copies and rejects corrupted or incompatible state before replacing the live world', async () => {
    const a = await fixture(), restored = restoreRoomCheckpoint(a.checkpoint, a.level), before = restored.player.snapshot();
    a.checkpoint.player.pulses[0]!.gain = 99; a.checkpoint.acoustic.state.p.fill(77);
    expect(restored.player.snapshot()).toEqual(before);
    expect(restored.acoustic.state.p.some((v) => v === 77)).toBe(false);
    (restored.map.materials as number[])[0] = 6; (restored.map.walkable as boolean[])[0] = true;
    expect(a.level.map.materials[0]).toBe(0); expect(a.level.map.walkable[0]).toBe(false);
    expect(restored.acoustic.materials[0]).toBe(0);
    const valid: RoomCheckpoint = { version: 1, levelHash: a.level.hash, acoustic: a.cpu.snapshot(), player: a.player.snapshot(), rattleEnergy: a.rattle.energy };
    const corruptions: ((c: RoomCheckpoint) => void)[] = [
      (c) => { c.levelHash = '0'.repeat(64); }, (c) => { c.acoustic.step += 14; },
      (c) => { c.acoustic.state.px[3] = NaN; }, (c) => { c.acoustic.materials[100] = 2; },
      (c) => { c.player.step++; }, (c) => { c.player.x = -1; },
      (c) => { c.player.humGain = Infinity; }, (c) => { c.player.pulses[0]!.index = 999999; },
      (c) => { c.player.carrying = true; }, (c) => { c.player.stone!.remaining = -1; },
      (c) => { c.player.moveX = 1; c.player.moveY = 1; }, (c) => { c.rattleEnergy = NaN; },
    ];
    for (const corrupt of corruptions) {
      const candidate = structuredClone(valid); corrupt(candidate);
      expect(() => restoreRoomCheckpoint(candidate, a.level)).toThrow();
      expect(restored.player.snapshot()).toEqual(before);
    }
  });
});
