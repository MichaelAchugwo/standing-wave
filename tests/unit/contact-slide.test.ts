import { expect, it } from 'vitest';
import { loadChapter } from '../../src/game/campaign';
import { loadChapterDraft } from '../../src/game/chapter-drafts';
import { PLAYER, PlayerSimulation } from '../../src/game/player';
import { AcousticTicks } from '../../src/acoustics/tick';
import { normalizeMovement } from '../../src/core/commands';
import { circleAxis } from '../../src/world/collision';
import { CONTACT_TOLERANCE, MonsterBody, MONSTER_BODY } from '../../src/world/encounter';

const cs = 5 / 64, reach = PLAYER.radius + MONSTER_BODY.radius, chapel = loadChapterDraft(5);

/** A chapel creature restored at a pose with a fixed velocity, ready to step. */
function body(pose: { x: number; y: number }, velocity: { x: number; y: number }) {
  const snapshot = new MonsterBody(chapel.map, chapel.monster!, chapel.floors).snapshot();
  return MonsterBody.restore({ ...snapshot, state: { ...snapshot.state, pose: { ...snapshot.state.pose, ...pose }, velocity } }, chapel.map, chapel.monster!, chapel.floors);
}
const gap = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y) - reach;

// Traced in the chapel: a runner leaning on the creature's back. Its route home led
// one cell east, a step pointing slightly into the player on both axes, and
// axis-by-axis blocking froze it there for the whole return.
const pinned = { x: 69.5 * cs, y: 85.19 * cs }, along = Math.hypot(1, 7.61);
const leaning = { x: pinned.x + reach / along, y: pinned.y + reach * 7.61 / along };

it('slides along a touching player instead of freezing, and stays in contact', () => {
  const step = body(pinned, { x: 1.051, y: 0.326 }).prepare().step;
  let pose = pinned;
  for (let substep = 0; substep < 14; substep++) {
    pose = step(leaning).solid;
    expect(Math.abs(gap(pose, leaning))).toBeLessThan(1e-9);
  }
  // About 1.7 cm along the contact in one tick, mostly east, as its route asked.
  expect(pose.x - pinned.x).toBeGreaterThan(0.015);
});

it('moves straight when its step leads away from a touching player', () => {
  const step = body(pinned, { x: 0, y: -1.1 }).prepare().step;
  let pose = pinned;
  for (let substep = 0; substep < 14; substep++) pose = step(leaning).solid;
  expect(pose.x).toBe(pinned.x); expect(pinned.y - pose.y).toBeCloseTo(1.1 / 60, 9);
});

it('still closes on a player sneaking straight away, so every tick ends in contact', () => {
  // Hunting at 2.6 m/s toward the player's position at the start of each tick;
  // the player flees at sneak speed (0.77 mm per substep) along the same line.
  const a = 20 * Math.PI / 180, n = { x: Math.cos(a), y: Math.sin(a) }, flee = { x: n.x * PLAYER.sneak / 840, y: n.y * PLAYER.sneak / 840 };
  let pose = { x: 5.46875 - n.x * 0.6, y: 8.4375 - n.y * 0.6 }, player = { x: pose.x + n.x * reach, y: pose.y + n.y * reach };
  for (let tick = 0; tick < 12; tick++) {
    const d = { x: player.x - pose.x, y: player.y - pose.y }, l = Math.hypot(d.x, d.y), step = body(pose, { x: d.x / l * 2.6, y: d.y / l * 2.6 }).prepare().step;
    for (let k = 0; k < 14; k++) {
      const solid = step(player).solid; pose = { x: solid.x, y: solid.y };
      const x = circleAxis(player, flee.x, 'x', PLAYER.radius, { ...pose, radius: MONSTER_BODY.radius });
      player = { x, y: circleAxis({ x, y: player.y }, flee.y, 'y', PLAYER.radius, { ...pose, radius: MONSTER_BODY.radius }) };
    }
    expect(gap(pose, player)).toBeLessThanOrEqual(CONTACT_TOLERANCE);
  }
});

it('keeps a creature pressing into a still player at an angle in contact at every tick end', () => {
  // Its waypoint lies 32 degrees off the line to the player, against the corridor wall and in the open.
  for (const centre of [pinned, { x: 5.46875, y: 9.0625 }]) {
    const theta = 97.5 * Math.PI / 180, psi = theta + 32 * Math.PI / 180;
    let pose = { x: centre.x - Math.cos(theta) * 0.02, y: centre.y - Math.sin(theta) * 0.02 };
    const player = { x: centre.x + Math.cos(theta) * reach, y: centre.y + Math.sin(theta) * reach }, waypoint = { x: pose.x + Math.cos(psi) * 2, y: pose.y + Math.sin(psi) * 2 };
    for (let tick = 0; tick < 12; tick++) {
      const d = { x: waypoint.x - pose.x, y: waypoint.y - pose.y }, l = Math.hypot(d.x, d.y), step = body(pose, { x: d.x / l * 2.6, y: d.y / l * 2.6 }).prepare().step;
      for (let k = 0; k < 14; k++) { const solid = step(player).solid; pose = { x: solid.x, y: solid.y }; }
      expect(gap(pose, player)).toBeLessThanOrEqual(CONTACT_TOLERANCE);
    }
  }
});

it('never slides off its own route grid while hunting into a still player beside a wall', async () => {
  // Chapter 3: an earlier slide carried the body into the cut-off inner corner of
  // a turn, where routes cannot begin, and the next route request ended the run.
  const c = loadChapter(3), P = { x: 6.2424, y: 4.7050 }, block = (t: number) => ({ firstStep: t * 14 + 1, count: 14, sensorCount: 5, pressure: new Float32Array(70), attribution: { components: 3 as const, pressure: new Float32Array(210) } });
  const warm = new MonsterBody(c.map, c.monster!, c.floors);
  for (let t = 0; t < 2; t++) { const p = warm.prepare(); for (let k = 0; k < 14; k++) p.step({ x: 0.5, y: 0.5 }); p.finish(block(t)); }
  const s0 = warm.snapshot(), brain = { ...s0.listener.brain, mode: 'hunt', modeStep: 28, lastHeard: 28, alert: 3, alertStep: 28, legStep: 28, memory: { x: P.x, y: P.y, uncertainty: 0.2, heardStep: 28 } };
  const monster = MonsterBody.restore({ ...s0, state: { ...s0.state, mode: 'hunt', pose: { x: 5.4316, y: 4.2271, heading: 0.5 }, headTarget: 0.5, velocity: { x: 0, y: 0 } }, listener: { ...s0.listener, brain } }, c.map, c.monster!, c.floors);
  const player = new PlayerSimulation(c.map, P, c.floors);
  const silent = { stepIndex: 28, advance(steps: readonly unknown[]) { const firstStep = this.stepIndex + 1; this.stepIndex += steps.length; return Promise.resolve({ firstStep, count: steps.length, sensorCount: 1, pressure: new Float32Array(steps.length) }); } };
  const ticks = new AcousticTicks(silent as unknown as ConstructorParameters<typeof AcousticTicks>[0], 1);
  (player as unknown as { state: { step: number } }).state.step = 28;
  let touching = 0;
  for (let t = 2; t < 150; t++) {
    const planned = monster.prepare();
    await player.advance(ticks, [normalizeMovement(0, 0)], undefined, { beforeSubstep: (p) => planned.step(p), completed: () => planned.finish(block(t)) });
    if (gap(monster.snapshot().state.pose, P) <= CONTACT_TOLERANCE) touching++;
  }
  expect(touching).toBeGreaterThan(50);
}, 60000);
