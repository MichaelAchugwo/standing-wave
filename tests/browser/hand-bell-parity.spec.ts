import { test, expect } from '@playwright/test';
import type { checkHandBell } from '../../tools/acoustic-lab/hand-bell';

for (const backend of ['webgpu', 'webgl2'] as const) test(`compact hand bell preserves ringing and restored fields on ${backend}`, async ({ page }, info) => {
  test.setTimeout(180000);
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/nested/standing-wave/bench.html');
  const result = await page.evaluate((backend) => (window as unknown as { acousticLab: { checkHandBell: typeof checkHandBell } }).acousticLab.checkHandBell(backend), backend);
  await info.attach(`hand-bell-${backend}`, { body: JSON.stringify(result), contentType: 'application/json' });
  expect(result.passed).toBe(true); expect(errors).toEqual([]);
  expect(result.steps).toBe(5292); expect(result.samples).toBe(21168); expect(result.attributionSamples).toBe(63504);
  expect(result.restores).toEqual([252, 2520]); expect(result.sourceCounts).toEqual([252, 151, 252]);
});

for (const backend of ['webgpu', 'webgl2'] as const) test(`hand bell insertion preserves an active mixed field on ${backend}`, async ({ page }, info) => {
  test.setTimeout(180000);
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/nested/standing-wave/bench.html');
  const result = await page.evaluate((backend) => (window as unknown as { acousticLab: { checkHandBell: typeof checkHandBell } }).acousticLab.checkHandBell(backend, true), backend);
  await info.attach(`insert-hand-bell-${backend}`, { body: JSON.stringify(result), contentType: 'application/json' });
  expect(result.passed).toBe(true); expect(errors).toEqual([]);
  expect(result.steps).toBe(5432); expect(result.samples).toBe(21728); expect(result.attributionSamples).toBe(65184);
  expect(result.restores).toEqual([392, 2660]); expect(result.sourceCounts).toEqual([252, 151, 252]);
  expect(result.insertion?.step).toBe(140); expect(result.insertion?.changedCells).toBe(25);
  expect(result.insertionBusyRejected).toBe(true);
  expect(result.insertion?.pressureBefore.every((v) => Number.isFinite(v) && v !== 0)).toBe(true);
});
