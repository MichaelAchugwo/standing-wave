import { defineConfig } from '@playwright/test';

const profile = process.env.SW_BROWSER_PROFILE ?? 'swiftshader';
const testPort = Number(process.env.SW_BROWSER_PORT ?? 4173);
const audioOutput = process.env.SW_AUDIO_OUTPUT ?? 'default';
if (audioOutput !== 'default' && audioOutput !== 'fake') throw new Error('SW_AUDIO_OUTPUT must be default or fake.');
if (profile !== 'swiftshader' && profile !== 'colab-hardware' && profile !== 'colab-swiftshader') {
  throw new Error('SW_BROWSER_PROFILE must be swiftshader, colab-hardware or colab-swiftshader.');
}
const colabHardware = profile === 'colab-hardware';
const colabProfile = profile.startsWith('colab-');
const isolatedColabNoSandbox = process.env.SW_COLAB_NO_SANDBOX === '1';
if (colabProfile && process.platform !== 'linux') {
  throw new Error('Colab browser profiles require Linux.');
}
if (process.env.SW_COLAB_NO_SANDBOX !== undefined && process.env.SW_COLAB_NO_SANDBOX !== '1') {
  throw new Error('SW_COLAB_NO_SANDBOX must be omitted or explicitly set to 1.');
}
if (isolatedColabNoSandbox && !colabProfile) {
  throw new Error('Sandbox opt-out is limited to the isolated Linux Colab profiles.');
}

export default defineConfig({
  metadata: { audioOutput },
  testDir: './tests/browser',
  timeout: 30_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: 'artifacts/playwright.json' }]],
  use: {
    baseURL: `http://127.0.0.1:${testPort}`,
    viewport: { width: 1440, height: 1000 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    channel: 'chrome',
    launchOptions: {
      timeout: 60000,
      // Colab runs as root. The explicit opt-out is only for its isolated localhost test runtime.
      chromiumSandbox: !isolatedColabNoSandbox,
      // Playwright's ANGLE override conflicts with WebGPU SwiftShader on Windows.
      ignoreDefaultArgs: ['--enable-unsafe-swiftshader'],
      args: [...(colabHardware
        ? ['--enable-gpu', '--enable-unsafe-webgpu', '--use-angle=vulkan', '--enable-features=Vulkan', '--disable-vulkan-surface']
        : ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader']), ...(audioOutput === 'fake' ? ['--disable-audio-output'] : [])],
    },
  },
  projects: [{ name: `chrome-${profile}` }],
  webServer: {
    command: 'npx tsx tools/serve.ts',
    url: `http://127.0.0.1:${testPort}`,
    reuseExistingServer: false,
    timeout: 20_000,
  },
});
