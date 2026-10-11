import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/browser',
  timeout: 30_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: 'artifacts/playwright.json' }]],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    viewport: { width: 1440, height: 1000 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    channel: 'chrome',
    launchOptions: {
      chromiumSandbox: true,
      // Playwright's ANGLE override conflicts with WebGPU SwiftShader on Windows.
      ignoreDefaultArgs: ['--enable-unsafe-swiftshader'],
      args: ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'],
    },
  },
  projects: [{ name: 'chrome-swiftshader' }],
  webServer: {
    command: 'npx tsx tools/serve.ts',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
    timeout: 20_000,
  },
});
