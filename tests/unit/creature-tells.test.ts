import { expect, it } from 'vitest';
import { creaturePosture } from '../../src/game/creature-tells';
import { MonsterBody, type MonsterBodySnapshot } from '../../src/world/encounter';
import { ACOUSTICS } from '../../src/acoustics/config';

function snapshot(): MonsterBodySnapshot {
  const width = 40, height = 40, map = { width, height, cellSizeMeters: ACOUSTICS.cellSize, materials: Array<number>(width * height).fill(0), walkable: Array<boolean>(width * height).fill(true) };
  return structuredClone(new MonsterBody(map, { home: { x: 1.5, y: 1.5, heading: 0 }, seed: 1 }, new Uint8Array(width * height)).snapshot());
}
function as(mode: MonsterBodySnapshot['state']['mode'], patch: (s: MonsterBodySnapshot) => void = () => undefined) {
  const s = snapshot(); s.state.mode = mode; s.listener.brain.mode = mode; s.state.step = 1400; patch(s); return creaturePosture(s);
}

it('gives every behaviour a distinct posture, with listening pauses and search holds read as listening', () => {
  expect(as('sleep').posture).toBe('curled');
  expect(as('listen').posture).toBe('listening');
  expect(as('investigate').posture).toBe('stalking');
  expect(as('investigate', (s) => { s.listener.brain.pauseUntil = 1600; }).posture).toBe('listening');
  expect(as('investigate', (s) => { s.listener.brain.arrivedAt = 1400; }).posture).toBe('listening');
  expect(as('search', (s) => { s.listener.brain.search = { probes: [{ x: 1, y: 1 }], index: 0, phase: 'walk', phaseStep: 1400, holdHeading: 0 }; }).posture).toBe('searching');
  expect(as('return').posture).toBe('returning');
  expect(as('hunt').posture).toBe('hunting');
});

it('shows the attack tell only during the hunt’s warning interval', () => {
  expect(as('hunt', (s) => { s.listener.brain.modeStep = 1400 - 280; }).attackTell).toBe(true);
  expect(as('hunt', (s) => { s.listener.brain.modeStep = 1400 - 294; }).attackTell).toBe(false);
  expect(as('investigate', (s) => { s.listener.brain.modeStep = 1400; }).attackTell).toBe(false);
});
