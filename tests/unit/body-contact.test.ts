import { expect, it } from 'vitest';
import { circleAxis } from '../../src/world/collision';

it('does not deepen checkpoint-tolerated overlap and still permits retreat', () => {
  const other = { x: 1, y: 1, radius: 0.42 };
  for (const axis of ['x', 'y'] as const) for (const side of [-1, 1]) {
    for (const offset of [0, 0.3, 0.5999]) {
      const cross = axis === 'x' ? 'y' : 'x';
      const reach = 0.6 - 5e-10;
      const p = { ...other, [axis]: 1 + side * Math.sqrt(reach * reach - offset * offset), [cross]: 1 + offset };
      expect(circleAxis(p, -side * 0.01, axis, 0.18, other)).toBe(p[axis]);
      expect(circleAxis(p, side * 0.01, axis, 0.18, other)).toBe(p[axis] + side * 0.01);
    }
  }
});

it('clamps attempted crossings at contact and allows tangential sliding and retreat', () => {
  const other = { x: 1, y: 0, radius: 0.42 }, p = { x: 0, y: 0 };
  p.x = circleAxis(p, 3, 'x', 0.18, other);
  expect(p.x).toBeCloseTo(0.4, 14);
  p.y = circleAxis(p, 0.1, 'y', 0.18, other);
  expect(p.y).toBe(0.1);
  expect(circleAxis(p, -0.2, 'x', 0.18, other)).toBeCloseTo(0.2, 14);
  expect(circleAxis({ x: 2, y: 0 }, -3, 'x', 0.18, other)).toBeCloseTo(1.6, 14);
});

it('alternating physical substeps cannot let opposing bodies cross or overlap', () => {
  for (let angle = 0; angle < Math.PI * 2; angle += 0.1) {
    const a = { x: 0, y: 0, radius: 0.18 }, b = { x: Math.cos(angle) * 2, y: Math.sin(angle) * 2, radius: 0.42 };
    for (let step = 0; step < 1000; step++) {
      const ax = b.x - a.x, ay = b.y - a.y, distance = Math.hypot(ax, ay);
      b.x = circleAxis(b, -ax / distance * 2.6 / 840, 'x', b.radius, a);
      b.y = circleAxis(b, -ay / distance * 2.6 / 840, 'y', b.radius, a);
      a.x = circleAxis(a, ax / distance * 3.4 / 840, 'x', a.radius, b);
      a.y = circleAxis(a, ay / distance * 3.4 / 840, 'y', a.radius, b);
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(0.6 - 1e-12);
    }
  }
});
