/* global process, setTimeout, clearTimeout, window, console */
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { verifiedBuild } from '../perf-preflight/provenance.ts';
const output = process.argv[2] ?? 'artifacts/acoustic-lab/webgpu-parity.json';
const backend = process.argv[3] ?? 'webgpu';
const temporal = ['temporal', 'partitioned', 'regions', 'scalar', 'compact-regions', 'sparse-regions', 'vector-temporal'].includes(process.argv[4]);
const lean = process.argv[4] === 'lean';
const vector = ['vector', 'vector-temporal'].includes(process.argv[4]);
const narrow = process.argv[4] === 'narrow';
const rows2 = process.argv[4] === 'rows2';
const sparse = process.argv[4] === 'sparse-regions';
const packed = process.argv[4] === 'packed';
const compact = process.argv[4] === 'compact-regions';
const scalar = process.argv[4]?.startsWith('scalar') ?? false;
const regions = (process.argv[4]?.startsWith('regions') ?? false) || scalar || compact || sparse;
const partition = process.argv[4] === 'partitioned' || regions;
const mode = process.argv[5] ?? 'parity';
const offscreen = process.argv[6] === 'offscreen';
const build = await verifiedBuild(process.cwd(), resolve('artifacts/acoustic-lab-build'));
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--config', 'tools/acoustic-lab/vite.config.ts', '--host', '127.0.0.1', '--port', '4176', '--strictPort'], { windowsHide: true, stdio: 'pipe' });
let serverError = '';
server.stderr.on('data', (chunk) => { serverError += chunk; });
let browser;
let timeout;
try {
  await new Promise((accept, reject) => {
    const timer = setTimeout(() => reject(new Error(`Server startup timed out: ${serverError}`)), 15000);
    server.stdout.on('data', (chunk) => { if (String(chunk).includes('4176')) { clearTimeout(timer); accept(); } });
    server.on('error', reject); server.on('exit', (code) => { clearTimeout(timer); reject(new Error(`Server exited ${code}: ${serverError}`)); });
  });
  if (process.env.SW_ACOUSTIC_ANGLE && process.env.SW_ACOUSTIC_ANGLE !== 'swiftshader') throw new Error('Only the explicit swiftshader ANGLE diagnostic is supported.');
  browser = await chromium.launch({ channel: 'chrome', headless: true, ignoreDefaultArgs: ['--enable-unsafe-swiftshader'], args: ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader',
    ...(process.env.SW_ACOUSTIC_ANGLE ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [])] });
  const diagnostics = await browser.newBrowserCDPSession();
  const beforeGpu = (await diagnostics.send('SystemInfo.getInfo')).gpu;
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('http://127.0.0.1:4176');
  await page.waitForFunction(() => !!window.acousticLab);
  const result = await Promise.race([
    page.evaluate(({ backend, temporal, mode, offscreen, partition, regions, narrow, rows2, scalar, compact, packed, sparse, vector, lean }) => mode === 'parity' ? window.acousticLab.parity(backend, temporal, offscreen, partition, regions, narrow ? 1 : rows2 ? 2 : 4, scalar, compact, packed, sparse, vector, lean)
      : window.acousticLab.runFullSolver({ backends: [backend], components: [3], kernel: rows2 ? 'rows2' : lean ? 'lean' : vector ? (temporal ? 'vector-temporal' : 'vector') : sparse ? 'sparse-regions' : packed ? 'packed' : compact ? 'compact-regions' : scalar ? (temporal ? 'scalar' : 'scalar-single') : narrow ? 'narrow' : regions ? (temporal ? 'regions' : 'regions-single') : partition ? 'partitioned' : temporal ? 'temporal' : 'fused', warmupSeconds: 0, measuredSeconds: 1, runs: 1, offscreen }), { backend, temporal, mode, offscreen, partition, regions, narrow, rows2, scalar, compact, packed, sparse, vector, lean }),
    new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('Full solver parity exceeded 180 seconds.')), 180000); }),
  ]);
  await mkdir(resolve(output, '..'), { recursive: true });
  const afterGpu = (await diagnostics.send('SystemInfo.getInfo')).gpu;
  const gpuProcesses = { before: beforeGpu.auxAttributes?.processCrashCount ?? null, after: afterGpu.auxAttributes?.processCrashCount ?? null };
  await writeFile(output, JSON.stringify({ ...result, buildInfo: build.info, browser: browser.version(), browserErrors: errors, gpuProcesses,
    angleDiagnostic: process.env.SW_ACOUSTIC_ANGLE ?? null }, null, 2));
  console.log(JSON.stringify(mode === 'parity' ? result : { kind: result.kind, cases: result.cases }, null, 2));
  const passed = mode === 'parity' ? result.passed : result.cases.every((entry) => entry.status === 'measured' && entry.validation.passed) && !result.hiddenDuringRun;
  if (!passed || errors.length || gpuProcesses.after !== gpuProcesses.before) process.exitCode = 1;
} catch (error) {
  await mkdir(resolve(output, '..'), { recursive: true });
  await writeFile(output, JSON.stringify({ backend, temporal, passed: false, error: String(error) }, null, 2));
  throw error;
} finally { clearTimeout(timeout); await browser?.close(); server.kill(); }
