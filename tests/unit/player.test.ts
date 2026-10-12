import { describe, expect, it } from 'vitest';
import { PlayerSimulation, PLAYER } from '../../src/game/player';
import type { PlayerCommand } from '../../src/game/player';
import { ACOUSTICS } from '../../src/acoustics/config';
import { AcousticTicks } from '../../src/acoustics/tick';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import type { SourceIncrement } from '../../src/acoustics/cpu/solver';
import type { SensorBlock } from '../../src/acoustics/sensors';
import { normalizeMovement } from '../../src/core/commands';
import { listeningRoom, roomData } from '../../src/game/listening-room';
import { Rattle } from '../../src/game/rattle';
import solutionData from '../../src/content/listening-room-solution.json';
import { parseReplay, assertReplayMatchesLevel } from '../../src/core/replay';
import { hashJson } from '../../src/core/hash';

function fixture(floor = 0) {
  const width = 96, height = 64;
  const map = { width, height, cellSizeMeters: ACOUSTICS.cellSize, materials: Array<number>(width * height).fill(0), walkable: Array<boolean>(width * height).fill(true) };
  const floors = new Uint8Array(width * height).fill(floor);
  return { map, floors };
}
function recording() {
  const sources: SourceIncrement[][] = [];
  const backend = { stepIndex: 0, async advance(steps: readonly (readonly SourceIncrement[])[]) {
    const firstStep = this.stepIndex + 1; this.stepIndex += steps.length;
    sources.push(...steps.map((step) => step.map((source) => ({ ...source }))));
    return { firstStep, count: steps.length, sensorCount: 1, pressure: new Float32Array(steps.length) };
  } };
  return { ticks: new AcousticTicks(backend, 1), sources };
}
describe('physical player integration', () => {
  it('cancels holds without throwing and makes a released stone land, inject and remain recoverable', async () => {
    const { map } = fixture(), player = new PlayerSimulation(map, { x: 1, y: 1 }, undefined, { carriedStone: true }), r = recording();
    const aim = { x: 1.3, y: 1 };
    await player.advance(r.ticks, [{ kind: 'throw', phase: 'hold', aim }, { kind: 'throw', phase: 'cancel' }, { kind: 'throw', phase: 'release', aim }]);
    expect(player.snapshot().carrying).toBe(true); expect(player.snapshot().stone).toBeNull();
    await player.advance(r.ticks, [{ kind: 'throw', phase: 'hold', aim }, { kind: 'throw', phase: 'release', aim }]);
    for (let i = 0; i < 8; i++) await player.advance(r.ticks, []);
    expect(player.snapshot().impacts).toBe(1); expect(player.snapshot().stone!.remaining).toBe(0);
    expect(r.sources.flat().some((source) => Math.abs(source.value) > 0.01)).toBe(true);
    await player.advance(r.ticks, [{ kind: 'interact' }]); expect(player.snapshot().carrying).toBe(true); expect(player.snapshot().stone).toBeNull();
  });
  it('muffles hidden sources without switching them off and exits hiding on movement', async () => {
    const { map, floors } = fixture(3), player = new PlayerSimulation(map, { x: 1, y: 1 }, floors), r = recording();
    await player.advance(r.ticks, [{ kind: 'interact' }, { kind: 'clap' }, { kind: 'hum', held: true, pitch: 0.5 }]);
    expect(player.snapshot().hiding).toBe(true); expect(player.snapshot().pulses[0]!.gain).toBe(0.25);
    expect(r.sources.flat().some((source) => Math.abs(source.value) > 0)).toBe(true);
    await player.advance(r.ticks, [normalizeMovement(1, 0)]); expect(player.snapshot().hiding).toBe(false);
  });
  it('completes the authored room using ordinary movement and interact commands', async () => {
    const { map, floors } = listeningRoom(), player = new PlayerSimulation(map, roomData.spawn, floors, { carriedStone: true, exit: roomData.exit }), r = recording();
    const solution = parseReplay(solutionData); assertReplayMatchesLevel(solution, roomData.id, await hashJson(roomData));
    for (let i = 0; i < solution.durationTicks; i++) await player.advance(r.ticks, solution.commands.filter((entry) => entry.tick === i).map((entry) => entry.command));
    expect(player.snapshot().completed).toBe(true);
  });
  it('moves the rattle needle only from field samples and lets it decay', () => {
    const rattle = new Rattle(); rattle.update(new Float32Array(42), 3, 2); expect(rattle.needle).toBe(0);
    rattle.update(new Float32Array(42).fill(0.01), 3, 2); expect(rattle.needle).toBeGreaterThan(0);
    const peak = rattle.needle; for (let i = 0; i < 150; i++) rattle.update(new Float32Array(42), 3, 2);
    expect(rattle.needle).toBeLessThan(peak / 100);
  });
  it('replays normalized input deterministically and keeps diagonal speed bounded', async () => {
    const { map, floors } = fixture();
    const a = new PlayerSimulation(map, { x: 1, y: 1 }, floors), b = new PlayerSimulation(map, { x: 1, y: 1 }, floors);
    const ar = recording(), br = recording();
    for (let tick = 0; tick < 60; tick++) {
      const commands: PlayerCommand[] = tick === 0 ? [normalizeMovement(1, 1), { kind: 'hum', held: true, pitch: 0.4 }, { kind: 'clap' }] : [];
      await a.advance(ar.ticks, commands); await b.advance(br.ticks, structuredClone(commands));
    }
    expect(a.snapshot()).toEqual(b.snapshot()); expect(ar.sources).toEqual(br.sources);
    expect(Math.hypot(a.snapshot().x - 1, a.snapshot().y - 1)).toBeCloseTo(PLAYER.walk, 10);
    expect(ar.sources).toHaveLength(840); expect(ar.sources.flat().every((source) => source.component === 0 && Number.isFinite(source.value))).toBe(true);
    expect(ar.sources.flat().some((source) => source.value !== 0)).toBe(true);
  });
  it('blocks circle penetration, slides along walls and emits no footsteps while blocked', async () => {
    const { map } = fixture();
    for (let y = 0; y < map.height; y++) { map.walkable[y * map.width + 40] = false; map.materials[y * map.width + 40] = 1; }
    const player = new PlayerSimulation(map, { x: 2.5, y: 1 }), recorded = recording();
    for (let tick = 0; tick < 60; tick++) await player.advance(recorded.ticks, tick === 0 ? [normalizeMovement(1, 1), { kind: 'run', held: true }] : []);
    expect(player.snapshot().x + PLAYER.radius).toBeLessThanOrEqual(40 * ACOUSTICS.cellSize);
    expect(player.snapshot().y).toBeGreaterThan(2);
    for (let tick = 0; tick < 30; tick++) await player.advance(recorded.ticks, [normalizeMovement(1, 0)]);
    expect(recorded.sources.slice(-140).flat()).toHaveLength(0);
    expect(recorded.sources.flat().every((source) => map.materials[source.cell] !== 1)).toBe(true);
  });
  it('makes sneak override run and separates material footsteps from acoustic walls', async () => {
    const run = async (floor: number, commands: PlayerCommand[]) => {
      const { map, floors } = fixture(floor), player = new PlayerSimulation(map, { x: 1, y: 1 }, floors), recorded = recording();
      for (let tick = 0; tick < 80; tick++) await player.advance(recorded.ticks, tick === 0 ? [normalizeMovement(1, 0), ...commands] : []);
      return { state: player.snapshot(), peak: Math.max(...recorded.sources.flat().map((source) => Math.abs(source.value))) };
    };
    const walk = await run(0, []), metal = await run(2, []), water = await run(5, []);
    const sneak = await run(0, [{ kind: 'sneak', held: true }, { kind: 'run', held: true }]), fast = await run(0, [{ kind: 'run', held: true }]);
    expect(metal.peak).toBeCloseTo(walk.peak * 2, 7); expect(water.peak).toBeGreaterThan(walk.peak);
    expect(fast.peak).toBeGreaterThan(walk.peak); expect(sneak.peak).toBeLessThan(walk.peak);
    expect(sneak.state.x - 1).toBeCloseTo(80 / 60 * PLAYER.sneak, 10);
  });
  it('commits only after complete sensors and keeps the last state on failure', async () => {
    const { map } = fixture(), player = new PlayerSimulation(map, { x: 1, y: 1 });
    let finish!: (block: SensorBlock) => void;
    const backend = { stepIndex: 0, advance: () => new Promise<SensorBlock>((resolve) => { finish = resolve; }) };
    const ticks = new AcousticTicks(backend, 1), before = player.snapshot();
    const pending = player.advance(ticks, [normalizeMovement(1, 0), { kind: 'clap' }]);
    expect(player.snapshot()).toEqual(before);
    await expect(player.advance(ticks, [])).rejects.toThrow('busy');
    backend.stepIndex = 14; finish({ firstStep: 1, count: 14, sensorCount: 1, pressure: new Float32Array(13) });
    await expect(pending).rejects.toThrow(); expect(player.snapshot()).toEqual(before);
  });
  it('injects clap and moving hum into the actual CPU field and releases held actions', async () => {
    const { map } = fixture();
    const cpu = new CpuAcoustics({ width: map.width, height: map.height, components: 3 }), player = new PlayerSimulation(map, { x: 1, y: 1 });
    const backend = { get stepIndex() { return cpu.stepIndex; }, async advance(steps: readonly (readonly SourceIncrement[])[]) {
      const firstStep = cpu.stepIndex + 1, pressure = new Float32Array(steps.length);
      steps.forEach((sources, i) => { cpu.advance(sources); pressure[i] = cpu.sample(15, 15); });
      return { firstStep, count: steps.length, sensorCount: 1, pressure };
    } };
    const ticks = new AcousticTicks(backend, 1);
    for (let i = 0; i < 15; i++) await player.advance(ticks, i === 0 ? [normalizeMovement(1, 0), { kind: 'clap' }, { kind: 'hum', held: true, pitch: 0.6 }] : []);
    expect(cpu.state.p.some((value) => Math.abs(value) > 1e-5)).toBe(true);
    expect(cpu.state.p.slice(map.width * map.height).every((value) => value === 0)).toBe(true);
    const stopped = player.snapshot();
    for (let i = 0; i < 5; i++) await player.advance(ticks, i === 0 ? [normalizeMovement(0, 0), { kind: 'run', held: false }, { kind: 'sneak', held: false }, { kind: 'hum', held: false, pitch: 0.6 }] : []);
    expect(player.snapshot().x).toBe(stopped.x); expect(player.snapshot().humGain).toBe(0); expect(player.snapshot().step).toBe(cpu.stepIndex);
  });
});
