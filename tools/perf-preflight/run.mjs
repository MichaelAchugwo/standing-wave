// Runs the standalone build only; remote/target hardware is never inferred from a profile name.
/* global window */
import process from 'node:process';
import console from 'node:console';
import { URL } from 'node:url';
import { createServer } from 'node:http';
import { mkdir, writeFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from '@playwright/test';
import { verifiedBuild } from './provenance.ts';

const args = Object.fromEntries(process.argv.slice(2).map((arg) => {
  const at = arg.indexOf('='); return at < 0 ? [arg, true] : [arg.slice(0, at), arg.slice(at + 1)];
}));
const quick = args['--quick'] === true;
const profile = process.env.SW_BROWSER_PROFILE ?? 'swiftshader';
if (!['swiftshader', 'colab-hardware'].includes(profile)) throw new Error('Choose swiftshader or colab-hardware.');
const hardware = profile === 'colab-hardware';
if (hardware && (process.platform !== 'linux' || !process.env.DISPLAY)) throw new Error('Colab hardware requires Linux and authenticated Xvfb.');
const noSandbox = process.env.SW_COLAB_NO_SANDBOX === '1';
if (noSandbox && !hardware) throw new Error('Sandbox opt-out is limited to the Colab hardware environment.');
const backends = String(args['--backends'] ?? 'webgpu,webgl2').split(',');
const components = String(args['--components'] ?? '1,3').split(',').map(Number);
const kernel = String(args['--kernel'] ?? 'baseline');
if (!['baseline', 'fused', 'temporal', 'temporal-packed', 'packed'].includes(kernel)) throw new Error('Invalid kernel selection.');
if (backends.some((x) => !['webgpu', 'webgl2'].includes(x)) || components.some((x) => ![1, 3].includes(x))) throw new Error('Invalid workload selection.');
const root = resolve('artifacts/perf-preflight/dist');
const output = resolve(String(args['--out'] ?? `artifacts/perf-preflight/${profile}-${quick ? 'quick' : 'standard'}-${Date.now()}.json`));
const build = await verifiedBuild(process.cwd(), root);
const servedAssets = new Map();
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = createServer((request, response) => {
  try {
    let name = decodeURIComponent(new URL(request.url ?? '/', 'http://127.0.0.1').pathname);
    if (name.endsWith('/')) name += 'index.html';
    const path = name.slice(1);
    const bytes = build.bytes.get(path);
    if (!bytes) return response.writeHead(404).end();
    servedAssets.set(path, { ...build.fileDigests.get(path), requests: (servedAssets.get(path)?.requests ?? 0) + 1 });
    response.writeHead(200, { 'Content-Type': mime[extname(path)] ?? 'application/octet-stream', 'Content-Length': bytes.byteLength, 'Cache-Control': 'no-store' });
    response.end(bytes);
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
let browser;
let session;
let report;
const audit = { consoleErrors: [], pageErrors: [], failedRequests: [], crossOriginRequests: [] };
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true, chromiumSandbox: !noSandbox,
    ignoreDefaultArgs: ['--enable-unsafe-swiftshader'], args: hardware
      ? ['--enable-gpu', '--enable-unsafe-webgpu', '--use-angle=vulkan', '--enable-features=Vulkan', '--disable-vulkan-surface']
      : ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] });
  session = await browser.newBrowserCDPSession();
  const gpuBefore = (await session.send('SystemInfo.getInfo')).gpu;
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const origin = `http://127.0.0.1:${server.address().port}`;
  page.on('console', (message) => { if (message.type() === 'error') audit.consoleErrors.push(message.text()); });
  page.on('pageerror', (error) => audit.pageErrors.push(error.message));
  page.on('requestfailed', (request) => audit.failedRequests.push(request.url()));
  page.on('request', (request) => { if (new URL(request.url()).origin !== origin) audit.crossOriginRequests.push(request.url()); });
  await page.goto(origin);
  await page.waitForFunction(() => typeof window.runPreflight === 'function');
  // The page preserves partial cases and exposes them if an outer process is interrupted.
  report = await page.evaluate(async (options) => window.runPreflight(options), {
    backends, components, kernel, warmupSeconds: quick ? 1 : 10, measuredSeconds: quick ? 2 : 60,
    runs: quick ? 1 : 3, deviceLabel: String(args['--label'] ?? profile),
  });
  const gpuAfter = (await session.send('SystemInfo.getInfo')).gpu;
  const diagnostics = (gpu) => ({ devices: gpu.devices, renderer: gpu.auxAttributes?.glRenderer, processCrashCount: gpu.auxAttributes?.processCrashCount });
  const software = /swiftshader|software|llvmpipe|softpipe|basic render|\bwarp\b/i;
  function classifyMetadata(backend, metadata) {
    const identity = backend === 'webgpu' ? metadata?.adapter : metadata && { vendor: metadata.vendor, renderer: metadata.renderer };
    const serialized = JSON.stringify(identity ?? {});
    const fallback = backend === 'webgpu' ? metadata?.adapter?.isFallbackAdapter !== false : metadata?.software !== false;
    const verified = /nvidia/i.test(serialized) && !software.test(serialized) && !fallback;
    return { verified, identity: identity ?? null, fallbackOrUnknown: fallback };
  }
  const hardwareCases = report.cases.map((entry) => {
    const validation = classifyMetadata(entry.backend, entry.validation?.metadata);
    const trials = entry.trials.map((trial) => ({ run: trial.run, ...classifyMetadata(entry.backend, trial.metadata) }));
    const verified = entry.status === 'measured' && entry.validation?.passed === true && validation.verified
      && trials.length === report.runs && entry.trials.every((trial) => trial.status === 'measured')
      && trials.every((trial) => trial.verified);
    return { backend: entry.backend, components: entry.components, verified, validation, trials };
  });
  const cdpHardware = [gpuBefore, gpuAfter].every((gpu) => {
    const identity = JSON.stringify(diagnostics(gpu));
    return /nvidia/i.test(identity) && !software.test(identity) && gpu.auxAttributes?.processCrashCount === 0;
  });
  const buildInfoMatches = JSON.stringify(report.buildInfo) === JSON.stringify(build.info);
  report.runner = { commit: build.info.source.commit, dirty: build.info.source.dirty,
    workspaceAtReport: { commit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), dirty: execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim().length > 0 },
    browserVersion: browser.version(), profile, gpuBefore: diagnostics(gpuBefore), gpuAfter: diagnostics(gpuAfter), audit,
    build: { verifiedAtStart: true, browserBuildInfoMatches: buildInfoMatches, sourceFingerprint: build.info.source.fingerprint,
      assetFingerprint: build.info.assetFingerprint, servedAssets: [...servedAssets.values()].sort((a, b) => a.path.localeCompare(b.path)) },
    hardwareEvidence: { cdpVerified: cdpHardware, cases: hardwareCases } };
  if (hardware) {
    report.runner.hardwareVerified = cdpHardware && hardwareCases.length === backends.length * components.length && hardwareCases.every((entry) => entry.verified);
  } else report.runner.hardwareVerified = false;
  await mkdir(resolve(output, '..'), { recursive: true });
  await writeFile(output, JSON.stringify(report, null, 2));
  const summary = report.cases.map((entry) => ({ backend: entry.backend, components: entry.components, status: entry.status,
    error: entry.error, validation: entry.validation,
    stateBytes: entry.stateBytes, logicalTrafficAt60HzGBps: entry.logicalTrafficAt60HzGBps,
    trials: entry.trials.map(({ samples: _samples, ...trial }) => { void _samples; return trial; }) }));
  console.log(JSON.stringify({ output, hardwareVerified: report.runner.hardwareVerified, audit, cases: summary }, null, 2));
  const failed = !buildInfoMatches || report.canceled || report.hiddenDuringRun || report.cases.length !== backends.length * components.length || report.cases.some((entry) => entry.status !== 'measured') || Object.values(audit).some((entries) => entries.length) || (hardware && !report.runner.hardwareVerified);
  process.exitCode = failed ? 1 : 0;
} finally { await session?.detach().catch(() => {}); await browser?.close(); await new Promise((done) => server.close(done)); }
