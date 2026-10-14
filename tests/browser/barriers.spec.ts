import { test, expect } from '@playwright/test';
import type { checkBarrierVariants } from '../../tools/acoustic-lab/barrier-variants';

for (const backend of ['webgpu', 'webgl2'] as const) test(`live glass and barrier edits preserve every ${backend} representation`, async ({ page }, testInfo) => {
  test.setTimeout(180000);
  const errors: string[] = []; page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/nested/standing-wave/bench.html');
  const report = await page.evaluate((backend) => (window as unknown as { acousticLab: { checkBarrierVariants: typeof checkBarrierVariants } }).acousticLab.checkBarrierVariants(backend), backend);
  await testInfo.attach(`barrier-variants-${backend}`, { body: JSON.stringify(report), contentType: 'application/json' });
  expect(report.results).toHaveLength(backend === 'webgpu' ? 4 : 12); expect(report.passed).toBe(true); expect(errors).toEqual([]);
  for (const result of report.results) {
    expect(result.preserved).toBe(true); expect(result.glass.events).toHaveLength(1);
    expect(result.glass.restoreSteps).toEqual([70, 700]); expect(result.glass.finalX).toBeGreaterThan(1.875);
  }
});
