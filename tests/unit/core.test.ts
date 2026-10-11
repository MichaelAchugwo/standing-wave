import { describe, expect, it, vi } from 'vitest';
import { ACOUSTIC_STEPS_PER_SECOND, ACOUSTIC_STEPS_PER_TICK, FixedClock, WORLD_TICKS_PER_SECOND } from '../../src/core/clock';
import { INPUT_GROUPS, normalizeMovement, parseCommand } from '../../src/core/commands';
import { canonicalJson, hashJson } from '../../src/core/hash';
import { assertReplayMatchesLevel, parseReplay } from '../../src/core/replay';
import { parseRngSnapshot, SeededRng } from '../../src/core/rng';

describe('integer simulation clock', () => {
  it('advances exactly fourteen substeps per tick and 840 per second', () => {
    const substeps = new FixedClock();
    const ticks = new FixedClock();
    expect(ACOUSTIC_STEPS_PER_TICK).toBe(14);
    for (let tick = 0; tick < WORLD_TICKS_PER_SECOND * 60; tick += 1) {
      for (let substep = 0; substep < ACOUSTIC_STEPS_PER_TICK; substep += 1) {
        expect(substeps.tick).toBe(tick);
        expect(substeps.substep).toBe(substep);
        substeps.advanceSubstep();
      }
      ticks.advanceTick();
      expect(substeps.snapshot()).toEqual(ticks.snapshot());
    }
    expect(ticks.acousticStep).toBe(ACOUSTIC_STEPS_PER_SECOND * 60);
    expect(ticks.seconds).toBe(60);
  });

  it('resumes an exact partial tick and refuses ambiguous whole-tick advancement', () => {
    const clock = new FixedClock();
    clock.restore({ version: 1, acousticStep: 19 });
    expect(clock.tick).toBe(1);
    expect(clock.substep).toBe(5);
    expect(clock.atTickBoundary).toBe(false);
    expect(() => clock.advanceTick()).toThrow('partial tick');
    expect(clock.acousticStep).toBe(19);
    clock.advanceSubstep();
    const restored = new FixedClock();
    restored.restore(clock.snapshot());
    expect(restored.snapshot()).toEqual(clock.snapshot());
  });

  it('rejects corrupt snapshots atomically and prevents integer overflow', () => {
    const clock = new FixedClock();
    clock.advanceTick();
    for (const value of [-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      expect(() => clock.restore({ version: 1, acousticStep: value })).toThrow();
      expect(clock.acousticStep).toBe(14);
    }
    expect(() => clock.restore({ version: 2, acousticStep: 0 })).toThrow('clock.version');
    clock.restore({ version: 1, acousticStep: Number.MAX_SAFE_INTEGER });
    expect(() => clock.advanceSubstep()).toThrow('safe integer');
    expect(clock.acousticStep).toBe(Number.MAX_SAFE_INTEGER);
  });
});

describe('seeded random state', () => {
  it('matches the xoshiro128** reference sequence for the reference state', () => {
    const rng = new SeededRng(0);
    rng.restore({ algorithm: 'xoshiro128ss-v1', state: [1, 2, 3, 4], draws: 0 });
    expect(Array.from({ length: 5 }, () => rng.nextUint32())).toEqual([11520, 0, 5927040, 70819200, 2031721883]);
  });

  it('reproduces seeds and resumes mixed draws exactly through JSON snapshots', () => {
    for (const seed of [0, 1, 0xffff_ffff, 982451653]) {
      const rng = new SeededRng(seed);
      const repeated = new SeededRng(seed);
      expect(Array.from({ length: 100 }, () => rng.nextUint32()))
        .toEqual(Array.from({ length: 100 }, () => repeated.nextUint32()));
      const snapshot: unknown = JSON.parse(JSON.stringify(rng.snapshot()));
      const expected = Array.from({ length: 100 }, () => [rng.nextFloat(), rng.int(-7, 19)]);
      repeated.restore(snapshot);
      expect(Array.from({ length: 100 }, () => [repeated.nextFloat(), repeated.int(-7, 19)])).toEqual(expected);
      expect(repeated.snapshot()).toEqual(rng.snapshot());
    }
  });

  it('uses rejection sampling for non-power-of-two ranges and exclusive bounds', () => {
    const rng = new SeededRng(42);
    const draw = vi.spyOn(rng, 'nextUint32').mockReturnValueOnce(0xffff_ffff).mockReturnValueOnce(17);
    expect(rng.int(10, 20)).toBe(17);
    expect(draw).toHaveBeenCalledTimes(2);
    draw.mockRestore();
    for (let index = 0; index < 1000; index += 1) {
      const value = rng.nextFloat();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
      const integer = rng.int(-3, 2);
      expect(integer).toBeGreaterThanOrEqual(-3);
      expect(integer).toBeLessThan(2);
    }
    expect(rng.int(5, 6)).toBe(5);
    expect(() => rng.int(5, 5)).toThrow();
    expect(() => rng.int(0, 0x1_0000_0001)).toThrow();
  });

  it('rejects invalid seeds and snapshots without damaging existing state', () => {
    for (const seed of [-1, 0.1, Infinity, 0x1_0000_0000]) expect(() => new SeededRng(seed)).toThrow();
    const rng = new SeededRng(4);
    const before = rng.snapshot();
    expect(() => rng.restore({ ...before, state: [0, 0, 0, 0] })).toThrow('all-zero');
    expect(() => parseRngSnapshot({ ...before, state: [1, 2, 3] })).toThrow('four');
    expect(() => parseRngSnapshot({ ...before, state: [1, 2, 3, -1] })).toThrow('rng.state[3]');
    expect(rng.snapshot()).toEqual(before);
  });
});

describe('normalized seven-input commands', () => {
  it('accepts each input group and normalizes diagonal movement without boosting speed', () => {
    const commands = [
      normalizeMovement(1, -1),
      { kind: 'sneak', held: true },
      { kind: 'run', held: false },
      { kind: 'clap' },
      { kind: 'hum', held: true, pitch: 0.75 },
      { kind: 'throw', phase: 'release', aim: { x: 12.5, y: -3 } },
      { kind: 'interact' },
    ];
    expect(commands.map((command) => parseCommand(command).kind)).toEqual(INPUT_GROUPS);
    const diagonal = normalizeMovement(1, -1);
    expect(Math.hypot(diagonal.x, diagonal.y)).toBeCloseTo(1, 14);
    expect(normalizeMovement(0.2, 0.3)).toEqual({ kind: 'move', x: 0.2, y: 0.3 });
  });

  it.each([
    { kind: 'move', x: 1, y: 1 },
    { kind: 'move', x: Infinity, y: 0 },
    { kind: 'sneak', held: 1 },
    { kind: 'clap', targetId: 'monster' },
    { kind: 'hum', held: true, pitch: -0.1 },
    { kind: 'hum', held: true, pitch: 1.1 },
    { kind: 'throw', phase: 'release', aim: { x: NaN, y: 1 } },
    { kind: 'throw', phase: 'release', aim: { x: 1 } },
    { kind: 'throw', held: false, aim: { x: 1, y: 1 } },
    { kind: 'throw', phase: 'cancel', aim: { x: 1, y: 1 } },
    { kind: 'throw', phase: 'release' },
    { kind: 'throw', phase: 'cancel-and-release' },
    { kind: 'teleport' },
    null,
  ])('rejects malformed or privileged commands: %j', (command) => {
    expect(() => parseCommand(command)).toThrow();
  });

  it('distinguishes intentional throw release from pointer cancellation', () => {
    const aim = { x: 12.5, y: -3 };
    const held = parseCommand({ kind: 'throw', phase: 'hold', aim });
    const released = parseCommand({ kind: 'throw', phase: 'release', aim });
    const cancelled = parseCommand({ kind: 'throw', phase: 'cancel' });
    expect(held).toEqual({ kind: 'throw', phase: 'hold', aim });
    expect(released).toEqual({ kind: 'throw', phase: 'release', aim });
    expect(cancelled).toEqual({ kind: 'throw', phase: 'cancel' });
    expect(cancelled).not.toHaveProperty('aim');
    expect(INPUT_GROUPS).toHaveLength(7);
  });
});

function replayFixture() {
  return {
    version: 1,
    levelId: 'test-room',
    levelHash: 'a'.repeat(64),
    seed: 123,
    durationTicks: 60,
    commands: [
      { tick: 0, sequence: 0, command: { kind: 'move', x: 1, y: 0 } },
      { tick: 0, sequence: 1, command: { kind: 'clap' } },
      { tick: 3, sequence: 0, command: { kind: 'interact' } },
    ],
  };
}

describe('versioned replay boundary', () => {
  it('preserves exact same-tick ordering and isolates parsed data from the input', () => {
    const fixture = replayFixture();
    const replay = parseReplay(fixture);
    expect(replay).toEqual(fixture);
    fixture.commands.reverse();
    expect(replay.commands.map((entry) => entry.command.kind)).toEqual(['move', 'clap', 'interact']);
    expect(parseReplay({ ...replayFixture(), commands: [] }).commands).toEqual([]);
  });

  it('rejects reordered, duplicated, missing and out-of-duration events', () => {
    const fixture = replayFixture();
    expect(() => parseReplay({ ...fixture, commands: [...fixture.commands].reverse() })).toThrow();
    for (const sequence of [0, 2]) {
      expect(() => parseReplay({
        ...fixture,
        commands: [fixture.commands[0], { ...fixture.commands[1], sequence }],
      })).toThrow('sequence');
    }
    expect(() => parseReplay({ ...fixture, commands: [{ tick: 60, sequence: 0, command: { kind: 'clap' } }] })).toThrow('tick');
  });

  it('pins format, content, seed and duration', () => {
    const fixture = replayFixture();
    for (const change of [{ version: 2 }, { levelHash: 'short' }, { seed: -1 }, { durationTicks: 0 }, { durationTicks: 0.5 }]) {
      expect(() => parseReplay({ ...fixture, ...change })).toThrow();
    }
    const replay = parseReplay(fixture);
    expect(() => assertReplayMatchesLevel(replay, 'test-room', fixture.levelHash)).not.toThrow();
    expect(() => assertReplayMatchesLevel(replay, 'test-room', 'b'.repeat(64))).toThrow('different level');
    expect(() => assertReplayMatchesLevel(replay, 'other-room', fixture.levelHash)).toThrow('different level');
  });

  it('records touch interruption distinctly from intentional release in the shared replay stream', async () => {
    const aim = { x: 3, y: 4 };
    const fixture = replayFixture();
    const cancelled = parseReplay({
      ...fixture,
      commands: [
        { tick: 1, sequence: 0, command: { kind: 'throw', phase: 'hold', aim } },
        { tick: 2, sequence: 0, command: { kind: 'throw', phase: 'cancel' } },
      ],
    });
    const released = parseReplay({
      ...fixture,
      commands: [
        { tick: 1, sequence: 0, command: { kind: 'throw', phase: 'hold', aim } },
        { tick: 2, sequence: 0, command: { kind: 'throw', phase: 'release', aim } },
      ],
    });
    expect(cancelled.commands[1]?.command).toEqual({ kind: 'throw', phase: 'cancel' });
    expect(await hashJson(cancelled)).not.toBe(await hashJson(released));
    expect(parseReplay(JSON.parse(JSON.stringify(cancelled)) as unknown)).toEqual(cancelled);
  });
});

describe('deterministic hashes', () => {
  it('hashes canonical JSON with stable object order and significant array order', async () => {
    expect(canonicalJson({ z: 0, a: { y: 2, x: 1 } })).toBe('{"a":{"x":1,"y":2},"z":0}');
    expect(await hashJson({})).toBe('44136fa355b3678a1146ad16f7e8649e94fb4fc21fe77e8310c060f61caaff8a');
    expect(await hashJson({ x: 1, y: [2, 3] })).toBe(await hashJson({ y: [2, 3], x: 1 }));
    expect(await hashJson([1, 2])).not.toBe(await hashJson([2, 1]));
  });

  it('rejects data that normal JSON serialization would silently lose', () => {
    for (const value of [undefined, NaN, Infinity, { x: undefined }, new Float32Array([1, 2]), new Array<unknown>(2)]) {
      expect(() => canonicalJson(value)).toThrow();
    }
    const cyclic: { value?: unknown } = {};
    cyclic.value = cyclic;
    expect(() => canonicalJson(cyclic)).toThrow('cyclic');
    const shared = { x: 1 };
    expect(canonicalJson([shared, shared])).toBe('[{"x":1},{"x":1}]');
  });
});
