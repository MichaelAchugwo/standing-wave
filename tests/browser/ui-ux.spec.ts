import { test, expect } from '@playwright/test';
import { PROGRESS_KEY } from '../../src/game/progress';

test.describe('UI/UX upgrade: sanctuary presentation, state chrome, and responsive ergonomics', () => {
  test('title screen establishes clear CTA hierarchy, readiness card, and architectural layers', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?backend=webgl2');
    await expect(page.locator('html')).toHaveAttribute('data-state', 'ready');

    // Architectural layers and readiness card are present
    await expect(page.locator('.architecture .arch .bell-silhouette')).toHaveCount(1);
    await expect(page.locator('.readiness-card')).toBeVisible();

    // Without saved progress, #begin is visible and #continue is hidden
    const begin = page.locator('#begin');
    const resume = page.locator('#continue');
    await expect(begin).toBeVisible();
    await expect(resume).toBeHidden();

    // When progress exists, #continue becomes the primary gold-accented CTA and #begin is secondary
    await page.evaluate((key) => {
      localStorage.setItem(
        key,
        JSON.stringify({ version: 1, checkpointChapter: 3, completedChapters: [1, 2] }),
      );
      window.dispatchEvent(new Event('storage'));
    }, PROGRESS_KEY);
    await expect(resume).toBeVisible();

    const styles = await page.evaluate(() => {
      const continueStyle = getComputedStyle(document.getElementById('continue')!);
      const beginStyle = getComputedStyle(document.getElementById('begin')!);
      return {
        continueBorder: continueStyle.borderColor,
        beginBorder: beginStyle.borderColor,
        checkHeight: document.getElementById('check')!.getBoundingClientRect().height,
        continueHeight: document.getElementById('continue')!.getBoundingClientRect().height,
      };
    });
    expect(styles.continueBorder).not.toBe(styles.beginBorder);
    expect(styles.continueHeight).toBeGreaterThanOrEqual(48);
    expect(styles.checkHeight).toBeGreaterThanOrEqual(44);
  });

  test('room-chrome synchronizes semantic states, inventory badges, throw aiming, and dev tools', async ({ page }) => {
    test.setTimeout(60000);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/room.html?chapter=2&backend=webgl2');

    // Briefing state with chapter story inscription before entering the room
    await expect(page.locator('body')).toHaveAttribute('data-room-state', 'briefing');
    await expect(page.locator('body')).toHaveAttribute('data-has-story', 'true');
    await expect(page.locator('.room-briefing')).toBeVisible();

    // Navigate to default room where player starts carrying a stone
    await page.goto('/room.html?backend=webgl2');
    await expect(page.locator('body')).toHaveAttribute('data-room-state', 'briefing');
    await expect(page.locator('#inventory')).toHaveAttribute('data-kind', 'stone');
    await expect(page.locator('#lab-toggle')).toHaveAttribute('aria-expanded', 'false');

    // Toggle developer diagnostics drawer
    await page.locator('#lab-toggle').click();
    await expect(page.locator('body')).toHaveAttribute('data-lab-open', 'true');
    await expect(page.locator('#lab-toggle')).toHaveAttribute('aria-expanded', 'true');
    await page.locator('#lab-toggle').click();
    await expect(page.locator('body')).toHaveAttribute('data-lab-open', 'false');
    await expect(page.locator('#lab-toggle')).toHaveAttribute('aria-expanded', 'false');

    // Start room -> running state, briefing card collapses
    await page.locator('#start').click();
    await expect(page.locator('#status')).toContainText('Room running');
    await expect(page.locator('body')).toHaveAttribute('data-room-state', 'running');
    await expect(page.locator('.room-briefing')).toBeHidden();

    // Pause -> paused state
    await page.locator('#pause').click();
    await expect(page.locator('body')).toHaveAttribute('data-room-state', 'paused');

    // Resume -> running state
    await page.locator('#pause').click();
    await expect(page.locator('body')).toHaveAttribute('data-room-state', 'running');

    // Hold Q to aim throw -> #throw[data-aiming="true"], then release -> empty-handed inventory
    await page.keyboard.down('KeyQ');
    await expect(page.locator('#throw')).toHaveAttribute('data-aiming', 'true');
    await page.keyboard.up('KeyQ');
    await expect(page.locator('#throw')).toHaveAttribute('data-aiming', 'false');
    await expect(page.locator('#inventory')).toHaveAttribute('data-kind', 'empty');
  });

  test('4-row control deck, HUD bar, and settings drawers fit desktop and phone viewports without overlap', async ({ page }) => {
    test.setTimeout(60000);
    await page.goto('/room.html?chapter=2&backend=webgl2');
    await page.locator('#start').click();
    await expect(page.locator('#status')).toContainText('Room running');
    await page.locator('#pause').click();
    await expect(page.locator('body')).toHaveAttribute('data-room-state', 'paused');

    const viewports = [
      { width: 1280, height: 800 },
      { width: 390, height: 844 },
      { width: 390, height: 695 },
      { width: 844, height: 390 },
      { width: 755, height: 298 },
      { width: 640, height: 280 },
    ];

    for (const vp of viewports) {
      await page.setViewportSize(vp);
      await page.evaluate(() => scrollTo(0, 0));
      const metrics = await page.evaluate(() => {
        const controls = [...document.querySelectorAll('.controls button, #pitch')].map((el) => {
          const r = el.getBoundingClientRect();
          return {
            id: el.id || el.getAttribute('data-held') || el.getAttribute('aria-label') || '',
            x: r.x,
            y: r.y,
            width: r.width,
            height: r.height,
            right: r.right,
            bottom: r.bottom,
          };
        });
        const stage = document.getElementById('stage')!.getBoundingClientRect();
        const pause = document.getElementById('pause')!.getBoundingClientRect();
        const restart = document.getElementById('restart')!.getBoundingClientRect();
        return {
          overflowX: document.documentElement.scrollWidth > window.innerWidth,
          controls,
          stage: { y: stage.y, bottom: stage.bottom, width: stage.width, height: stage.height },
          pause: { width: pause.width, height: pause.height, bottom: pause.bottom },
          restart: { width: restart.width, height: restart.height, bottom: restart.bottom },
        };
      });

      expect(metrics.overflowX, `overflow at ${vp.width}x${vp.height}`).toBe(false);
      expect(metrics.controls).toHaveLength(13);
      expect(metrics.pause.width).toBeGreaterThanOrEqual(44);
      expect(metrics.pause.height).toBeGreaterThanOrEqual(44);
      expect(metrics.restart.width).toBeGreaterThanOrEqual(44);
      expect(metrics.restart.height).toBeGreaterThanOrEqual(44);

      for (const [i, c] of metrics.controls.entries()) {
        expect(c.width, `${c.id} width at ${vp.width}x${vp.height}`).toBeGreaterThanOrEqual(44);
        expect(c.height, `${c.id} height at ${vp.width}x${vp.height}`).toBeGreaterThanOrEqual(44);
        expect(c.x, `${c.id} x at ${vp.width}x${vp.height}`).toBeGreaterThanOrEqual(0);
        expect(c.y, `${c.id} y at ${vp.width}x${vp.height}`).toBeGreaterThanOrEqual(0);
        expect(c.right, `${c.id} right at ${vp.width}x${vp.height}`).toBeLessThanOrEqual(vp.width);
        expect(c.bottom, `${c.id} bottom at ${vp.width}x${vp.height}`).toBeLessThanOrEqual(vp.height);
        for (const other of metrics.controls.slice(i + 1)) {
          const disjoint =
            c.right <= other.x + 0.5 ||
            other.right <= c.x + 0.5 ||
            c.bottom <= other.y + 0.5 ||
            other.bottom <= c.y + 0.5;
          expect(disjoint, `${c.id} overlaps ${other.id} at ${vp.width}x${vp.height}`).toBe(true);
        }
      }
    }
  });
});
