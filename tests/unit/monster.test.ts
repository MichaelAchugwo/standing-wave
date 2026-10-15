import { describe, expect, it } from 'vitest';
import { Hearing } from '../../src/monster/perception';
import { BlindMonster } from '../../src/monster/behavior';
import { parseEarFrame, parseRouteReply, wrapAngle, type EarFrame } from '../../src/monster/contracts';
import { GridRoutes } from '../../src/navigation/grid';
import { CapturePermission } from '../../src/world/capture';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { toneBurst } from '../../src/acoustics/sources';
import { ACOUSTICS } from '../../src/acoustics/config';

function frame(tick: number, heading = 0, bearing = 0.4, amplitude = 0.01): EarFrame {
  const lag = 21 * Math.sin(bearing - heading);
  const signal = (s: number) => amplitude * (Math.sin(s * 0.13) + 0.4 * Math.sin(s * 0.23) + 0.25 * Math.cos(s * 0.071));
  return { firstStep: tick * 14 + 1, pose: { x: 2, y: 2, heading }, left: Float32Array.from({ length: 14 }, (_, i) => signal(tick * 14 + i)), right: Float32Array.from({ length: 14 }, (_, i) => signal(tick * 14 + i - lag)) };
}

describe('blind monster boundary and hearing', () => {
  it('retains a stationary front/back ambiguity and resolves it from a second head axis', () => {
    const hearing = new Hearing(), bearing = 2.5;
    let observation = hearing.consume(frame(0, 0, bearing));
    for (let tick = 1; tick < 9; tick++) observation = hearing.consume(frame(tick, 0, bearing));
    expect(observation.ambiguous).toBe(true); expect(observation.delaySamples).not.toBeNull();
    for (let tick = 9; tick < 18; tick++) observation = hearing.consume(frame(tick, 0.7, bearing));
    expect(observation.ambiguous).toBe(false);
    expect(Math.abs(wrapAngle(observation.bearing! - bearing))).toBeLessThan(0.18);
  });
  it('does not detect silence, owns samples, rejects gaps and privileged/accessor payloads', () => {
    const hearing = new Hearing(), input = frame(0, 0, 0, 0);
    const copied = parseEarFrame(input); input.left.fill(1); expect(copied.left.every((v) => v === 0)).toBe(true);
    expect(hearing.consume(copied).heard).toBe(false);
    const before = hearing.snapshot(); expect(() => hearing.consume(frame(2))).toThrow('discontinuous'); expect(hearing.snapshot()).toEqual(before);
    expect(() => parseEarFrame({ ...frame(0), player: { x: 7, y: 4 } })).toThrow();
    expect(() => parseEarFrame({ ...frame(0), pose: { x: 2, y: 2, heading: 0, target: 7 } })).toThrow();
    let read = false;
    const getter = { ...frame(0), get pose() { read = true; return { x: 0, y: 0, heading: 0 }; } };
    expect(() => parseEarFrame(getter)).toThrow('accessors'); expect(read).toBe(false);
    expect(() => parseRouteReply({ id: 1, next: { x: 0, y: 0 }, reached: false, trackPlayer: () => ({ x: 1, y: 1 }) })).toThrow();
    const overridden = frame(0);
    Object.defineProperty(overridden.left, 'buffer', { get() { read = true; return new ArrayBuffer(56); } });
    expect(() => parseEarFrame(overridden)).toThrow('overrides'); expect(read).toBe(false);
    const shared = frame(0); shared.left = new Float32Array(new SharedArrayBuffer(56));
    expect(() => parseEarFrame(shared)).toThrow('owned');
  });
  it('produces identical decisions under hidden-world changes and never attacks before acoustic hunt/tell', () => {
    const a = new BlindMonster({ x: 2, y: 2, heading: 0 }, 7), b = new BlindMonster({ x: 2, y: 2, heading: 0 }, 7);
    let reply: { id: number; next: { x: number; y: number }; reached: boolean } | null = null, huntAt = -1, attacks = 0;
    const modes = new Set<string>();
    for (let tick = 0; tick < 650; tick++) {
      // Separate bursts exercise investigation before the third onset hunts.
      const noisy = [0, 60, 120].some((start) => tick >= start && tick < start + 8);
      const worlds = [{ player: { x: tick, y: 0 }, ears: frame(tick, 0, 0.3, noisy ? 0.01 : 0) }, { player: { x: -tick, y: 200 }, ears: frame(tick, 0, 0.3, noisy ? 0.01 : 0) }];
      const left = a.update(worlds[0]!.ears, reply), right = b.update(worlds[1]!.ears, reply);
      expect(left).toEqual(right); modes.add(left.mode);
      if (left.tell === 'hunt') huntAt = tick;
      if (left.attack) { expect(left.mode).toBe('hunt'); expect(huntAt).toBeGreaterThanOrEqual(0); expect(tick - huntAt).toBeGreaterThanOrEqual(21); attacks++; }
      reply = left.route ? { id: left.route.id, next: { x: 2.3, y: 2 }, reached: false } : null;
    }
    expect(attacks).toBeGreaterThan(0); expect(modes.has('listen')).toBe(true); expect(modes.has('investigate')).toBe(true); expect(modes.has('search')).toBe(true); expect(modes.has('sleep')).toBe(true);
    expect(a.snapshot()).toEqual(b.snapshot());
  });
  it('holds two owned head axes and resolves a rear sound before ordinary investigation', () => {
    const monster = new BlindMonster({ x: 2, y: 2, heading: 0 }, 7), bearing = 2.5;
    let heading = 0.4, target = heading, resolved = false, investigated = false;
    const firstAxis = heading;
    for (let tick = 0; tick < 90; tick++) {
      heading = wrapAngle(heading + Math.max(-0.05, Math.min(0.05, wrapAngle(target - heading))));
      const noisy = tick < 10 || (tick >= 60 && tick < 70);
      const intent = monster.update(frame(tick, heading, bearing, noisy ? 0.01 : 0)); target = intent.headHeading;
      if (tick < 10) expect(target).toBeCloseTo(firstAxis, 12);
      if (tick < 70) { expect(intent.mode).toBe('listen'); expect(intent.velocity).toEqual({ x: 0, y: 0 }); }
      if (tick === 69) {
        expect(intent.hearing.bearing).not.toBeNull(); expect(intent.hearing.ambiguous).toBe(false);
        expect(Math.abs(wrapAngle(intent.hearing.bearing! - bearing))).toBeLessThan(0.18); resolved = true;
      }
      if (intent.mode === 'investigate') investigated = true;
    }
    expect(resolved).toBe(true); expect(investigated).toBe(true);
  });
  it('still enters hunt promptly for repeated eligible onsets during the longer listening turn', () => {
    const monster = new BlindMonster({ x: 2, y: 2, heading: 0 }, 7);
    let huntAt: number | null = null;
    for (let tick = 0; tick < 70; tick++) {
      const intent = monster.update(frame(tick, 0, 0.3, tick % 24 < 8 ? 0.01 : 0));
      if (huntAt === null && intent.mode === 'hunt') huntAt = tick;
    }
    expect(huntAt).not.toBeNull(); expect(huntAt!).toBeLessThan(60);
  });
  it('routes toward a belief around static walls without a player-aware helper', () => {
    const width = 6, height = 5, materials = Array<number>(width * height).fill(0), walkable = Array<boolean>(width * height).fill(true);
    for (let y = 0; y < 4; y++) { materials[y * width + 2] = 1; walkable[y * width + 2] = false; }
    const routes = new GridRoutes({ width, height, cellSizeMeters: 1, materials, walkable });
    const first = routes.next({ id: 1, from: { x: 1.5, y: 1.5 }, to: { x: 4.5, y: 1.5 } });
    expect(first.next).toEqual({ x: 1.5, y: 4.5 }); expect(first.reached).toBe(false);
    walkable.fill(false); expect(routes.next({ id: 1, from: { x: 1.5, y: 1.5 }, to: { x: 4.5, y: 1.5 } })).toEqual(first);
  });
  it('vetoes silent-player contact during world-sound hunts without changing the brain input', () => {
    const silent = new CapturePermission(), audible = new CapturePermission();
    const hearing = new Hearing(), zeros = new Float32Array(14), loud = new Float32Array(14).fill(0.01);
    for (let tick = 0; tick < 600; tick++) {
      const observation = hearing.consume(frame(tick, 0, 0, tick === 0 ? 0.01 : 0));
      silent.observe(observation, zeros, zeros); audible.observe(observation, tick === 0 ? loud : zeros, tick === 0 ? loud : zeros);
      expect(silent.permits(observation.step, 'hunt', true, true)).toBe(false);
      if (tick === 0) { expect(audible.permits(14, 'hunt', true, true)).toBe(true); expect(audible.permits(14, 'listen', true, true)).toBe(false); expect(audible.permits(14, 'hunt', false, true)).toBe(false); expect(audible.permits(14, 'hunt', true, false)).toBe(false); }
    }
    expect(audible.permits(8400, 'hunt', true, true)).toBe(false);
  });
  it('keeps decisions identical for physical player/world waves while only player waves grant a receipt', () => {
    const config = { width: 64, height: 64, halo: 12, components: 3 as const, debug: false };
    const solvers = [new CpuAcoustics(config), new CpuAcoustics(config)];
    const pose = { x: 32 * ACOUSTICS.cellSize, y: 32 * ACOUSTICS.cellSize, heading: 0 };
    const brains = [new BlindMonster(pose, 19), new BlindMonster(pose, 19)];
    const receipts = [new CapturePermission(), new CapturePermission()], zeros = new Float32Array(14);
    const pulse = toneBurst(24, 0.14, 0.15), earOffset = 0.375 / ACOUSTICS.cellSize;
    let firstReceiptTick = -1;
    for (let tick = 0; tick < 36; tick++) {
      const ears = solvers.map((solver, index) => {
        const left = new Float32Array(14), right = new Float32Array(14);
        for (let k = 0; k < 14; k++) {
          const value = pulse[solver.stepIndex - 14] ?? 0;
          solver.advance(value ? [{ cell: 32 * 64 + 42, component: index === 0 ? 0 : 2, value }] : []);
          left[k] = solver.sample(32, Math.fround(32 + earOffset)); right[k] = solver.sample(32, Math.fround(32 - earOffset));
        }
        return { firstStep: tick * 14 + 1, pose, left, right };
      });
      expect(ears[0]).toEqual(ears[1]);
      const a = brains[0]!.update(ears[0]), b = brains[1]!.update(ears[1]); expect(a).toEqual(b);
      // Each fixture has exactly one populated class. Its total samples are
      // exactly its player contribution (first fixture) or zero (second).
      expect(solvers[1]!.state.p.subarray(0, 64 * 64).every((v) => v === 0)).toBe(true);
      receipts[0]!.observe(a.hearing, ears[0]!.left, ears[0]!.right); receipts[1]!.observe(b.hearing, zeros, zeros);
      expect(receipts[1]!.permits(b.hearing.step, 'hunt', true, true)).toBe(false);
      if (receipts[0]!.permits(a.hearing.step, 'hunt', true, true) && firstReceiptTick < 0) firstReceiptTick = tick;
    }
    expect(firstReceiptTick).toBeGreaterThan(1); expect(firstReceiptTick).toBeLessThan(16);
    expect(brains[0]!.snapshot()).toEqual(brains[1]!.snapshot());
  });
});

describe('bounded return', () => {
  it('settles where it is when its way home stays blocked, by elapsed time alone', async () => {
    const { BEHAVIOR } = await import('../../src/monster/behavior');
    const monster = new BlindMonster({ x: 2, y: 2, heading: 0 }, 7);
    let reply: { id: number; next: { x: number; y: number }; reached: boolean } | null = null, returnedAt = -1, sleptAt = -1;
    // Pose stays 1 m from home: the route always answers with a waypoint it never reaches.
    for (let tick = 0; tick < 2000 && sleptAt < 0; tick++) {
      const f = frame(tick, 0, 0.4, tick < 8 ? 0.01 : 0); f.pose = { x: 3, y: 2, heading: 0 };
      const intent = monster.update(f, reply);
      if (intent.mode === 'return' && returnedAt < 0) returnedAt = tick;
      if (returnedAt >= 0 && intent.mode === 'sleep') sleptAt = tick;
      reply = intent.route ? { id: intent.route.id, next: { x: 2.5, y: 2 }, reached: false } : null;
    }
    // 1 m from home: the budget is the 8 s floor (2 x 0.91 s walk + 4 s is shorter).
    expect(returnedAt).toBeGreaterThan(0); expect(sleptAt - returnedAt).toBe(BEHAVIOR.returnLimit / 14);
    expect(monster.snapshot().memory).toBeNull();
  });
});

describe('review fixes', () => {
  it('walks toward a newer sound heard while it holds at an arrived belief', () => {
    const monster = new BlindMonster({ x: 2, y: 2, heading: 0 }, 7);
    let reply: { id: number; next: { x: number; y: number } | null; reached: boolean } | null = null, held = -1, movedAfter = false;
    for (let tick = 0; tick < 400; tick++) {
      // Two separated sounds: the first gets it to investigate and arrive, the second comes during the hold.
      const intent = monster.update(frame(tick, 0, 0.4, tick < 8 || (held > 0 && tick >= held + 10 && tick < held + 18) ? 0.01 : 0), reply);
      const s = monster.snapshot();
      if (held < 0 && s.arrivedAt >= 0) held = tick;
      if (held > 0 && tick > held + 18 && intent.mode === 'investigate' && (intent.velocity.x !== 0 || intent.velocity.y !== 0)) movedAfter = true;
      // Before the second sound the route says the belief is reached; afterwards it offers a waypoint.
      reply = intent.route ? { id: intent.route.id, next: held > 0 && tick >= held + 10 ? { x: 2.6, y: 2 } : null, reached: !(held > 0 && tick >= held + 10) } : null;
    }
    expect(held).toBeGreaterThan(0); expect(movedAfter).toBe(true);
  });
  it('re-routes to a newer sound whose bearing resolves only after its onset', () => {
    // The pose follows the creature and route replies are honest about the
    // destination. The second sound starts as the hold turns the head, so its
    // onset tick has no bearing yet: the creature must not re-latch on the old point.
    const monster = new BlindMonster({ x: 2, y: 2, heading: 0 }, 7), pose = { x: 2, y: 2, heading: 0 };
    let reply: { id: number; next: { x: number; y: number } | null; reached: boolean } | null = null, second = -1, first: { x: number; y: number } | null = null, rerouted = false, searched = false;
    for (let tick = 0; tick < 260 && !searched; tick++) {
      const sound = tick < 8 ? 0.4 : second >= 0 && tick >= second && tick < second + 8 ? -1.2 : null;
      const ears = frame(tick, 0, sound ?? 0, sound === null ? 0 : 0.03), intent = monster.update({ ...ears, pose: { ...pose } }, reply), s = monster.snapshot();
      if (second < 0 && s.arrivedAt >= 0) { second = tick + 21; first = { x: s.memory!.x, y: s.memory!.y }; }
      if (second >= 0 && tick >= second && intent.mode === 'investigate' && intent.route && Math.hypot(intent.route.to.x - first!.x, intent.route.to.y - first!.y) > 0.25) rerouted = true;
      if (intent.tell === 'search') searched = true;
      pose.x += intent.velocity.x / 60; pose.y += intent.velocity.y / 60; pose.heading = intent.headHeading;
      const near = intent.route && Math.hypot(intent.route.to.x - pose.x, intent.route.to.y - pose.y) < 0.05;
      reply = intent.route ? { id: intent.route.id, next: near ? null : { ...intent.route.to }, reached: !!near } : null;
    }
    expect(second).toBeGreaterThan(0); expect(rerouted).toBe(true);
  });
  it('goes to a newer sound that starts as it arrives, before that sound has a bearing', () => {
    // Same honest harness. First find the undisturbed arrival and its belief, then
    // start the second sound on that tick and on each of the two ticks before it:
    // every run must walk toward a point away from the undisturbed belief before searching.
    const run = (second: number | null, away: { x: number; y: number } | null) => {
      const monster = new BlindMonster({ x: 2, y: 2, heading: 0 }, 7), pose = { x: 2, y: 2, heading: 0 };
      let reply: { id: number; next: { x: number; y: number } | null; reached: boolean } | null = null, arrived = -1, belief: { x: number; y: number } | null = null, moved = false, searched = false;
      for (let tick = 0; tick < 260 && !searched; tick++) {
        const sound = tick < 8 ? 0.4 : second !== null && tick >= second && tick < second + 8 ? -1.2 : null;
        const ears = frame(tick, 0, sound ?? 0, sound === null ? 0 : 0.03), intent = monster.update({ ...ears, pose: { ...pose } }, reply), s = monster.snapshot();
        if (arrived < 0 && s.arrivedAt >= 0) { arrived = tick; belief = { x: s.memory!.x, y: s.memory!.y }; }
        if (away && intent.mode === 'investigate' && intent.route && Math.hypot(intent.route.to.x - away.x, intent.route.to.y - away.y) > 0.25) moved = true;
        if (intent.tell === 'search') searched = true;
        pose.x += intent.velocity.x / 60; pose.y += intent.velocity.y / 60; pose.heading = intent.headHeading;
        const near = intent.route && Math.hypot(intent.route.to.x - pose.x, intent.route.to.y - pose.y) < 0.05;
        reply = intent.route ? { id: intent.route.id, next: near ? null : { ...intent.route.to }, reached: !!near } : null;
      }
      return { arrived, belief, moved };
    };
    const base = run(null, null);
    expect(base.arrived).toBeGreaterThan(0);
    for (let k = 0; k <= 2; k++) expect(run(base.arrived - k, base.belief).moved).toBe(true);
  });
  it('gives a long, unobstructed walk home time to finish', async () => {
    const { BEHAVIOR } = await import('../../src/monster/behavior');
    const monster = new BlindMonster({ x: 2, y: 2, heading: 0 }, 7);
    let reply: { id: number; next: { x: number; y: number }; reached: boolean } | null = null, returnedAt = -1, sleptAt = -1;
    // 10 m from home and never arriving: the deadline scales with that distance.
    for (let tick = 0; tick < 4000 && sleptAt < 0; tick++) {
      const f = frame(tick, 0, 0.4, tick < 8 ? 0.01 : 0); f.pose = { x: 12, y: 2, heading: 0 };
      const intent = monster.update(f, reply);
      if (intent.mode === 'return' && returnedAt < 0) returnedAt = tick;
      if (returnedAt >= 0 && intent.mode === 'sleep') sleptAt = tick;
      reply = intent.route ? { id: intent.route.id, next: { x: 11.5, y: 2 }, reached: false } : null;
    }
    const budget = Math.ceil((2 * 10 / BEHAVIOR.walkSpeed * 840 + BEHAVIOR.returnMargin) / 14);
    expect(sleptAt - returnedAt).toBe(budget); expect(budget).toBeGreaterThan(BEHAVIOR.returnLimit / 14);
  });
});
