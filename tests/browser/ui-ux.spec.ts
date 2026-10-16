import { test as base, expect } from '@playwright/test';
import type { CDPSession } from '@playwright/test';
import { PROGRESS_KEY } from '../../src/game/progress';
import { strings } from '../../src/ui/strings';

interface GpuDiagnostics {
  browser: string;
  renderer: string;
  drivers: string[];
  processCrashCount: number | null;
}
interface GpuReadiness { session: CDPSession; before: GpuDiagnostics }

async function gpuDiagnostics(session: CDPSession, browser: string): Promise<GpuDiagnostics> {
  const { gpu } = await session.send('SystemInfo.getInfo') as {
    gpu: {
      devices: { vendorString?: string; deviceString?: string; driverVersion?: string }[];
      auxAttributes?: { glRenderer?: string; processCrashCount?: number };
    };
  };
  return {
    browser,
    renderer: [...gpu.devices.flatMap((device) => [device.vendorString, device.deviceString]), gpu.auxAttributes?.glRenderer].filter(Boolean).join(' / '),
    drivers: gpu.devices.map((device) => device.driverVersion ?? 'unavailable'),
    processCrashCount: gpu.auxAttributes?.processCrashCount ?? null,
  };
}

function expectNvidiaWithoutCrashes(diagnostics: GpuDiagnostics): void {
  const evidence = JSON.stringify(diagnostics);
  expect(diagnostics.renderer, evidence).toMatch(/nvidia/i);
  expect(diagnostics.renderer, evidence).not.toMatch(/swiftshader|software|llvmpipe|softpipe|basic render|\bwarp\b/i);
  expect(diagnostics.processCrashCount, evidence).toBe(0);
}

const test = base.extend<{ audit: void }, { gpuReadiness: GpuReadiness | undefined }>({
  gpuReadiness: [async ({ browser }, use, workerInfo) => {
    if (workerInfo.project.name !== 'chrome-colab-hardware') {
      await use(undefined);
      return;
    }
    const session = await browser.newBrowserCDPSession();
    try {
      const before = await gpuDiagnostics(session, browser.version());
      expectNvidiaWithoutCrashes(before);
      await use({ session, before });
    } finally {
      await session.detach();
    }
  }, { scope: 'worker', auto: true }],
  audit: [async ({ page, baseURL, gpuReadiness }, use, testInfo) => {
    const consoleErrors: string[] = [];
    const crossOriginRequests: string[] = [];
    const failedRequests: string[] = [];
    page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
    page.on('pageerror', (error) => { consoleErrors.push(error.message); });
    page.on('request', (request) => {
      if (new URL(request.url()).origin !== new URL(baseURL!).origin) crossOriginRequests.push(request.url());
    });
    page.on('requestfailed', (request) => { failedRequests.push(request.url()); });
    page.on('response', (response) => { if (response.status() >= 400) failedRequests.push(`${response.status()} ${response.url()}`); });
    await use();
    await testInfo.attach('browser-audit', { body: JSON.stringify({ consoleErrors, crossOriginRequests, failedRequests, browser: page.context().browser()?.version(), audioOutput: testInfo.config.metadata.audioOutput }), contentType: 'application/json' });
    if (gpuReadiness) {
      const after = await gpuDiagnostics(gpuReadiness.session, gpuReadiness.before.browser);
      await testInfo.attach('gpu-startup', { body: JSON.stringify({ before: gpuReadiness.before, after }), contentType: 'application/json' });
      expectNvidiaWithoutCrashes(after);
    }
    expect(consoleErrors).toEqual([]);
    expect(crossOriginRequests).toEqual([]);
    expect(failedRequests).toEqual([]);
  }, { auto: true }],
});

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

    await expect.poll(async () => {
      return await page.evaluate(() => {
        const continueStyle = getComputedStyle(document.getElementById('continue')!);
        const beginStyle = getComputedStyle(document.getElementById('begin')!);
        return continueStyle.borderColor !== beginStyle.borderColor;
      });
    }).toBe(true);

    const heights = await page.evaluate(() => ({
      checkHeight: document.getElementById('check')!.getBoundingClientRect().height,
      continueHeight: document.getElementById('continue')!.getBoundingClientRect().height,
    }));
    expect(heights.continueHeight).toBeGreaterThanOrEqual(48);
    expect(heights.checkHeight).toBeGreaterThanOrEqual(44);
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

  test('room-chrome follows the game state for completion, failure and the hand bell', async ({ page }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width: 1280, height: 800 });
    const playerX = () => page.evaluate(() => (window as unknown as { roomPrototype: { snapshot(): { player: { x: number } } } }).roomPrototype.snapshot().player.x);

    // A Resume interrupted by a blur before audio is back still leaves Resume usable.
    await page.goto('/room.html?backend=webgl2');
    await page.locator('#start').click();
    await expect(page.locator('body')).toHaveAttribute('data-room-state', 'running');
    await page.locator('#pause').click();
    await expect(page.locator('body')).toHaveAttribute('data-room-state', 'paused');
    await expect.poll(() => page.evaluate(() => (window as unknown as { roomPrototype: { snapshot(): { inFlight: boolean } } }).roomPrototype.snapshot().inFlight)).toBe(false);
    const resumeStarted = await page.evaluate(() => {
      const pause = document.querySelector<HTMLButtonElement>('#pause')!; pause.click();
      const waiting = pause.disabled; window.dispatchEvent(new Event('blur')); return waiting;
    });
    expect(resumeStarted).toBe(true);
    await expect(page.locator('#status')).toHaveText(strings.roomPaused);
    await expect(page.locator('#pause')).toBeEnabled();
    await page.locator('#pause').click();
    await expect(page.locator('body')).toHaveAttribute('data-room-state', 'running');

    // A room without a next hall still completes; it used to show as paused.
    await page.keyboard.down('d'); await page.keyboard.down('Space');
    await expect.poll(playerX).toBeGreaterThan(5.9);
    await page.keyboard.up('d'); await page.keyboard.up('Space'); await page.keyboard.press('e');
    await expect(page.locator('#status')).toHaveText(strings.exitFoundStatus);
    await expect(page.locator('#next-hall')).toBeHidden();
    await expect(page.locator('body')).toHaveAttribute('data-room-state', 'completed');
    await expect(page.locator('#inventory')).toHaveAttribute('data-kind', 'empty');
    // Leaving the window afterwards keeps the completion message.
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await expect(page.locator('#status')).toHaveText(strings.exitFoundStatus);
    await expect(page.locator('body')).toHaveAttribute('data-room-state', 'completed');

    // A lost graphics context stops the restarted room: the error state, not paused.
    await page.locator('#restart').click();
    await expect(page.locator('body')).toHaveAttribute('data-room-state', 'running');
    await page.evaluate(() => {
      const gl = document.querySelector<HTMLCanvasElement>('#field')!.getContext('webgl2')!;
      const extension = gl.getExtension('WEBGL_lose_context'); if (!extension) throw new Error('Missing context-loss test extension.'); extension.loseContext();
    });
    await expect(page.locator('#status')).toHaveText(strings.roomStopped);
    await expect(page.locator('body')).toHaveAttribute('data-room-state', 'error');
    // A reopen that fails returns to the briefing, and the message names its visible way on.
    await page.evaluate(() => {
      if (navigator.gpu) Object.defineProperty(navigator.gpu, 'requestAdapter', { configurable: true, value: async () => null });
      document.querySelector<HTMLSelectElement>('#backend')!.value = 'webgpu';
    });
    await page.locator('#restart').click();
    await expect(page.locator('#status')).toHaveText(strings.roomStoppedBriefing);
    await expect(page.locator('body')).toHaveAttribute('data-room-state', 'error');
    await expect(page.locator('#start')).toBeEnabled();
    await page.locator('#backend').selectOption('webgl2'); await page.locator('#start').click();
    await expect(page.locator('body')).toHaveAttribute('data-room-state', 'running');

    // The carried hand bell is its own item: badge, aiming while held, empty once placed.
    await page.goto('/room.html?handbell=1&backend=webgl2');
    await expect(page.locator('#inventory')).toHaveText(strings.handBellCarried);
    await expect(page.locator('#inventory')).toHaveAttribute('data-kind', 'handbell');
    await page.locator('#start').click();
    await expect(page.locator('body')).toHaveAttribute('data-room-state', 'running');
    await page.keyboard.down('KeyQ');
    await expect(page.locator('#throw')).toHaveAttribute('data-aiming', 'true');
    await page.keyboard.up('KeyQ');
    await expect(page.locator('#inventory')).toHaveText(strings.handBellPlaced);
    await expect(page.locator('#inventory')).toHaveAttribute('data-kind', 'empty');
    await expect(page.locator('#throw')).toHaveAttribute('data-aiming', 'false');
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
