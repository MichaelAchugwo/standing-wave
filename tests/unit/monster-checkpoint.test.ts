import { describe, expect, it } from 'vitest';
import { BlindMonster } from '../../src/monster/behavior';
import { ListeningMonster } from '../../src/world/listening-monster';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { SensorInbox } from '../../src/acoustics/sensors';
import { toneBurst } from '../../src/acoustics/sources';

const home = { x: 2.5, y: 2.5, heading: 0 };
function ears(tick: number) {
  const heading = tick < 100 ? 0 : 0.7, lag = 21 * Math.sin(0.3 - heading);
  const amplitude = [0, 60, 120].some((start) => tick >= start && tick < start + 8) ? 0.01 : 0;
  const signal = (sample: number) => amplitude * (Math.sin(sample * 0.13) + 0.4 * Math.sin(sample * 0.23) + 0.25 * Math.cos(sample * 0.071));
  return { firstStep: tick * 14 + 1, pose: { ...home, heading }, left: Float32Array.from({ length: 14 }, (_, k) => signal(tick * 14 + k)), right: Float32Array.from({ length: 14 }, (_, k) => signal(tick * 14 + k - lag)) };
}

describe('complete acoustic listener restoration', () => {
  it('restores windows, cues, onset/hunt timing, beliefs, routing and RNG across every behavior phase', () => {
    const original = new BlindMonster(home, 123), restored: BlindMonster[] = [];
    let reply: { id: number; next: { x: number; y: number }; reached: boolean } | null = null;
    const modes = new Set<string>();
    for (let tick = 0; tick < 650; tick++) {
      if ([0, 8, 17, 60, 130, 400].includes(tick)) restored.push(BlindMonster.restore(structuredClone(original.snapshot())));
      const input = ears(tick), intent = original.update(input, reply); modes.add(intent.mode);
      for (const brain of restored) { expect(brain.update(input, reply)).toEqual(intent); expect(brain.snapshot()).toEqual(original.snapshot()); }
      reply = intent.route ? { id: intent.route.id, next: { x: 2.7, y: 2.5 }, reached: false } : null;
    }
    for (const mode of ['sleep', 'listen', 'investigate', 'hunt', 'search']) expect(modes.has(mode), mode).toBe(true);
  });

  it('restores real field-driven receipts and decisions while keeping attribution outside the brain', async () => {
    const cpu = new CpuAcoustics({ width: 64, height: 64, halo: 12, components: 3, debug: false });
    const sensors = [{ x: 32.25, y: 36.8 }, { x: 31.75, y: 27.2 }];
    const backend = new CpuAcousticBackend(cpu, sensors), actor = new ListeningMonster(home, 5, 0, 1);
    const worldOnly = new ListeningMonster(home, 5, 0, 1), pulse = toneBurst(24, 0.14, 0.15);
    let resumed: ListeningMonster | undefined, frozen: ReturnType<ListeningMonster['snapshot']> | undefined;
    for (let tick = 0; tick < 90; tick++) {
      const start = cpu.stepIndex, block = await backend.advance(Array.from({ length: 14 }, (_, k) => {
        const value = pulse[(start + k) % 336 - 14] ?? 0;
        return value ? [{ cell: 32 * 64 + 42, component: 0, value }] : [];
      }));
      const intent = actor.react(block, home);
      // Same physically measured total input; only world-side attribution differs.
      const alternate = { ...block, attribution: { components: 3 as const, pressure: block.attribution.pressure.slice() } };
      for (let i = 0; i < alternate.attribution.pressure.length; i += 3) {
        alternate.attribution.pressure[i + 2] = alternate.attribution.pressure[i]!; alternate.attribution.pressure[i] = 0;
      }
      expect(worldOnly.react(alternate, home)).toEqual(intent);
      expect(worldOnly.canCapture(true)).toBe(false);
      if (resumed) { expect(resumed.react(block, home)).toEqual(intent); expect(resumed.snapshot()).toEqual(actor.snapshot()); expect(resumed.canCapture(true)).toBe(actor.canCapture(true)); }
      if (tick === 8) { frozen = structuredClone(actor.snapshot()); resumed = ListeningMonster.restore(frozen); }
    }
    expect(frozen!.capture.lastAudiblePlayer).not.toBeNull();
    expect(actor.snapshot().brain).toEqual(worldOnly.snapshot().brain);
    expect(worldOnly.snapshot().capture.lastAudiblePlayer).toBeNull();
    expect(actor.snapshot().brain.hearing.expected).toBe(1261);
  });

  it('rejects corrupt clocks/windows/RNG/receipts and owns every restored mutable value', () => {
    const brain = new BlindMonster(home, 17); for (let tick = 0; tick < 9; tick++) brain.update(ears(tick));
    const valid = brain.snapshot(), clean = BlindMonster.restore(valid); valid.hearing.left.fill(9); Object.assign(valid.rng, { state: [0, 0, 0, 0] });
    expect(clean.snapshot()).toEqual(brain.snapshot());
    const corruptions: ((value: ReturnType<BlindMonster['snapshot']>) => void)[] = [
      (v) => { v.hearing.expected++; }, (v) => { v.hearing.right.pop(); },
      (v) => { v.hearing.left[0] = NaN; }, (v) => { v.hearing.noisePower = -1; },
      (v) => { v.hearing.cues[0]!.lateral = 2; }, (v) => { v.modeStep = 999999; },
      (v) => { Object.assign(v.rng, { state: [0, 0, 0, 0] }); }, (v) => { v.alert = 5; },
      (v) => { v.listenHeading = NaN; }, (v) => { v.listenHeading = 4; },
    ];
    for (const corrupt of corruptions) { const v = structuredClone(brain.snapshot()); corrupt(v); expect(() => BlindMonster.restore(v)).toThrow(); }
    const listener = new ListeningMonster(home, 0, 0, 1), state = listener.snapshot();
    state.capture.expected += 14; expect(() => ListeningMonster.restore(state)).toThrow('clocks');
    state.capture.expected -= 14; state.capture.lastAudiblePlayer = 14; expect(() => ListeningMonster.restore(state)).toThrow();
  });

  it('retains the listening anchor across restores and explicitly migrates legacy brain saves', () => {
    const brain = new BlindMonster(home, 17);
    const input = ears(0); input.pose.heading = 0.6; brain.update(input);
    const saved = brain.snapshot(); expect(saved.listenHeading).toBe(0.6); expect(saved.version).toBe(3);
    expect(BlindMonster.restore(saved).snapshot()).toEqual(saved);
    // Version 2 lacked episode, cadence, decay and search-plan state.
    const { alertStep, mirror, episode, arrived, legStep, pauseUntil, pauseHeading, arrivedAt, arrivedEpisode, returnDeadline, search, ...v2 } = saved;
    expect(episode).not.toBeNull(); expect([alertStep, mirror, arrived, legStep, pauseUntil, pauseHeading, arrivedAt, arrivedEpisode, returnDeadline, search]).toBeDefined();
    const migrated = { ...saved, alertStep: saved.lastOnset, mirror: null, episode: null, arrived: false, legStep: saved.modeStep, pauseUntil: -1, pauseHeading: 0, arrivedAt: -1, arrivedEpisode: -1, returnDeadline: -1, search: null };
    expect(BlindMonster.restore({ ...v2, version: 2 }).snapshot()).toEqual(migrated);
    const { listenHeading: removed, ...legacy } = v2; expect(removed).toBe(0.6);
    const upgraded = BlindMonster.restore({ ...legacy, version: 1 }).snapshot();
    expect(upgraded).toEqual({ ...migrated, listenHeading: home.heading });
    expect(() => BlindMonster.restore({ ...legacy, version: 2 })).toThrow();
    expect(() => BlindMonster.restore({ ...v2, version: 1 })).toThrow();
    expect(() => BlindMonster.restore({ ...v2, version: 3 })).toThrow();
    expect(() => BlindMonster.restore({ ...saved, version: 2 })).toThrow();
  });

  it('restores and validates episode, cadence and search-plan state', () => {
    const brain = new BlindMonster(home, 23);
    let reply: { id: number; next: { x: number; y: number }; reached: boolean } | null = null, searched: ReturnType<BlindMonster['snapshot']> | undefined;
    for (let tick = 0; tick < 420 && !searched; tick++) {
      const intent = brain.update(ears(tick), reply);
      reply = intent.route ? { id: intent.route.id, next: { x: 2.7, y: 2.5 }, reached: false } : null;
      if (intent.mode === 'search' && reply === null) searched = structuredClone(brain.snapshot());
    }
    expect(searched?.search?.probes.length).toBe(3);
    expect(BlindMonster.restore(searched).snapshot()).toEqual(searched);
    const corruptions: ((value: ReturnType<BlindMonster['snapshot']>) => void)[] = [
      (v) => { v.search = null; }, (v) => { v.search!.phase = 'run' as 'walk'; }, (v) => { v.search!.index = 4; },
      (v) => { v.search!.probes = []; }, (v) => { v.pauseUntil = 15; }, (v) => { v.alertStep = 7; },
      (v) => { v.episode!.last = v.episode!.start - 14; }, (v) => { v.episode!.distance = 11; },
      (v) => { v.mode = 'listen'; },
    ];
    for (const corrupt of corruptions) { const v = structuredClone(searched!); corrupt(v); expect(() => BlindMonster.restore(v)).toThrow(); }
  });

  it('owns attribution in transit and rejects bad classes or an incomplete sensor block atomically', () => {
    const actor = new ListeningMonster(home, 0, 0, 1), before = actor.snapshot();
    const block = { firstStep: 1, count: 14, sensorCount: 2, pressure: new Float32Array(28), attribution: { components: 3 as const, pressure: new Float32Array(84).fill(0.01) } };
    const inbox = new SensorInbox(2); inbox.push(block); block.attribution.pressure.fill(0);
    expect(inbox.take()!.attribution!.pressure.every((v) => v > 0)).toBe(true);
    const { attribution: omitted, ...totalOnly } = block; expect(omitted).toBeDefined();
    expect(() => actor.react(totalOnly, home)).toThrow('three');
    block.attribution.pressure[83] = NaN; expect(() => actor.react(block, home)).toThrow('attribution');
    expect(actor.snapshot()).toEqual(before);
    expect(() => new SensorInbox(2).push({ ...block, attribution: null } as unknown as typeof block)).toThrow('attribution');
  });
});
