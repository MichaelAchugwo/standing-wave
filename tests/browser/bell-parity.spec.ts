import { test, expect } from '@playwright/test';
import type { checkBellRoom } from '../../tools/acoustic-lab/bell-room';

for (const backend of ['webgpu', 'webgl2'] as const) test(`bell room and door checkpoints match CPU on ${backend}`, async ({ page }, info) => {
  test.setTimeout(180000);
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/nested/standing-wave/bench.html');
  const result = await page.evaluate((backend) => (window as unknown as { acousticLab: { checkBellRoom: typeof checkBellRoom } }).acousticLab.checkBellRoom(backend), backend);
  await info.attach(`bell-${backend}`, { body: JSON.stringify(result), contentType: 'application/json' });
  expect(result.passed).toBe(true); expect(errors).toEqual([]); expect(result.steps).toBe(6720); expect(result.samples).toBe(26880);
  expect(result.openings[0]!.triggerStep).toBe(2480); expect(result.openings[0]!.commitStep).toBe(2492);
});
