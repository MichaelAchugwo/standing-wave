import { test as base, expect } from '@playwright/test';
import type { CDPSession, Page } from '@playwright/test';
import type { CapabilityReport } from '../../src/platform/capabilities';
import { strings } from '../../src/ui/strings';
import { readFile } from 'node:fs/promises';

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
      // Automatic worker fixtures run before pages. Chromium waits for GPU feature
      // information here; no application graphics API is called to warm up a test.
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
    if (testInfo.status !== testInfo.expectedStatus && !page.isClosed()) {
      const room = await page.evaluate(() => (window as unknown as { roomPrototype?: { snapshot(): unknown } }).roomPrototype?.snapshot()).catch(() => undefined);
      if (room) await testInfo.attach('room-failure-state', { body: JSON.stringify(room), contentType: 'application/json' });
    }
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

async function reportFrom(page: Page): Promise<CapabilityReport> {
  await expect(page.locator('html')).not.toHaveAttribute('data-state', 'checking');
  return JSON.parse(await page.locator('html').getAttribute('data-capabilities') ?? 'null') as CapabilityReport;
}

test('WebGPU performs float compute and readback', async ({ page }, testInfo) => {
  await page.goto('/?backend=webgpu');
  const report = await reportFrom(page);
  await testInfo.attach('capability', { body: JSON.stringify(report), contentType: 'application/json' });
  await expect(page.locator('html')).toHaveAttribute('data-state', 'ready');
  expect(report.backend).toBe('webgpu');
  expect(report.attempts[0]?.available).toBe(true);
  expect(report.attempts[0]?.numericalValues).toEqual([-0.625, 0.25, 1.125, 2.375]);
  if (testInfo.project.name === 'chrome-colab-hardware') {
    expect(report.attempts[0]?.software).toBe(false);
    expect(report.attempts[0]?.adapter?.isFallbackAdapter).toBe(false);
    const adapter = report.attempts[0]?.adapter;
    expect([adapter?.vendor, adapter?.architecture, adapter?.device, adapter?.description].join(' ')).toMatch(/nvidia/i);
  } else {
    expect(report.attempts[0]?.software).toBe(true);
    expect(report.attempts[0]?.adapter?.architecture).toBe('swiftshader');
    await expect(page.locator('#status')).toHaveText(strings.software);
  }
  await page.getByRole('button', { name: strings.check }).click();
  await expect(page.locator('html')).toHaveAttribute('data-state', 'ready');
});

test('WebGL2 draws into a float framebuffer and reads back', async ({ page }, testInfo) => {
  await page.goto('/?backend=webgl2');
  const report = await reportFrom(page);
  await testInfo.attach('capability', { body: JSON.stringify(report), contentType: 'application/json' });
  await expect(page.locator('html')).toHaveAttribute('data-state', 'ready');
  expect(report.backend).toBe('webgl2');
  expect(report.attempts[0]?.available).toBe(true);
  expect(report.attempts[0]?.numericalValues).toEqual([-0.625, 0.25, 1.125, 2.375]);
  if (testInfo.project.name === 'chrome-colab-hardware') expect(report.attempts[0]?.software).toBe(false);
});

test('automatic selection falls back when WebGPU is unavailable', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(navigator, 'gpu', { get: () => undefined }); });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-state', 'ready');
  const report = await reportFrom(page);
  expect(report.backend).toBe('webgl2');
  expect(report.attempts.map((attempt) => attempt.available)).toEqual([false, true]);
});

test('neither backend available gives a useful message', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'gpu', { get: () => undefined });
    HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;
  });
  await page.goto('/');
  await expect(page.locator('#status')).toHaveText(strings.unsupported);
  expect((await reportFrom(page)).available).toBe(false);
  await expect(page.getByText(strings.unsupportedHelp)).toBeVisible();
});

test('forced unavailable path stays explicit', async ({ page }) => {
  await page.goto('/?backend=none');
  await expect(page.locator('#status')).toHaveText(strings.unsupported);
  expect((await reportFrom(page)).attempts).toEqual([]);
});

test('nested static hosting, storage denial and keyboard retry work', async ({ page }) => {
  await page.addInitScript(() => {
    for (const name of ['localStorage', 'sessionStorage', 'indexedDB', 'caches']) {
      Object.defineProperty(window, name, { get() { throw new Error('Storage denied for test'); } });
    }
  });
  await page.goto('/nested/standing-wave/');
  await expect(page.locator('html')).toHaveAttribute('data-state', 'ready');
  await expect(page.getByRole('heading', { name: strings.title })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: strings.check })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('data-state', 'ready');
  await page.screenshot({ path: 'docs/shots/m0-threshold.png', fullPage: true });
});

test('built visible and accessible copy uses the audited catalog', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-state', 'ready');
  const text = await page.locator('body').innerText();
  const withoutTitle = text.replace(strings.title, '');
  expect(withoutTitle).not.toMatch(/\b(wave|frequency|Hz|resonance|diffraction|interference|band[ -]gap|decibel)\b/i);
  const accessible = await page.locator('[aria-label], [title], img[alt]').evaluateAll((elements) => elements.map((element) => [element.getAttribute('aria-label'), element.getAttribute('title'), element.getAttribute('alt')]).flat().filter(Boolean));
  expect(accessible.join(' ')).not.toMatch(/\b(wave|frequency|Hz|resonance|diffraction|interference|band[ -]gap|decibel)\b/i);
});

test.describe('phone foundations', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test('phone portrait and landscape support touch and readable layout', async ({ page }, testInfo) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-state', 'ready');
    let minTouchTargetCssPx = Infinity;
    let horizontalOverflowCssPx = 0;
    for (const viewport of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(viewport);
      horizontalOverflowCssPx = Math.max(horizontalOverflowCssPx, await page.evaluate(() => document.documentElement.scrollWidth - innerWidth));
      expect(horizontalOverflowCssPx).toBe(0);
      const button = page.getByRole('button', { name: strings.check });
      const bounds = await button.boundingBox();
      expect(bounds?.height).toBeGreaterThanOrEqual(44);
      expect(bounds?.width).toBeGreaterThanOrEqual(44);
      minTouchTargetCssPx = Math.min(minTouchTargetCssPx, bounds!.width, bounds!.height);
      await button.tap();
      await expect(page.locator('html')).toHaveAttribute('data-state', 'ready');
    }
    await page.setViewportSize({ width: 390, height: 844 });
    const scaledText = page.locator('header p, h1, .chapter, .tagline, .introduction, button, #status, #help, footer');
    const originalFontSizes = await scaledText.evaluateAll((elements) => elements.map((element) => parseFloat(getComputedStyle(element).fontSize)));
    await page.locator('html').evaluate((element) => {
      element.style.fontSize = `${parseFloat(getComputedStyle(element).fontSize) * 2}px`;
    });
    const scaledFontSizes = await scaledText.evaluateAll((elements) => elements.map((element) => parseFloat(getComputedStyle(element).fontSize)));
    expect(scaledFontSizes).toEqual(originalFontSizes.map((size) => size * 2));
    const scaledHorizontalOverflowCssPx = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(scaledHorizontalOverflowCssPx).toBe(0);
    for (const control of [page.getByRole('heading', { name: strings.title }), page.getByRole('button', { name: strings.check })]) {
      await control.scrollIntoViewIfNeeded();
      const bounds = await control.boundingBox();
      expect(bounds).not.toBeNull();
      expect(bounds!.x).toBeGreaterThanOrEqual(0);
      expect(bounds!.y).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(390);
      expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(844);
      expect(await control.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
      const textBounds = await control.evaluate((element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        return Array.from(range.getClientRects(), (rect) => ({ x: rect.x, y: rect.y, right: rect.right, bottom: rect.bottom }));
      });
      for (const rect of textBounds) {
        expect(rect.x).toBeGreaterThanOrEqual(0);
        expect(rect.y).toBeGreaterThanOrEqual(0);
        expect(rect.right).toBeLessThanOrEqual(390);
        expect(rect.bottom).toBeLessThanOrEqual(844);
      }
    }
    await page.getByRole('button', { name: strings.check }).tap();
    await expect(page.locator('html')).toHaveAttribute('data-state', 'ready');
    await page.locator('html').evaluate((element) => { element.style.removeProperty('font-size'); });
    // Foundation screen re-entry only; simulation/audio lifecycle is an M3 check.
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-state', 'ready');
    await page.evaluate(() => { scrollTo(0, 0); });
    await page.screenshot({ path: 'docs/shots/m0-phone.png', fullPage: true });
    await testInfo.attach('phone-layout', { body: JSON.stringify({ minTouchTargetCssPx, horizontalOverflowCssPx, textScale: 2, originalFontSizes, scaledFontSizes, scaledHorizontalOverflowCssPx }), contentType: 'application/json' });
  });
});


test('full benchmark works under nested hosting and exports completed evidence', async ({ page }, testInfo) => {
  test.setTimeout(90000);
  await page.goto('/nested/standing-wave/bench.html');
  await expect(page.getByRole('heading', { name: 'Full solver benchmark' })).toBeVisible();
  await expect(page.locator('main')).toContainText('Tests start only when requested');
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'artifacts/bench-phone.png', fullPage: true });
  await page.locator('#backend').selectOption('webgl2');
  await page.locator('#quality').selectOption('phone');
  await page.locator('#quick').check();
  await page.getByRole('button', { name: 'Run benchmark' }).click();
  await expect(page.getByRole('button', { name: 'Export report' })).toBeEnabled({ timeout: 80000 });
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export report' }).click();
  const file = await downloaded;
  const report = JSON.parse(await readFile((await file.path())!, 'utf8'));
  expect(report.buildInfo.source.kind).toBe('acoustic-lab');
  expect(report.hiddenDuringRun).toBe(false);
  expect(report.workload.width).toBe(704); expect(report.workload.height).toBe(576);
  expect(report.workload.components).toBe(3); expect(report.workload.stepsPerBatch).toBe(14);
  expect(report.cases).toHaveLength(1); expect(report.cases[0].status).toBe('measured');
  expect(report.cases[0].validation.passed).toBe(true);
  const trial = report.cases[0].trials[0];
  expect(trial.completedSteps).toBe(trial.samples.length * 14);
  expect(trial.hostPhases).toHaveLength(trial.samples.length);
  expect(trial.solverBudgetMet).toBe(trial.batchesPerSecond >= 60 && trial.p95Ms <= 16.7);
  await testInfo.attach('full-benchmark', { body: JSON.stringify(report), contentType: 'application/json' });
});

test('dark reveal respects total-field cancellation and preserves attribution and decay', async ({ page }, testInfo) => {
  await page.goto('/nested/standing-wave/bench.html');
  for (const backend of ['webgpu', 'webgl2']) {
    const result = await page.evaluate((backend) => (window as unknown as { acousticLab: { checkReveal(backend: string): Promise<{ passed: boolean }> } }).acousticLab.checkReveal(backend), backend);
    await testInfo.attach(`reveal-${backend}`, { body: JSON.stringify(result), contentType: 'application/json' });
    expect(result.passed).toBe(true);
  }
});

test('room prototype integrates keyboard and concurrent touch without background catch-up', async ({ page }, testInfo) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/nested/standing-wave/room.html');
  await page.locator('#backend').selectOption('webgl2');
  await page.getByRole('button', { name: 'Enter room' }).click();
  await expect(page.locator('#status')).toContainText('Room running');
  const state = () => page.evaluate(() => (window as unknown as { roomPrototype: { snapshot(): { player: { x: number; y: number; step: number; hum: boolean; humGain: number; run: boolean; sneak: boolean; pitch: number; carrying: boolean; impacts: number; hiding: boolean }; audio: { state: string; stats?: { nonzero: number; peak: number } }; active: boolean; inFlight: boolean; failure?: string; measuredPeak: number } } }).roomPrototype.snapshot());
  const initial = await state();
  // The authored pipe reaches both the field readback and worklet without input.
  await expect.poll(async () => (await state()).measuredPeak).toBeGreaterThan(0);
  await expect.poll(async () => (await state()).audio.stats?.nonzero ?? 0).toBeGreaterThan(0);
  expect((await state()).player.x).toBe(initial.player.x);
  expect((await state()).player.y).toBe(initial.player.y);
  for (const viewport of [{ width: 390, height: 695 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(viewport);
    await page.evaluate(() => scrollTo(0, 0));
    const layout = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth > innerWidth,
      controls: [...document.querySelectorAll('.controls button, #pitch')].map((element) => { const r = element.getBoundingClientRect(); return { width: r.width, height: r.height, bottom: r.bottom, right: r.right, top: r.top }; }),
    }));
    expect(layout.overflow).toBe(false);
    expect(layout.controls.every((r) => r.width >= 44 && r.height >= 44 && r.top >= 0 && r.bottom <= viewport.height && r.right <= viewport.width)).toBe(true);
    await page.screenshot({ path: `docs/shots/room-${viewport.width > viewport.height ? 'landscape' : 'portrait'}-20261014.png` });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  expect(initial.audio.state).toBe('running');
  expect(await page.locator('body').innerText()).not.toMatch(/\b(waves?|frequenc(?:y|ies)|Hz|resonances?|diffraction|interference|band[ -]gaps?|decibels?)\b/i);
  await page.keyboard.press('e'); await expect.poll(async () => (await state()).player.hiding).toBe(true);
  await page.keyboard.press('e'); await expect.poll(async () => (await state()).player.hiding).toBe(false);
  await page.keyboard.down('d'); await page.locator('#field').click();
  await expect.poll(async () => (await state()).player.x).toBeGreaterThan(initial.player.x + 0.05);
  await page.keyboard.up('d');
  await expect.poll(async () => (await state()).measuredPeak).toBeGreaterThan(0);
  await expect.poll(async () => (await state()).audio.stats?.nonzero ?? 0).toBeGreaterThan(0);
  await page.keyboard.down('Space'); await page.keyboard.down('Shift');
  await expect.poll(async () => (await state()).player.run && (await state()).player.sneak).toBe(true);
  await page.keyboard.up('Space'); await page.keyboard.up('Shift');
  await page.locator('#field').hover(); await page.mouse.down({ button: 'right' });
  await expect.poll(async () => (await state()).player.hum).toBe(true);
  const previousPitch = (await state()).player.pitch;
  await page.mouse.wheel(0, -100);
  await expect.poll(async () => (await state()).player.pitch).toBeGreaterThan(previousPitch);
  await page.mouse.up({ button: 'right' });
  await expect.poll(async () => (await state()).player.humGain).toBe(0);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await page.locator('.controls').scrollIntoViewIfNeeded();
  const right = (await page.getByRole('button', { name: 'Move right' }).boundingBox())!, hum = (await page.getByRole('button', { name: 'Hum', exact: true }).boundingBox())!;
  const beforeTouch = await state();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: right.x + right.width / 2, y: right.y + right.height / 2 }, { id: 2, x: hum.x + hum.width / 2, y: hum.y + hum.height / 2 }] });
  await expect.poll(async () => (await state()).player.hum).toBe(true);
  await expect.poll(async () => (await state()).player.x).toBeGreaterThan(beforeTouch.player.x + 0.02);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await expect.poll(async () => (await state()).player.humGain).toBe(0);
  const throwBox = (await page.locator('#throw').boundingBox())!;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 3, x: throwBox.x + throwBox.width / 2, y: throwBox.y + throwBox.height / 2 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  expect((await state()).player.carrying).toBe(true);
  await page.locator('#throw').click();
  await expect.poll(async () => (await state()).player.impacts).toBe(1);
  expect((await state()).player.carrying).toBe(false);
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await expect.poll(async () => (await state()).inFlight).toBe(false);
  const paused = await state();
  await expect.poll(async () => (await state()).audio.state).toBe('suspended');
  await page.waitForTimeout(200);
  expect((await state()).player.step).toBe(paused.player.step);
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await expect.poll(async () => (await state()).player.step).toBeGreaterThan(paused.player.step);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.locator('#status')).toContainText('Paused');
  await expect.poll(async () => (await state()).inFlight).toBe(false);
  expect((await state()).failure).toBeUndefined();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'artifacts/room-prototype-phone.png', fullPage: true });
  await testInfo.attach('room-prototype', { body: JSON.stringify(await state()), contentType: 'application/json' });
  await cdp.detach();
});

test('room initialization cannot reactivate after focus is lost while graphics load', async ({ page }) => {
  await page.goto('/nested/standing-wave/room.html');
  await expect(page.locator('#offline-note')).toHaveAttribute('data-offline', 'ready');
  // Delay the game's fetch before it reaches either the network or a cached
  // worker response. Page routing cannot reliably intercept a controlled fetch.
  await page.evaluate(() => {
    const testWindow = window as unknown as { releaseBuild(): void; sawBuild: boolean };
    const original = window.fetch.bind(window);
    const pending = new Promise<void>((resolve) => { testWindow.releaseBuild = resolve; });
    testWindow.sawBuild = false;
    window.fetch = async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input), location.href);
      if (url.pathname.endsWith('/build-info.json')) { testWindow.sawBuild = true; await pending; }
      return original(input, init);
    };
  });
  await page.locator('#backend').selectOption('webgl2');
  await page.locator('#start').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { sawBuild: boolean }).sawBuild)).toBe(true);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.evaluate(() => (window as unknown as { releaseBuild(): void }).releaseBuild());
  await expect(page.locator('#pause')).toBeEnabled();
  await expect(page.locator('#status')).toContainText('Paused');
  const state = () => page.evaluate(() => (window as unknown as { roomPrototype: { snapshot(): { active: boolean; player: { step: number }; audio: { state: string } } } }).roomPrototype.snapshot());
  await expect.poll(async () => (await state()).audio.state).toBe('suspended');
  await page.waitForTimeout(200); expect((await state()).player.step).toBe(0); expect((await state()).active).toBe(false);
  await page.locator('#pause').click(); await expect.poll(async () => (await state()).player.step).toBeGreaterThan(0);
});


test('room restart clears a live run and recovers a genuinely lost graphics context', async ({ page }, testInfo) => {
  await page.goto('/nested/standing-wave/room.html');
  await page.locator('#backend').selectOption('webgl2'); await page.locator('#start').click();
  await expect(page.locator('#status')).toContainText('Room running');
  const snapshot = () => page.evaluate(() => (window as unknown as { roomPrototype: { snapshot(): { player: { x: number; y: number; step: number; hum: boolean; carrying: boolean; throwHeld: boolean; impacts: number }; active: boolean; inFlight: boolean; opening: boolean; run: number; restartMs: number; failure?: string; measuredPeak: number; measuredClassPeaks: number[]; audio: { stats?: { nonzero: number } } } } }).roomPrototype.snapshot());
  const initial = await snapshot();
  await page.locator('#clap').click(); await page.keyboard.down('h'); await page.keyboard.down('q'); await page.keyboard.down('d');
  await expect.poll(async () => (await snapshot()).player.x).toBeGreaterThan(initial.player.x + 0.2);
  await expect.poll(async () => (await snapshot()).measuredClassPeaks[0]).toBeGreaterThan(0);
  await page.locator('#restart').click();
  await expect.poll(async () => (await snapshot()).run).toBe(2);
  await page.keyboard.up('h'); await page.keyboard.up('q'); await page.keyboard.up('d');
  await expect.poll(async () => (await snapshot()).audio.stats?.nonzero ?? 0).toBeGreaterThan(0);
  const reset = await snapshot();
  expect(reset.active).toBe(true); expect(reset.failure).toBeUndefined();
  expect(reset.player.x).toBe(initial.player.x); expect(reset.player.y).toBe(initial.player.y);
  expect(reset.player.hum).toBe(false); expect(reset.player.throwHeld).toBe(false); expect(reset.player.carrying).toBe(true); expect(reset.player.impacts).toBe(0);
  expect(reset.measuredClassPeaks[0]).toBe(0); expect(reset.measuredClassPeaks[1]).toBe(0);
  expect(reset.measuredClassPeaks[2]).toBeGreaterThan(0); expect(reset.restartMs).toBeLessThan(2000);
  await page.screenshot({ path: 'docs/shots/room-ambient-20261014.png', fullPage: true });
  const replay = await page.evaluate(() => (window as unknown as { roomPrototype: { replay(): Promise<{ commands: { tick: number; command: { kind: string } }[] }> } }).roomPrototype.replay());
  expect(replay.commands[0]!.tick).toBe(0); expect(replay.commands.some((entry) => entry.command.kind === 'clap')).toBe(false);
  await page.evaluate(() => {
    const gl = document.querySelector<HTMLCanvasElement>('#field')!.getContext('webgl2')!;
    const extension = gl.getExtension('WEBGL_lose_context'); if (!extension) throw new Error('Missing context-loss test extension.'); extension.loseContext();
  });
  await expect(page.locator('#status')).toContainText('The room stopped');
  await expect.poll(async () => (await snapshot()).inFlight).toBe(false);
  expect((await snapshot()).failure).toBeTruthy(); await expect(page.locator('#restart')).toBeEnabled();
  await page.locator('#restart').click(); await expect.poll(async () => (await snapshot()).run).toBe(3);
  await expect(page.locator('#status')).toContainText('Room running');
  expect((await snapshot()).failure).toBeUndefined();
  await page.locator('#clap').click(); await expect.poll(async () => (await snapshot()).measuredClassPeaks[0]).toBeGreaterThan(0);
  await testInfo.attach('room-restart', { body: JSON.stringify({ reset, recovered: await snapshot(), scope: 'Chrome SwiftShader WebGL2; actual context loss and room-entry restore; no phone or campaign respawn claim' }), contentType: 'application/json' });
});


test('a late audio resume cannot overwrite a restarted room', async ({ page }) => {
  await page.goto('/nested/standing-wave/room.html');
  await page.locator('#backend').selectOption('webgl2'); await page.locator('#start').click();
  await expect(page.locator('#status')).toContainText('Room running'); await page.locator('#pause').click();
  await page.evaluate(() => {
    const original = AudioContext.prototype.resume;
    let next = true;
    AudioContext.prototype.resume = function () {
      const resumed = original.call(this);
      if (!next) return resumed;
      next = false;
      return resumed.then(() => new Promise<void>((resolve) => { Object.assign(window, { finishOldResume: resolve }); }));
    };
  });
  await page.locator('#pause').click();
  await page.waitForFunction(() => 'finishOldResume' in window);
  await page.locator('#restart').click(); await expect(page.locator('#status')).toContainText('Room running');
  await page.evaluate(() => (window as unknown as { finishOldResume(): void }).finishOldResume());
  // Retire the old processor's bounded readiness timeout too, if it was replaced
  // before its first render acknowledgment. It must not fail the new run.
  await page.waitForTimeout(5200);
  const state = await page.evaluate(() => (window as unknown as { roomPrototype: { snapshot(): { run: number; active: boolean; failure?: string } } }).roomPrototype.snapshot());
  expect(state.run).toBe(2); expect(state.active).toBe(true); expect(state.failure).toBeUndefined();
  await expect(page.locator('#pause')).toBeEnabled();
});
