import { test, expect } from '@playwright/test';
import type { checkChapter4 } from '../../tools/acoustic-lab/chapter4';

for (const backend of ['webgpu', 'webgl2'] as const) test(`chapter four independent worlds and restores match CPU on ${backend}`, async ({ page }, info) => {
  test.setTimeout(420000);
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/nested/standing-wave/bench.html');
  const result = await page.evaluate((backend) => (window as unknown as { acousticLab: { checkChapter4: typeof checkChapter4 } }).acousticLab.checkChapter4(backend), backend);
  await info.attach(`chapter-four-${backend}`, { body: JSON.stringify(result), contentType: 'application/json' });
  expect(result.passed).toBe(true); expect(errors).toEqual([]);
  expect(result.steps).toBe(22400); expect(result.samples).toBe(112000); expect(result.attributionSamples).toBe(336000);
  expect(result.restores.map((r) => r.step)).toEqual([392, 1680, 9814, 18494]);
  expect(result.restores[0]).toMatchObject({ mode: 'listen', hum: true, pulses: ['listen'], completed: false });
});
