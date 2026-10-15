import { expect, it } from 'vitest';
import { CAMERA, frameCamera } from '../../src/game/phone-camera';

it('keeps small rooms whole and zooms large halls to a readable, capped scale', () => {
  // Chapter-one sized room (7.5 x 5 m): no zoom.
  expect(frameCamera({ width: 7.5, height: 5 }, { x: 3, y: 2 }).zoom).toBe(1);
  // Echo chapel field (20 x 17.5 m): about 9 m visible, capped.
  const chapel = frameCamera({ width: 20, height: 17.5 }, { x: 10, y: 8 });
  expect(chapel.zoom).toBeCloseTo(20 / CAMERA.visible, 9); expect(chapel.zoom).toBeLessThanOrEqual(CAMERA.maxZoom);
  expect(frameCamera({ width: 55, height: 45 }, { x: 10, y: 8 }).zoom).toBe(CAMERA.maxZoom);
});
it('centres on the player but never shows outside the level', () => {
  const world = { width: 20, height: 17.5 }, middle = frameCamera(world, { x: 10, y: 8 });
  expect(middle.left + world.width / middle.zoom / 2).toBeCloseTo(10, 9); expect(middle.top + world.height / middle.zoom / 2).toBeCloseTo(8, 9);
  const corner = frameCamera(world, { x: 0.5, y: 17 });
  expect(corner.left).toBe(0); expect(corner.top + world.height / corner.zoom).toBeCloseTo(world.height, 9);
});
it('follows smoothly from the previous centre', () => {
  const world = { width: 20, height: 17.5 }, step = frameCamera(world, { x: 12, y: 8 }, { x: 10, y: 8 });
  expect(step.centre.x).toBeCloseTo(10 + 2 * CAMERA.follow, 9); expect(step.centre.y).toBeCloseTo(8, 9);
});
it('frames the playable area rather than the silent outer margin', () => {
  // Chapel field 20 x 17.5 m with a 2.5 m halo; playable bounds 2.6-17.4 by 2.6-14.9 m.
  const world = { width: 20, height: 17.5 }, bounds = { left: 2, top: 2, right: 18, bottom: 15.5 };
  const corner = frameCamera(world, { x: 3, y: 15 }, undefined, bounds), viewW = world.width / corner.zoom, viewH = world.height / corner.zoom;
  expect(corner.zoom).toBeCloseTo(16 / CAMERA.visible, 9);
  expect(corner.left).toBeCloseTo(2, 9); expect(corner.top + viewH).toBeCloseTo(15.5, 9); expect(viewW).toBeLessThan(16);
});
