import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { BlindMonster } from '../../src/monster/behavior';
import { parseEarFrame, parsePose, parseRouteReply, type EarFrame, type RouteReply } from '../../src/monster/contracts';
import { ListeningMonster } from '../../src/world/listening-monster';
import type { SensorBlock } from '../../src/acoustics/sensors';

export const HONESTY = Object.freeze({ seeds: Object.freeze([7, 41, 334462, 0xffffffff]), ticks: 900,
  scenarios: Object.freeze(['external', 'own-second-burst'] as const),
  burstTicks: Object.freeze([0, 60, 120]), ownSoundFirstTick: 60, ownSoundEndTick: 68, restoreTicks: Object.freeze([80, 300]) });
const home = Object.freeze({ x: 2, y: 2, heading: 0 });

/** Deliberately synthetic, fixed ears test information flow, not acoustic accuracy. */
function earFrame(tick: number): EarFrame {
  const amplitude = HONESTY.burstTicks.some((start) => tick >= start && tick < start + 8) ? 0.01 : 0, lag = 21 * Math.sin(0.3);
  const signal = (step: number) => amplitude * (Math.sin(step * 0.13) + 0.4 * Math.sin(step * 0.23) + 0.25 * Math.cos(step * 0.071));
  return { firstStep: tick * 14 + 1, pose: { ...home },
    left: Float32Array.from({ length: 14 }, (_, k) => signal(tick * 14 + k)),
    right: Float32Array.from({ length: 14 }, (_, k) => signal(tick * 14 + k - lag)) };
}
function block(frame: EarFrame, variant: 0 | 1, silent = false): SensorBlock {
  const pressure = new Float32Array(70), attribution = new Float32Array(210);
  for (let k = 0; k < 14; k++) for (let sensor = 0; sensor < 5; sensor++) {
    const value = sensor < 3 ? (variant ? -1 : 1) * (sensor + 1) * (frame.firstStep + k)
      : silent ? 0 : (sensor === 3 ? frame.left[k]! : frame.right[k]!);
    const index = k * 5 + sensor;
    pressure[index] = value;
    // Same physical total at selected ears; radically different ownership and
    // unselected sensors. Only the world-owned capture receipt may differ.
    attribution[index * 3 + (variant ? 2 : 0)] = value;
  }
  return { firstStep: frame.firstStep, count: 14, sensorCount: 5, pressure, attribution: { components: 3, pressure: attribution } };
}

export function honestyCounterfactual(seed: number, scenario: typeof HONESTY.scenarios[number] = 'external') {
  let a = new ListeningMonster(home, seed, 3, 4), b = new ListeningMonster(home, seed, 3, 4);
  const silence = new ListeningMonster(home, seed, 3, 4), trace = [], modes = new Set<string>();
  let reply: RouteReply | null = null, routes = 0, attacks = 0, receiptDifferences = 0, positiveDifferences = 0, ownSoundTicks = 0;
  for (let tick = 0; tick < HONESTY.ticks; tick++) {
    if (HONESTY.restoreTicks.includes(tick)) { a = ListeningMonster.restore(a.snapshot()); b = ListeningMonster.restore(b.snapshot()); }
    const frame = earFrame(tick), ownSound = scenario === 'own-second-burst' && tick >= HONESTY.ownSoundFirstTick && tick < HONESTY.ownSoundEndTick;
    const left = a.react(block(frame, 0), frame.pose, reply, ownSound), right = b.react(block(frame, 1), frame.pose, reply, ownSound);
    const quiet = silence.react(block(frame, 1, true), frame.pose, null, ownSound);
    assert.deepEqual(left, right, `Selected ears alone determine intent at tick ${tick}`);
    assert.deepEqual(a.snapshot().brain, b.snapshot().brain, `Complete brain state at tick ${tick}`);
    assert.equal(quiet.mode, 'sleep'); assert.equal(quiet.hearing.heard, false); assert.equal(quiet.attack, false);
    if (left.mode !== quiet.mode) positiveDifferences++;
    if (JSON.stringify(a.snapshot().capture) !== JSON.stringify(b.snapshot().capture)) receiptDifferences++;
    if (ownSound) ownSoundTicks++;
    modes.add(left.mode); if (left.attack) attacks++;
    if (left.route) routes++;
    reply = left.route ? { id: left.route.id, next: { x: 2.3, y: 2 }, reached: false } : null;
    trace.push({ tick, ownSound, intent: left, receiptA: a.snapshot().capture, receiptB: b.snapshot().capture });
  }
  for (const mode of ['sleep', 'listen', 'investigate', 'search']) assert.ok(modes.has(mode), `Exercise ${mode}`);
  if (scenario === 'external') { assert.ok(modes.has('hunt') && attacks > 0); assert.equal(ownSoundTicks, 0); }
  else { assert.equal(modes.has('hunt'), false); assert.equal(attacks, 0); assert.equal(ownSoundTicks, 8); }
  assert.ok(routes > 0 && receiptDifferences > 0 && positiveDifferences > 0);
  return { seed, scenario, ticks: HONESTY.ticks, modes: [...modes].sort(), routes, attacks, receiptDifferences, positiveDifferences, ownSoundTicks,
    finalBrainHash: createHash('sha256').update(JSON.stringify(a.snapshot().brain)).digest('hex'), trace };
}

export function honestyBoundaryCases() {
  const rejected: string[] = [], frame = earFrame(0);
  let accessorReads = 0;
  const cases: [string, () => unknown][] = [
    ['player-position', () => new BlindMonster(home, 7).update({ ...frame, player: { x: 10, y: -10 } })],
    ['source-label', () => parseEarFrame({ ...frame, sourceId: 'player' })],
    ['source-distance', () => parseEarFrame({ ...frame, distance: 1 })],
    ['attribution', () => parseEarFrame({ ...frame, attribution: new Float32Array(42) })],
    ['pose-player-reference', () => parsePose({ ...home, player: { x: 10, y: -10 } })],
    ['home-extra-field', () => new BlindMonster({ ...home, player: { x: 1, y: 2 } } as typeof home, 7)],
    ['frame-accessor', () => parseEarFrame({ ...frame, get pose() { accessorReads++; return home; } })],
    ['symbol-channel', () => parseEarFrame({ ...frame, [Symbol('player')]: { x: 10, y: -10 } })],
    ['callback-route', () => parseRouteReply({ id: 1, next: null, reached: false, locate: () => ({ x: 1, y: 2 }) })],
    ['route-point-extra', () => parseRouteReply({ id: 1, next: { x: 1, y: 2, player: true }, reached: false })],
    ['route-accessor', () => parseRouteReply({ id: 1, get next() { accessorReads++; return null; }, reached: false })],
    ['own-sound-object', () => new BlindMonster(home, 7).update(frame, null, { player: true } as unknown as boolean)],
    ['shared-ear-storage', () => parseEarFrame({ ...frame, left: new Float32Array(new SharedArrayBuffer(56)) })],
    ['ear-method-override', () => { const left = new Float32Array(14); Object.defineProperty(left, 'slice', { value: () => frame.left }); return parseEarFrame({ ...frame, left }); }],
    ['checkpoint-extra', () => BlindMonster.restore({ ...new BlindMonster(home, 7).snapshot(), player: { x: 1, y: 2 } })],
  ];
  for (const [name, invoke] of cases) { assert.throws(invoke, Error, name); rejected.push(name); }
  assert.equal(accessorReads, 0);
  const owned = parseEarFrame(frame), before = [...owned.left];
  frame.left.fill(123); frame.pose.x = 123;
  assert.deepEqual([...owned.left], before); assert.equal(owned.pose.x, 2);
  return { rejected, accessorReads, copiedSamplesAndPose: true };
}
