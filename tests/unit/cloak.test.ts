import { expect, it } from 'vitest';
import { CLOAK, advanceCloak, freshCloak, restoreCloak } from '../../src/game/cloak';
import { PlayerSimulation, type PlayerCommand } from '../../src/game/player';
import { CpuAcoustics, type SourceIncrement } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks } from '../../src/acoustics/tick';
import { ACOUSTICS } from '../../src/acoustics/config';
import { restoreRoomCheckpoint, type RoomCheckpoint } from '../../src/game/checkpoint';

function fixture(cloaked = true, size = 32) {
  const config = { width: size, height: size, components: 3 as const, halo: 4, debug: false };
  const map = { width: size, height: size, cellSizeMeters: ACOUSTICS.cellSize, materials: Array<number>(size * size).fill(0), walkable: Array<boolean>(size * size).fill(true) };
  const spawn = { x: 1.25, y: 1.25 }, floors = new Uint8Array(size * size), room = { carriedStone: true, ...(cloaked ? { cloak: { ...spawn } } : {}) };
  const cpu = new CpuAcoustics(config), player = new PlayerSimulation(map, spawn, floors, room);
  const ticks = new AcousticTicks(new CpuAcousticBackend(cpu, [{ x: 20, y: 16 }]), 1);
  return { config, map, floors, room, cpu, player, ticks };
}
function recorder() {
  const sources: SourceIncrement[][] = [];
  const backend = { stepIndex: 0, async advance(steps: readonly (readonly SourceIncrement[])[]) {
    const firstStep = this.stepIndex + 1; this.stepIndex += steps.length; sources.push(...steps.map((s) => [...s]));
    return { firstStep, count: steps.length, sensorCount: 1, pressure: new Float32Array(steps.length) };
  } };
  return { ticks: new AcousticTicks(backend, 1), sources };
}

it('uses simulation steps, smooth fades and one use; validates and owns item state', async () => {
  const a = fixture(), r = recorder();
  await a.player.advance(r.ticks, [{ kind: 'interact' }]);
  expect(a.player.snapshot().cloak).toEqual({ used: true, remaining: 8386, fade: 14 });
  const owned = a.player.snapshot(); owned.cloak!.remaining = 0;
  for (let tick = 1; tick < 600; tick++) await a.player.advance(r.ticks, [{ kind: 'interact' }]);
  expect(a.player.snapshot().cloak).toEqual({ used: true, remaining: 0, fade: 28 });
  await a.player.advance(r.ticks, []); await a.player.advance(r.ticks, [{ kind: 'interact' }]);
  expect(a.player.snapshot().cloak).toEqual({ used: true, remaining: 0, fade: 0 });
  const state = freshCloak(); expect(advanceCloak(state)).toBe(1);
  state.used = true; state.remaining = CLOAK.durationSteps;
  const gains = Array.from({ length: CLOAK.durationSteps + CLOAK.fadeSteps }, () => advanceCloak(state));
  expect(Math.min(...gains)).toBe(0.25); expect(gains.at(-1)).toBe(1);
  expect(gains.every((g, i) => i === 0 || Math.abs(g - gains[i - 1]!) <= 0.75 / 28 + 1e-12)).toBe(true);
  for (const bad of [{ used: false, remaining: 14, fade: 0 }, { used: true, remaining: -1, fade: 0 }, { used: true, remaining: 1, fade: 29 }]) expect(() => restoreCloak(bad)).toThrow();
  expect(() => new PlayerSimulation(a.map, { x: 1, y: 1 }, a.floors, { cloak: { x: -1, y: 0 } })).toThrow();
  const far = new PlayerSimulation(a.map, { x: 2, y: 2 }, a.floors, a.room), farTicks = recorder();
  await far.advance(farTicks.ticks, [{ kind: 'interact' }]); expect(far.snapshot().cloak!.used).toBe(false);
});

it('reduces emitted clap, hum and footsteps equally, preserves stone impacts and ordinary movement', async () => {
  for (const kind of ['clap', 'hum', 'foot', 'impact'] as const) {
    const a = fixture(true, 96), b = fixture(false, 96), ar = recorder(), br = recorder();
    await a.player.advance(ar.ticks, [{ kind: 'interact' }]); await a.player.advance(ar.ticks, []);
    await b.player.advance(br.ticks, []); await b.player.advance(br.ticks, []);
    const aim = { x: 1.55, y: 1.25 };
    const commands: PlayerCommand[] = kind === 'clap' ? [{ kind }] : kind === 'hum' ? [{ kind, held: true, pitch: 0.3 }]
      : kind === 'foot' ? [{ kind: 'move', x: 1, y: 0 }] : [{ kind: 'throw', phase: 'hold', aim }, { kind: 'throw', phase: 'release', aim }];
    for (let i = 0; i < 35; i++) { await a.player.advance(ar.ticks, i ? [] : commands); await b.player.advance(br.ticks, i ? [] : commands); }
    let nonzero = 0;
    ar.sources.forEach((step, i) => step.forEach((source, j) => {
      const control = br.sources[i]![j]!; expect(source.cell).toBe(control.cell); expect(source.component).toBe(control.component);
      expect(source.value).toBe(Math.fround(control.value * (kind === 'impact' ? 1 : 0.25))); if (source.value) nonzero++;
    }));
    expect(nonzero).toBeGreaterThan(20); expect(a.player.snapshot().x).toBe(b.player.snapshot().x);
    expect(a.player.snapshot().impacts).toBe(b.player.snapshot().impacts);
  }
});

it('lowers the actual field, preserves existing travelling sound and restores through expiry exactly', async () => {
  const a = fixture(), b = fixture(false);
  for (let i = 0; i < 2; i++) { await a.player.advance(a.ticks, i ? [] : [{ kind: 'interact' }]); await b.player.advance(b.ticks, []); }
  let energyA = 0, energyB = 0;
  for (let tick = 0; tick < 30; tick++) {
    const commands: PlayerCommand[] = tick === 0 ? [{ kind: 'clap' }] : [];
    const ab = await a.player.advance(a.ticks, commands), bb = await b.player.advance(b.ticks, commands);
    energyA += ab.pressure.reduce((sum, x) => sum + x * x, 0); energyB += bb.pressure.reduce((sum, x) => sum + x * x, 0);
  }
  expect(energyB).toBeGreaterThan(1e-8); expect(energyA / energyB).toBeCloseTo(0.25 ** 2, 6);
  const pre = fixture(), control = fixture();
  await pre.player.advance(pre.ticks, [{ kind: 'clap' }]); await control.player.advance(control.ticks, [{ kind: 'clap' }]);
  for (let i = 0; i < 10; i++) { await pre.player.advance(pre.ticks, []); await control.player.advance(control.ticks, []); }
  await pre.player.advance(pre.ticks, [{ kind: 'interact' }]); await control.player.advance(control.ticks, []);
  expect(pre.cpu.state.p.some((v) => v !== 0)).toBe(true); expect(pre.cpu.snapshot()).toEqual(control.cpu.snapshot());
  const level = { hash: 'a'.repeat(64), config: a.config, map: a.map, floors: a.floors, room: a.room };
  const checkpoint: RoomCheckpoint = { version: 5, levelHash: level.hash, acoustic: a.cpu.snapshot(), player: a.player.snapshot(), rattleEnergy: 0 };
  const restored = restoreRoomCheckpoint(checkpoint, level), cpu = CpuAcoustics.restore(restored.acoustic), ticks = new AcousticTicks(new CpuAcousticBackend(cpu, [{ x: 20, y: 16 }]), 1);
  for (let i = 0; i < 580; i++) {
    const commands: PlayerCommand[] = i === 0 ? [{ kind: 'hum', held: true, pitch: 0.3 }] : [];
    expect(await restored.player.advance(ticks, commands)).toEqual(await a.player.advance(a.ticks, commands));
  }
  expect(restored.player.snapshot()).toEqual(a.player.snapshot()); expect(cpu.snapshot()).toEqual(a.cpu.snapshot());
  expect(a.player.snapshot().cloak).toEqual({ used: true, remaining: 0, fade: 0 });
  expect(() => restoreRoomCheckpoint({ ...checkpoint, version: 1 }, level)).toThrow('cloak');
  expect(() => restoreRoomCheckpoint(checkpoint, { ...level, room: {} })).toThrow('cloak');
}, 30000);
