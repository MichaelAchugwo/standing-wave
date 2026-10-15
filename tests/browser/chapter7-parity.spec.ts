import { test, expect } from '@playwright/test';
import type { checkChapter7 } from '../../tools/acoustic-lab/chapter7';

for (const backend of ['webgpu', 'webgl2'] as const) test(`chapter seven door, glass, bell, creature and complete-world restore match CPU on ${backend}`, async ({ page }, info) => {
  test.setTimeout(420000);
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/nested/standing-wave/bench.html');
  const result = await page.evaluate((backend) => (window as unknown as { acousticLab: { checkChapter7: typeof checkChapter7 } }).acousticLab.checkChapter7(backend), backend);
  await info.attach(`chapter-seven-${backend}`, { body: JSON.stringify(result), contentType: 'application/json' });
  expect(result.passed).toBe(true); expect(errors).toEqual([]);
  expect(result.steps).toBe(14000); expect(result.samples).toBe(98000); expect(result.attributionSamples).toBe(294000);
  expect(result.fieldSteps).toEqual([1400, 1400, 1568, 7168, 7168, 7588, 7588, 11634, 12796, 12796, 14000]);
  expect(result.restores.map((r) => r.step)).toEqual([1400, 7168, 7588, 12796]);
  expect(result.final.doors.doors[0]!.openedAt).toBe(1566);
  expect(result.final.glass.panes[0]!.brokenAt).not.toBeNull();
  expect(result.restores.map((r) => r.glassBroken)).toEqual([false, false, false, true]);
  expect(result.final.bell.placed).toEqual({ x: 102, y: 67, step: 7154 });
});
