// Standalone W3C/Appium runner. Credentials and session IDs remain in memory only.
/* global window, document, location, navigator, AbortController, AbortSignal, fetch, Response, setTimeout */
import process from 'node:process';
import console from 'node:console';
import { Buffer } from 'node:buffer';
import { URL } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { verifiedBuild } from '../perf-preflight/provenance.ts';
import { manifestsMatch } from './manifest-equality.ts';
import { fullKernelSequence } from '../acoustic-lab/kernels.ts';
import { endedRdcJob } from './job-status.ts';
import { checkRoom } from './room-check.mjs';

const TUNNEL_URL = 'https://benchmark.standing-wave.test:8443/';
const INLINE_ORIGIN = 'https://example.com/';
const MAX_WALL_MS = 10 * 60_000;
const CLEANUP_RESERVE_MS = 30_000;
const POLL_MS = 15_000;
const startedAt = new Date();
const deadline = Date.now() + MAX_WALL_MS;
const stop = new AbortController();
const secrets = [process.env.SAUCE_USERNAME, process.env.SAUCE_ACCESS_KEY].filter(Boolean);
let ownedSession;
let creationAttempted = false;
let finalReport;
let output;
let authorization;
let endpoint;
let reportFetched = false;
let exitCode = 1;

function redact(value) {
  let text = String(value);
  for (const secret of secrets) text = text.split(secret).join('[redacted]');
  return text.replace(/Basic\s+[A-Za-z0-9+/=]+/gi, 'Basic [redacted]')
    .replace(/((?:access.?key|authorization|password|token)\s*[=:]\s*)[^\s,;}]+/gi, '$1[redacted]');
}
function errorText(error) { return redact(error instanceof Error ? error.message : error).slice(0, 1500); }
function safeObject(value) {
  if (typeof value === 'string') return redact(value);
  if (Array.isArray(value)) return value.map(safeObject);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, safeObject(item)]));
  return value;
}
function log(value) { console.log(JSON.stringify(safeObject(value))); }
function parseArgs() {
  const result = {};
  const known = new Set(['device', 'platform', 'standard', 'quick', 'components', 'backends', 'kernel', 'out', 'manifest', 'delivery', 'workload', 'quality']);
  for (let index = 2; index < process.argv.length; index++) {
    const argument = process.argv[index];
    if (!argument.startsWith('--')) throw new Error('Use named --device, --components, --backends and --out arguments.');
    const separator = argument.indexOf('=');
    const key = argument.slice(2, separator < 0 ? undefined : separator);
    if (!known.has(key) || result[key] !== undefined) throw new Error(`Unknown or repeated runner argument: ${key}.`);
    if (key === 'standard' || key === 'quick') result[key] = true;
    else {
      const value = separator < 0 ? process.argv[++index] : argument.slice(separator + 1);
      if (!value || value.startsWith('--')) throw new Error(`Missing value for --${key}.`);
      result[key] = value;
    }
  }
  return result;
}
function budget(timeoutMs, cleanup = false) {
  if (cleanup) return timeoutMs;
  const remaining = deadline - Date.now() - CLEANUP_RESERVE_MS;
  if (remaining <= 0 || stop.signal.aborted) throw new Error('Phone benchmark stopped or reached its ten-minute wall limit.');
  return Math.min(timeoutMs, remaining);
}
async function request(url, method, body, timeoutMs = 45_000, cleanup = false) {
  const signal = cleanup ? AbortSignal.timeout(timeoutMs) : AbortSignal.any([stop.signal, AbortSignal.timeout(budget(timeoutMs))]);
  const response = await fetch(url, {
    method, redirect: 'error', signal,
    headers: { Authorization: authorization, 'Content-Type': 'application/json', Accept: 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  let payload;
  try { payload = text ? JSON.parse(text) : {}; }
  catch { throw new Error(`Sauce returned a non-JSON response (HTTP ${response.status}).`); }
  if (!response.ok || payload.value?.error) {
    const message = payload.value?.message ?? payload.message ?? `HTTP ${response.status}`;
    if (finalReport && payload.value?.stacktrace) finalReport.providerErrorStack = redact(payload.value.stacktrace).slice(0, 8000);
    throw new Error(`Sauce command failed (HTTP ${response.status}): ${redact(message).slice(0, 1000)}`);
  }
  return payload;
}
async function command(method, path, body, timeoutMs) {
  if (!ownedSession) throw new Error('No owned WebDriver session is available.');
  if (finalReport) finalReport.lastCommand = { method, path };
  try { return (await request(`${endpoint}/session/${encodeURIComponent(ownedSession)}${path}`, method, body, timeoutMs)).value; }
  catch (error) { throw new Error(`${method} ${path}: ${errorText(error)}`, { cause: error }); }
}
async function execute(fn, args = []) {
  // Keep application keys such as status/error out of Appium's legacy response envelope.
  const value = await command('POST', '/execute/sync', { script: `return JSON.stringify((${fn.toString()}).apply(null, arguments));`, args });
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') throw new Error('WebDriver did not return the serialized application payload.');
  return JSON.parse(value);
}
function identity(capabilities) {
  const allowed = ['platformName', 'platformVersion', 'appium:platformVersion', 'browserName', 'browserVersion',
    'deviceModel', 'appium:deviceModel', 'deviceManufacturer', 'appiumVersion',
    'appium:deviceManufacturer', 'model', 'manufacturer', 'testobject_device_name', 'testobject_device', 'automationName', 'appium:automationName'];
  return Object.fromEntries(allowed.filter((key) => ['string', 'number', 'boolean'].includes(typeof capabilities?.[key]))
    .map((key) => [key, typeof capabilities[key] === 'string' ? redact(capabilities[key]).slice(0, 250) : capabilities[key]]));
}
function outcome(entry) {
  if (entry.status === 'measured' && entry.validation?.passed === true) return { backend: entry.backend, components: entry.components, ...(entry.kernel ? { kernel: entry.kernel } : {}), status: 'measured' };
  const unavailable = /unavailable|no webgpu adapter|webgpu requires|EXT_color_buffer_float is required|not supported|missing.extension/i.test(String(entry.error ?? ''));
  return { backend: entry.backend, components: entry.components, ...(entry.kernel ? { kernel: entry.kernel } : {}), status: unavailable ? 'unavailable' : 'failed', error: errorText(entry.error ?? entry.status) };
}
async function fetchReport() {
  if (reportFetched) return;
  reportFetched = true;
  const report = await execute(() => window.__standingWavePhoneRun?.result ?? window.preflightReport?.() ?? null);
  if (report) finalReport.benchmark = report;
}
const onSignal = () => stop.abort(new Error('Interrupted'));
process.on('SIGINT', onSignal);
process.on('SIGTERM', onSignal);

try {
  const args = parseArgs();
  if (!args.device || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,180}$/.test(args.device)) throw new Error('Provide one exact catalog device ID with --device.');
  if (args.standard && args.quick) throw new Error('Choose either --quick or --standard.');
  const region = process.env.SAUCE_REGION ?? 'eu-central-1';
  if (!['eu-central-1', 'us-west-1'].includes(region)) throw new Error('SAUCE_REGION must be eu-central-1 or us-west-1.');
  if (!process.env.SAUCE_USERNAME || !process.env.SAUCE_ACCESS_KEY) throw new Error('Sauce credentials are missing. Use the encrypted-credential PowerShell wrapper.');
  authorization = `Basic ${Buffer.from(`${process.env.SAUCE_USERNAME}:${process.env.SAUCE_ACCESS_KEY}`).toString('base64')}`;
  secrets.push(authorization, authorization.slice(6));
  endpoint = `https://ondemand.${region}.saucelabs.com/wd/hub`;
  const standard = args.standard === true;
  const workload = args.workload ?? 'bare';
  if (!['bare', 'full', 'room', 'monster-floors'].includes(workload)) throw new Error('Choose --workload=bare|full|room|monster-floors.');
  const focusedFloors = workload === 'monster-floors', laboratory = workload === 'full' || focusedFloors;
  if (focusedFloors && (standard || args.kernel || args.quality || args.components || args.delivery === 'tunnel')) throw new Error('Monster floor checks use --backends with direct WebDriver delivery, without timing options.');
  if (workload === 'room' && (standard || args.backends || args.kernel || args.quality || args.components || (args.delivery && args.delivery !== 'webdriver'))) throw new Error('Room checks use --quick and automatic graphics with direct WebDriver delivery.');
  const delivery = args.delivery ?? 'webdriver';
  if (!['webdriver', 'tunnel'].includes(delivery)) throw new Error('Choose --delivery=webdriver or --delivery=tunnel.');
  const benchmarkUrl = delivery === 'tunnel' ? TUNNEL_URL : INLINE_ORIGIN;
  const backends = String(args.backends ?? 'webgpu,webgl2').split(',');
  const components = String(args.components ?? (standard || laboratory ? '3' : '1,3')).split(',').map(Number);
  if (backends.some((item) => !['webgpu', 'webgl2'].includes(item)) || new Set(backends).size !== backends.length
    || components.some((item) => ![1, 3].includes(item)) || new Set(components).size !== components.length) throw new Error('Invalid or repeated backend/component selection.');
  const kernel = String(args.kernel ?? (workload === 'full' ? 'fused' : 'baseline'));
  if (!['baseline', 'fused', 'temporal', 'temporal-packed', 'packed', ...(workload === 'full' ? ['partitioned', 'regions', 'regions-single', 'narrow', 'scalar', 'scalar-single', 'compact-regions', 'sparse-regions', 'rows2', 'rows2-sweep', 'lean', 'lean-sweep', 'vector', 'vector-temporal', 'vector-sweep', 'sweep'] : [])].includes(kernel)) throw new Error('Invalid kernel selection.');
  if (args.quality && (workload !== 'full' || !['desktop', 'phone'].includes(args.quality))) throw new Error('Rendering tiers apply only to the full solver: --quality=desktop|phone.');
  if (kernel.endsWith('sweep') && standard) throw new Error('Sweeps require --quick.');
  if ((kernel.startsWith('vector') || kernel.startsWith('lean')) && backends.some((backend) => backend !== 'webgl2')) throw new Error('Vector kernels require WebGL2.');
  if (kernel.startsWith('rows2') && backends.some((backend) => backend !== 'webgpu')) throw new Error('Rows2 requires WebGPU.');
  const options = { backends, components, kernel, warmupSeconds: standard ? 10 : 1, measuredSeconds: standard ? 60 : 2, runs: standard ? 3 : 1, deviceLabel: args.device, ...(args.quality ? { quality: args.quality } : {}) };
  if (backends.length * components.length * options.runs * (options.warmupSeconds + options.measuredSeconds) > 480) throw new Error('This workload exceeds the bounded session. Split standard runs by component or backend.');
  output = resolve(args.out ?? `artifacts/perf-preflight/sauce-${args.device}-${standard ? 'standard' : 'quick'}-${Date.now()}.json`);
  const manifestPath = resolve(args.manifest ?? (workload === 'room' ? 'artifacts/room-build/build-info.json' : laboratory ? 'artifacts/acoustic-lab-build/build-info.json' : 'artifacts/perf-preflight/dist/build-info.json'));
  const expected = JSON.parse(await readFile(manifestPath, 'utf8'));
  const build = await verifiedBuild(process.cwd(), dirname(manifestPath));
  if ((expected.source?.kind ?? 'bare') !== (workload === 'room' ? 'room-prototype' : laboratory ? 'acoustic-lab' : 'bare')) throw new Error('Build provenance does not match selected workload.');
  if (workload === 'full' && (components.length !== 1 || components[0] !== 3 || !['fused', 'packed', 'temporal', 'partitioned', 'regions', 'regions-single', 'narrow', 'scalar', 'scalar-single', 'compact-regions', 'sparse-regions', 'rows2', 'rows2-sweep', 'lean', 'lean-sweep', 'vector', 'vector-temporal', 'vector-sweep', 'sweep'].includes(kernel))) throw new Error('Full solver requires three components and a supported full kernel.');
  const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
  if (expected.schemaVersion !== 1 || expected.assetFingerprint !== hash(expected.assets) || expected.source?.fingerprint !== hash(expected.source?.files)) throw new Error('Expected benchmark manifest is invalid; rebuild the benchmark.');
  finalReport = { schemaVersion: 1, kind: `sauce-real-phone-${workload}-solver`, startedAt: startedAt.toISOString(),
    requested: { region, deviceId: args.device, mode: workload === 'room' ? 'controls' : focusedFloors ? 'correctness' : standard ? 'standard' : 'quick', ...(workload === 'room' ? { backend: 'automatic' } : options) },
    benchmarkUrl, delivery, expectedBuild: { commit: expected.source.commit, sourceFingerprint: expected.source.fingerprint, assetFingerprint: expected.assetFingerprint },
    harnessSha256: createHash('sha256').update(await readFile(new URL(import.meta.url))).digest('hex'),
    ...(workload === 'room' ? { roomHarnessSha256: createHash('sha256').update(await readFile(new URL('./room-check.mjs', import.meta.url))).digest('hex') } : {}),
    deliveryNote: delivery === 'webdriver' ? 'Verified built JS/CSS and benchmark body delivered through authenticated WebDriver into a fresh HTTPS example.com document. Manifest fetch is served from memory; other fetches disabled. This is GPU execution evidence, not production hosting/network acceptance.' : 'Private Sauce Connect tunnel to verified frozen HTTPS build.',
    status: 'starting', cleanup: { attempted: false, confirmed: false } };
  const catalogResponse = await request(`https://api.${region}.saucelabs.com/v1/rdc/devices`, 'GET');
  const catalog = Array.isArray(catalogResponse) ? catalogResponse : catalogResponse.devices ?? catalogResponse.value;
  if (!Array.isArray(catalog)) throw new Error('Sauce device catalog did not return a device list.');
  const selected = catalog.find((entry) => entry.id === args.device);
  if (!selected) throw new Error('The exact requested device ID is absent from this region’s catalog.');
  const os = String(selected.os ?? selected.operatingSystem ?? selected.platformName ?? args.platform ?? '');
  const platform = /android/i.test(os) ? 'Android' : /ios/i.test(os) ? 'iOS' : undefined;
  if (!platform || (args.platform && args.platform.toLowerCase() !== platform.toLowerCase())) throw new Error('Catalog platform is unknown or conflicts with --platform.');
  finalReport.device = { catalog: Object.fromEntries(['id', 'name', 'model', 'manufacturer', 'os', 'osVersion', 'operatingSystem', 'platformName', 'platformVersion']
    .filter((key) => ['string', 'number', 'boolean'].includes(typeof selected[key])).map((key) => [key, selected[key]])) };
  finalReport.jobName = `Standing Wave ${workload} solver ${platform} ${standard ? 'standard' : 'quick'} ${randomUUID()}`;
  const capabilities = { platformName: platform, browserName: platform === 'Android' ? 'Chrome' : 'Safari',
    acceptInsecureCerts: false, 'appium:deviceName': args.device,
    'appium:automationName': platform === 'Android' ? 'UiAutomator2' : 'XCUITest', 'appium:newCommandTimeout': 90,
    'sauce:options': { ...(delivery === 'tunnel' ? { tunnelName: 'standing-wave-preflight' } : {}), name: finalReport.jobName, appiumVersion: 'appium3-2026-10', public: 'private' } };
  log({ status: 'requesting-exact-device', device: args.device, platform, region, mode: finalReport.requested.mode });
  creationAttempted = true;
  const created = await request(`${endpoint}/session`, 'POST', { capabilities: { alwaysMatch: capabilities, firstMatch: [{}] } }, 180_000);
  const sessionIdentifier = created.value?.sessionId ?? created.sessionId;
  if (typeof sessionIdentifier !== 'string' || !sessionIdentifier) throw new Error('Session creation returned no usable session identifier.');
  ownedSession = sessionIdentifier;
  secrets.push(ownedSession);
  if (created.value?.capabilities?.acceptInsecureCerts === true) throw new Error('Provider enabled insecure certificate acceptance despite the explicit false capability.');
  finalReport.device.returned = identity(created.value?.capabilities ?? created.value ?? {});
  await command('POST', '/timeouts', { implicit: 0, pageLoad: 60_000, script: 20_000 });
  await command('POST', '/url', { url: benchmarkUrl }, 90_000);
  if (delivery === 'webdriver') {
    const decode = (path) => Buffer.from(build.bytes.get(path)).toString('utf8');
    const body = decode(workload === 'room' ? 'room.html' : 'index.html').match(/<body>([\s\S]*?)<\/body>/i)?.[1];
    const scripts = build.info.assets.filter((entry) => entry.path.endsWith('.js'));
    const styles = build.info.assets.filter((entry) => entry.path.endsWith('.css'));
    if (!body || scripts.length !== 1 || styles.length !== 1) throw new Error('Inline delivery requires the audited single-script/single-style build.');
    await execute((payload) => {
      document.head.innerHTML = '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><title>Standing Wave benchmark</title>';
      document.body.innerHTML = payload.body;
      const style = document.createElement('style'); style.textContent = payload.css; document.head.append(style);
      window.fetch = (input) => input === './build-info.json'
        ? Promise.resolve(new Response(JSON.stringify(payload.manifest), { headers: { 'Content-Type': 'application/json' } }))
        : Promise.reject(new Error('Network requests disabled for injected benchmark.'));
    }, [{ body, css: decode(styles[0].path), manifest: expected }]);
    await command('POST', '/execute/sync', { script: decode(scripts[0].path), args: [] });
    finalReport.deliveredAssets = build.info.assets;
  }
  let page;
  const readinessDeadline = Math.min(Date.now() + 60_000, deadline - CLEANUP_RESERVE_MS);
  do {
    page = await execute((room) => ({ readyState: document.readyState, secureContext: window.isSecureContext,
      origin: location.origin, hasBenchmark: room ? typeof window.roomPrototype?.snapshot === 'function' : typeof window.runPreflight === 'function', visibility: document.visibilityState,
      userAgent: navigator.userAgent, webgpuExposed: !!navigator.gpu }), [workload === 'room']);
    if (page?.hasBenchmark) break;
    await sleep(2000, undefined, { signal: stop.signal });
  } while (Date.now() < readinessDeadline);
  finalReport.page = page;
  if (!page?.secureContext || page.origin !== new URL(benchmarkUrl).origin || !page.hasBenchmark || page.visibility !== 'visible') throw new Error('The trusted HTTPS benchmark is not ready, visible, or in a secure context.');
  if (workload === 'room') {
    finalReport.phase = 'checking-room'; finalReport.room = { passed: false };
    try { await checkRoom(command, execute, finalReport.room, platform, async (label) => {
      const path = output.replace(/\.json$/, '') + `-${label}.png`;
      const bytes = Buffer.from(await command('GET', '/screenshot'), 'base64');
      await mkdir(dirname(path), { recursive: true }); await writeFile(path, bytes);
      (finalReport.room.captures ??= []).push({ label, path, sha256: createHash('sha256').update(bytes).digest('hex') });
    }); }
    finally { finalReport.buildMatches = manifestsMatch(finalReport.room.buildInfo, expected); }
    if (!finalReport.buildMatches) throw new Error('Room build identity mismatch.');
    finalReport.status = 'completed'; exitCode = 0;
  } else {
  finalReport.phase = 'starting-workload';
  log({ status: 'starting-workload', device: args.device, workload });
  await execute((runOptions, focusedFloors) => {
    window.__standingWavePhoneRun = { done: false };
    setTimeout(() => { Promise.resolve().then(async () => {
      if (!focusedFloors) return window.runPreflight(runOptions);
      let hiddenDuringRun = document.visibilityState !== 'visible';
      const hidden = () => { if (document.visibilityState !== 'visible') hiddenDuringRun = true; };
      document.addEventListener('visibilitychange', hidden);
      try {
        const buildInfo = await fetch('./build-info.json').then((response) => response.json()), checks = [];
        for (const backend of runOptions.backends) checks.push(await window.acousticLab.checkMonsterFloors(backend));
        return { kind: 'monster-floors', buildInfo, checks, hiddenDuringRun, canceled: false };
      } finally { document.removeEventListener('visibilitychange', hidden); }
    }).then((result) => {
      window.__standingWavePhoneRun.result = result; window.__standingWavePhoneRun.done = true;
    }, (error) => { window.__standingWavePhoneRun.error = String(error); window.__standingWavePhoneRun.done = true; }); }, 1000);
    return { started: true };
  }, [options, focusedFloors]);
  finalReport.status = 'running';
  finalReport.phase = 'polling-workload';
  while (true) {
    const progress = await execute(() => ({ done: window.__standingWavePhoneRun?.done === true,
      error: window.__standingWavePhoneRun?.error ?? null, readyState: document.readyState,
      visibility: document.visibilityState, pageStatus: document.getElementById('status')?.textContent ?? '',
      cases: (window.preflightReport?.()?.cases ?? []).map((entry) => ({ backend: entry.backend, components: entry.components, ...(entry.kernel ? { kernel: entry.kernel } : {}), status: entry.status,
        trials: entry.trials.map((trial) => ({ run: trial.run, status: trial.status, frames: trial.samples?.length ?? 0 })) })) }));
    log({ status: 'phone-progress', device: args.device, ...progress });
    if (progress.done) {
      await fetchReport();
      if (progress.error) throw new Error(`Phone benchmark failed: ${redact(progress.error)}`);
      break;
    }
    budget(POLL_MS);
    await sleep(POLL_MS, undefined, { signal: stop.signal });
  }
  if (!finalReport.benchmark) throw new Error('The benchmark completed without a report.');
  finalReport.buildMatches = manifestsMatch(finalReport.benchmark.buildInfo, expected);
  if (focusedFloors) {
    const checks = finalReport.benchmark.checks;
    const complete = finalReport.buildMatches && !finalReport.benchmark.hiddenDuringRun && !finalReport.benchmark.canceled
      && Array.isArray(checks) && checks.length === backends.length && checks.every((entry, i) => entry.backend === backends[i] && entry.passed === true);
    finalReport.correctnessPassed = complete;
    finalReport.status = complete ? 'completed' : 'failed-correctness'; exitCode = complete ? 0 : 2;
  } else {
  finalReport.caseOutcomes = finalReport.benchmark.cases.map(outcome);
  const complete = finalReport.buildMatches && !finalReport.benchmark.canceled && !finalReport.benchmark.hiddenDuringRun
    && finalReport.caseOutcomes.length === (workload === 'full' ? backends.reduce((sum, backend) => sum + fullKernelSequence(backend, kernel).length, 0) : backends.length * components.length)
    && finalReport.caseOutcomes.every((entry) => entry.status === 'measured')
    && (workload !== 'full' || backends.flatMap((backend) => fullKernelSequence(backend, kernel).map((kernel) => ({ backend, kernel }))).every((expectedCase, i) => finalReport.benchmark.cases[i]?.backend === expectedCase.backend && finalReport.benchmark.cases[i]?.kernel === expectedCase.kernel));
  finalReport.status = complete ? 'completed' : 'incomplete-or-unavailable';
  exitCode = complete ? 0 : 2;
  }
  }
} catch (error) {
  if (finalReport) { finalReport.status = 'failed'; finalReport.error = errorText(error); }
  else log({ status: 'failed-before-session', error: errorText(error) });
  exitCode = stop.signal.aborted ? 130 : 1;
  if (ownedSession && !reportFetched && !stop.signal.aborted && Date.now() < deadline - CLEANUP_RESERVE_MS) {
    try { await fetchReport(); } catch { /* The primary failure is retained; cleanup must proceed. */ }
  }
} finally {
  if (ownedSession) {
    if (finalReport) finalReport.cleanup.attempted = true;
    try {
      await request(`${endpoint}/session/${encodeURIComponent(ownedSession)}`, 'DELETE', undefined, Math.max(1000, Math.min(30_000, deadline - Date.now())), true);
      if (finalReport) finalReport.cleanup.confirmed = true;
    } catch (error) {
      if (finalReport) finalReport.cleanup.error = errorText(error);
      exitCode = 1;
    }
  } else if (finalReport && creationAttempted) {
    finalReport.cleanup.note = 'No session identifier returned; deletion could not be targeted. Session creation outcome may be unknown.';
    // The unique name was sent with this attempt only. Never stop a merely
    // similar job or mistake RDC's placeholder end timestamp for termination.
    try {
      const base = `https://api.${finalReport.requested.region}.saucelabs.com/v1/rdc/jobs`;
      const inventory = await request(`${base}?limit=100`, 'GET', undefined, 8000, true);
      const matches = (inventory.entities ?? []).filter((job) => job.name === finalReport.jobName);
      if (matches.length === 1 && typeof matches[0].id === 'string') {
        let job = matches[0]; secrets.push(job.id);
        finalReport.cleanup.attempted = true; finalReport.cleanup.strategy = 'Exact unique job-name recovery';
        if (!endedRdcJob(job)) await request(`${base}/${encodeURIComponent(job.id)}/stop`, 'PUT', undefined, 8000, true);
        for (let attempt = 0; attempt < 3 && !endedRdcJob(job); attempt++) {
          await sleep(500); job = await request(`${base}/${encodeURIComponent(matches[0].id)}`, 'GET', undefined, 3000, true);
        }
        finalReport.cleanup.confirmed = endedRdcJob(job);
        finalReport.cleanup.note = finalReport.cleanup.confirmed ? 'Owned RDC job has terminal status and an end timestamp.' : 'Owned job still lacks confirmed terminal status.';
      } else {
        finalReport.cleanup.error = 'No unique owned RDC job found; cleanup remains unconfirmed.';
      }
    } catch (error) { finalReport.cleanup.error = errorText(error); }
  }
  if (finalReport && output) {
    finalReport.finishedAt = new Date().toISOString();
    finalReport.wallMs = Date.now() - startedAt.getTime();
    await mkdir(dirname(output), { recursive: true });
    await writeFile(output, `${JSON.stringify(safeObject(finalReport), null, 2)}\n`);
    log({ output, status: finalReport.status, buildMatches: finalReport.buildMatches ?? false,
      device: finalReport.device, cases: finalReport.caseOutcomes ?? [], cleanup: finalReport.cleanup, error: finalReport.error });
  }
  authorization = undefined; ownedSession = undefined;
  process.removeListener('SIGINT', onSignal); process.removeListener('SIGTERM', onSignal);
  process.exitCode = exitCode;
}
