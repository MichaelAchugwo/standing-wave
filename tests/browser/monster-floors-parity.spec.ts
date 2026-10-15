import { test, expect } from '@playwright/test';
import type { checkMonsterFloors } from '../../tools/acoustic-lab/monster-floors';

for (const backend of ['webgpu', 'webgl2'] as const) test(`monster surface sources and active-foot restores match CPU on ${backend}`, async ({ page }, info) => {
  test.setTimeout(120000);
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/nested/standing-wave/bench.html');
  const result = await page.evaluate((backend) => (window as unknown as { acousticLab: { checkMonsterFloors: typeof checkMonsterFloors } }).acousticLab.checkMonsterFloors(backend), backend);
  await info.attach(`monster-floors-${backend}`, { body: JSON.stringify(result), contentType: 'application/json' });
  expect(result.passed).toBe(true); expect(errors).toEqual([]);
  expect(result.cases.map((c) => c.surface)).toEqual([0, 2, 3, 5]);
  for (const entry of result.cases) {
    expect(entry.restores).toEqual([14, 70]); expect(entry.steps).toBe(280);
    expect(entry.samples).toBe(1400); expect(entry.attributionSamples).toBe(4200);
    expect(entry.strikeExercised && entry.crossedSurface && entry.decisionsAgree).toBe(true);
  }
});
