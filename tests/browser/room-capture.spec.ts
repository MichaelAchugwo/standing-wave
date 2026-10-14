import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 960, height: 720 }, video: { mode: 'on', size: { width: 960, height: 720 } } });
test('ordinary room exit and short gameplay capture', async ({ page, baseURL }, testInfo) => {
  const consoleErrors: string[] = [], crossOriginRequests: string[] = [], failedRequests: string[] = [];
  page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  page.on('pageerror', (error) => consoleErrors.push(error.message));
  page.on('request', (request) => { if (new URL(request.url()).origin !== new URL(baseURL!).origin) crossOriginRequests.push(request.url()); });
  page.on('requestfailed', (request) => failedRequests.push(request.url()));
  page.on('response', (response) => { if (response.status() >= 400) failedRequests.push(response.url()); });
  await page.goto('/nested/standing-wave/room.html');
  await page.locator('#backend').selectOption('webgl2'); await page.locator('#start').click();
  await expect(page.locator('#status')).toContainText('Room running');
  await page.locator('#clap').click(); await page.waitForTimeout(180);
  await page.screenshot({ path: 'docs/shots/room-clap-20261014.png' });
  await page.keyboard.down('h'); await page.waitForTimeout(800); await page.keyboard.up('h');
  await page.locator('#throw').click(); await page.waitForTimeout(700);
  await page.keyboard.down('d'); await page.keyboard.down('Space');
  await expect.poll(() => page.evaluate(() => (window as unknown as { roomPrototype: { snapshot(): { player: { x: number } } } }).roomPrototype.snapshot().player.x)).toBeGreaterThan(5.9);
  await page.keyboard.up('d'); await page.keyboard.up('Space'); await page.keyboard.press('e');
  await expect(page.locator('#status')).toContainText('You found the way out');
  await page.waitForTimeout(500);
  await testInfo.attach('browser-audit', { body: JSON.stringify({ consoleErrors, crossOriginRequests, failedRequests, browser: page.context().browser()?.version(), audioOutput: testInfo.config.metadata.audioOutput }), contentType: 'application/json' });
  expect(consoleErrors).toEqual([]); expect(crossOriginRequests).toEqual([]); expect(failedRequests).toEqual([]);
  const video = page.video()!; await page.close();
  await video.saveAs('docs/shots/listening-room-20261014.webm');
  await testInfo.attach('room-capture-scope', { body: 'Desktop Chrome / SwiftShader; ordinary controls and exit; video has no audio track. Not a phone or performance acceptance capture.', contentType: 'text/plain' });
});
