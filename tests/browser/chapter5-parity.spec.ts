import { test, expect } from '@playwright/test';
import type { checkChapter5 } from '../../tools/acoustic-lab/chapter5';

for (const backend of ['webgpu', 'webgl2'] as const) test(`chapter five independent worlds and restores match CPU on ${backend}`, async ({ page }, info) => {
  test.setTimeout(420000);
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/nested/standing-wave/bench.html');
  const result = await page.evaluate((backend) => (window as unknown as { acousticLab: { checkChapter5: typeof checkChapter5 } }).acousticLab.checkChapter5(backend), backend);
  await info.attach(`chapter-five-${backend}`, { body: JSON.stringify(result), contentType: 'application/json' });
  expect(result.passed).toBe(true); expect(errors).toEqual([]);
  expect(result.steps).toBe(6720); expect(result.samples).toBe(33600); expect(result.attributionSamples).toBe(100800);
  expect(result.restores.map((r) => r.step)).toEqual([392, 1680, 3514, 6314]);
  expect(result.restores[0]).toMatchObject({ mode: 'listen', hum: false, pulses: ['listen'], completed: false });
});
