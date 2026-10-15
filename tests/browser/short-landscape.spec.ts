import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 755, height: 298 }, isMobile: true, hasTouch: true });
test('all game controls fit the real-phone short landscape viewport', async ({ page }, info) => {
  test.setTimeout(60000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/nested/standing-wave/room.html?backend=webgl2');
  await page.locator('#start').tap(); await expect(page.locator('#status')).toContainText('Room running');
  await page.locator('#pause').tap(); await expect(page.locator('#status')).toContainText('Paused');
  const layouts = [];
  for (const viewport of [{ width: 755, height: 298 }, { width: 640, height: 280 }, { width: 844, height: 390 }, { width: 390, height: 699 }]) {
    await page.setViewportSize(viewport); await page.evaluate(() => scrollTo(0, 0));
    const layout = await page.evaluate(() => ({ width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth,
      controls: [...document.querySelectorAll('.controls button, #pitch')].map((element) => {
        const r = element.getBoundingClientRect(); return { label: element.getAttribute('aria-label') ?? element.textContent, x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom };
      }),
    }));
    layouts.push(layout); expect(layout.scrollWidth).toBeLessThanOrEqual(viewport.width);
    expect(layout.controls).toHaveLength(11);
    for (const [i, control] of layout.controls.entries()) {
      expect(control.width, control.label ?? '').toBeGreaterThanOrEqual(44); expect(control.height, control.label ?? '').toBeGreaterThanOrEqual(44);
      expect(control.x).toBeGreaterThanOrEqual(0); expect(control.y).toBeGreaterThanOrEqual(0);
      expect(control.right).toBeLessThanOrEqual(viewport.width); expect(control.bottom).toBeLessThanOrEqual(viewport.height);
      for (const other of layout.controls.slice(i + 1)) expect(control.right <= other.x || other.right <= control.x || control.bottom <= other.y || other.bottom <= control.y, `${control.label} overlaps ${other.label}`).toBe(true);
    }
    await page.screenshot({ path: `docs/shots/short-landscape-${viewport.width}x${viewport.height}-20261015.png` });
  }
  await info.attach('physical-viewport-regression', { body: JSON.stringify(layouts), contentType: 'application/json' });
  expect(errors).toEqual([]);
});
