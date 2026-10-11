import './style.css';
import { createWebGPUBackend } from './webgpu';
import { createWebGLBackend } from './webgl';
import { compareState, cpuSteps, initialState, percentiles, stateStats, validationState } from './model';
import { FULL_CONFIG, SUBSTEPS } from './types';
import type { FieldConfig, FieldState, FrameTiming, Kernel, SolverBackend } from './types';
import type { BuildInfo } from './provenance';

type BackendName = 'webgpu' | 'webgl2';
interface Options { backends?: BackendName[]; components?: (1 | 3)[]; kernel?: Kernel; warmupSeconds?: number; measuredSeconds?: number; runs?: number; deviceLabel?: string }
const node = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
let stopped = false;
let running = false;
let lastReport: Record<string, unknown> | undefined;
let hiddenDuringRun = false;
document.addEventListener('visibilitychange', () => { if (running && document.hidden) hiddenDuringRun = true; });
const status = (text: string) => { node('status').textContent = text; };
function canvas() { const element = document.createElement('canvas'); element.width = 1; element.height = 1; node('canvases').append(element); return element; }
async function create(name: BackendName, config: FieldConfig, input: FieldState = initialState(config)) {
  const element = canvas();
  try {
    const backend: SolverBackend = await (name === 'webgpu' ? createWebGPUBackend : createWebGLBackend)(element, config, input);
    return { backend, cleanup() { backend.dispose(); element.remove(); } };
  } catch (error) { element.remove(); throw error; }
}

export async function runPreflight(options: Options = {}) {
  if (running) throw new Error('A benchmark is already running.');
  const warmupSeconds = options.warmupSeconds ?? 10;
  const measuredSeconds = options.measuredSeconds ?? 60;
  const runs = options.runs ?? 3;
  const kernel = options.kernel ?? 'baseline';
  if (!['baseline', 'fused', 'temporal', 'temporal-packed', 'packed'].includes(kernel)) throw new Error('Invalid benchmark kernel.');
  if (!(warmupSeconds >= 0 && warmupSeconds <= 60 && measuredSeconds >= 1 && measuredSeconds <= 120 && Number.isInteger(runs) && runs >= 1 && runs <= 3)) throw new Error('Invalid benchmark duration.');
  const buildResponse = await fetch('./build-info.json', { cache: 'no-store' });
  if (!buildResponse.ok) throw new Error('Build provenance is missing. Build the benchmark before running it.');
  const buildInfo = await buildResponse.json() as BuildInfo;
  if (buildInfo.schemaVersion !== 1 || !buildInfo.source?.fingerprint || !buildInfo.assetFingerprint) throw new Error('Invalid benchmark build provenance.');
  if (running) throw new Error('A benchmark is already running.');
  running = true; stopped = false; hiddenDuringRun = document.hidden;
  node<HTMLButtonElement>('run').disabled = true; node<HTMLButtonElement>('stop').disabled = false;
  const cases: Record<string, unknown>[] = [];
  const report = {
    schemaVersion: 2, kind: 'bare-solver-feasibility-only', createdAt: new Date().toISOString(), buildInfo,
    fixtureVersion: 'normalized-rigid-staggered-v1', configuration: FULL_CONFIG, substepsPerFrame: SUBSTEPS,
    kernel, passesPerFrame: kernel.startsWith('temporal') ? 7 : kernel !== 'baseline' ? 14 : 28, targetFrameMs: 16.7, targetFramesPerSecond: 60,
    warmupSeconds, measuredSeconds, runs, standardDuration: warmupSeconds === 10 && measuredSeconds === 60 && runs === 3,
    timing: 'Uncapped serial batches: CPU submission and GPU-completed wall time, not requestAnimationFrame presentation. gpuMs is an optional GPU API timestamp interval; adapter metadata determines hardware versus software. No dropped simulation steps.',
    omittedWork: ['PML/absorption auxiliary state', 'material coefficients/edits', 'source injection', 'sensors/readback history', 'field/scene drawing', 'audio', 'gameplay'],
    acceptance: 'Exploratory only. Small-grid CPU parity does not pass R1. Cannot pass R3/T2 or establish target-device performance from Colab/SwiftShader.',
    timingOverhead: 'Completion wall time includes synchronization scheduling. Batch throughput also includes timestamp readback and error checks; a failed bare budget can reflect harness overhead.',
    device: { label: options.deviceLabel ?? 'unidentified', userAgent: navigator.userAgent, secureContext: isSecureContext, hardwareConcurrency: navigator.hardwareConcurrency, devicePixelRatio, viewport: { width: innerWidth, height: innerHeight } },
    cases, canceled: false, hiddenDuringRun: false,
  };
  lastReport = report;
  try {
    for (const name of options.backends ?? ['webgpu', 'webgl2']) for (const components of options.components ?? [1, 3]) {
      if (stopped) break;
      const entry: Record<string, unknown> = { backend: name, components, status: 'running', trials: [] };
      cases.push(entry);
      try {
        status(`${name}, ${components} component(s): validating numerical execution…`);
        const small = { width: 19, height: 13, components, lambda: FULL_CONFIG.lambda, kernel };
        const validationFrames = 72;
        const input = validationState(small);
        const expected = cpuSteps(small, input, SUBSTEPS * validationFrames);
        const validation = await create(name, small, input);
        try {
          entry.validation = {
            configuration: small, acousticSteps: SUBSTEPS * validationFrames, metadata: validation.backend.metadata,
            input: 'broadband-xorshift32-4a73bc91',
            scope: '19x13 homogeneous rigid grid, broadband initial p/v, 1008 steps against a Float32 CPU reference; not R1 or full-solver validation',
            passed: false,
          };
          for (let frame = 0; frame < validationFrames; frame++) await validation.backend.stepFrame();
          const parity = compareState(expected, await validation.backend.readState());
          Object.assign(entry.validation as Record<string, unknown>, parity);
          if (!parity.passed) throw new Error(`Exploratory CPU comparison failed: relative error ${parity.relativeError}.`);
        } finally { validation.cleanup(); }
        for (let run = 1; run <= runs && !stopped; run++) {
          const config = { ...FULL_CONFIG, components, kernel };
          const owned = await create(name, config);
          const timings: FrameTiming[] = [];
          let measuredStart = 0;
          let measuredDurationMs = 0;
          const trial: Record<string, unknown> = {
            run, configuration: config, metadata: owned.backend.metadata, status: 'running',
            stateBytes: owned.backend.stateBytes, logicalBytesPerCellStep: owned.backend.logicalBytesPerCellStep,
            samples: timings,
          };
          (entry.trials as unknown[]).push(trial);
          try {
            entry.stateBytes = owned.backend.stateBytes;
            entry.logicalBytesPerCellStep = owned.backend.logicalBytesPerCellStep;
            entry.logicalTrafficAt60HzGBps = owned.backend.logicalBytesPerCellStep * config.width * config.height * 840 / 1e9;
            entry.trafficNote = 'Shader-level requested loads/stores, not measured DRAM bandwidth; caches and vector padding affect traffic.';
            status(`${name}, ${components} component(s), run ${run}/${runs}: warming up ${warmupSeconds}s…`);
            const warmupStart = performance.now();
            let warmupFrames = 0;
            while (!stopped && performance.now() - warmupStart < warmupSeconds * 1000) { await owned.backend.stepFrame(); warmupFrames++; }
            const actualWarmupMs = performance.now() - warmupStart;
            status(`${name}, ${components} component(s), run ${run}/${runs}: measuring ${measuredSeconds}s…`);
            measuredStart = performance.now();
            while (!stopped && performance.now() - measuredStart < measuredSeconds * 1000) timings.push(await owned.backend.stepFrame());
            measuredDurationMs = performance.now() - measuredStart;
            const finalState = stateStats(await owned.backend.readState());
            if (!finalState.finite || finalState.peak === 0) throw new Error('Full-size solver state is non-finite or identically zero.');
            if (!stopped && timings.length === 0) throw new Error('No completed measurement batches.');
            if (timings.length > 0) {
              const completion = percentiles(timings.map((x) => x.completionMs));
              const completedFramesPerSecond = timings.length * 1000 / measuredDurationMs;
              const gpu = timings.flatMap((x) => x.gpuMs === null ? [] : [x.gpuMs]);
              Object.assign(trial, { status: stopped ? 'canceled' : 'measured', warmupFrames, actualWarmupMs, measuredDurationMs,
                frames: timings.length, acousticSteps: timings.length * SUBSTEPS, completedFramesPerSecond,
                completedAcousticStepsPerSecond: completedFramesPerSecond * SUBSTEPS,
                submitMs: percentiles(timings.map((x) => x.submitMs)), completionMs: completion,
                gpuMs: gpu.length ? percentiles(gpu) : null, gpuTimingSamples: gpu.length,
                overBudgetBatches: timings.filter((x) => x.completionMs > 16.7).length,
                bareBudgetMet: !stopped && !hiddenDuringRun && completion.p95 <= 16.7 && completedFramesPerSecond >= 60,
                finalState, finalStateScope: 'Complete p/vx/vy readback checked for finite values and a nonzero combined peak; not a full-grid accuracy or stability proof.' });
            }
          } catch (error) {
            trial.status = 'failed'; trial.error = error instanceof Error ? error.message : String(error);
            throw error;
          } finally { owned.cleanup(); }
        }
        entry.status = stopped ? 'canceled' : 'measured';
      } catch (error) { entry.status = 'failed-or-unavailable'; entry.error = error instanceof Error ? error.message : String(error); }
      node('results').textContent = JSON.stringify(cases.map(({ trials, ...entry }) => ({ ...entry, trials: (trials as Record<string, unknown>[]).map(({ samples: _samples, ...trial }) => { void _samples; return trial; }) })), null, 2);
    }
  } finally {
    report.canceled = stopped; report.hiddenDuringRun = hiddenDuringRun;
    running = false; node<HTMLButtonElement>('run').disabled = false; node<HTMLButtonElement>('stop').disabled = true; node<HTMLButtonElement>('download').disabled = false;
    status(stopped ? 'Stopped. Partial results are preserved.' : 'Finished. Download the report; results are exploratory, not release acceptance.');
  }
  return report;
}

declare global { interface Window { runPreflight: typeof runPreflight; preflightReport: () => typeof lastReport } }
window.runPreflight = runPreflight;
window.preflightReport = () => lastReport;
node('stop').addEventListener('click', () => { stopped = true; });
node('run').addEventListener('click', () => {
  const backend = node<HTMLSelectElement>('backend').value;
  const components = node<HTMLSelectElement>('components').value;
  const quick = node<HTMLSelectElement>('mode').value === 'quick';
  const kernel = node<HTMLSelectElement>('kernel').value as Kernel;
  void runPreflight({ kernel, backends: backend === 'all' ? ['webgpu', 'webgl2'] : [backend as BackendName], components: components === 'all' ? [1, 3] : [Number(components) as 1 | 3], warmupSeconds: quick ? 1 : 10, measuredSeconds: quick ? 2 : 60, runs: quick ? 1 : 3, deviceLabel: node<HTMLInputElement>('device-label').value }).catch((error: unknown) => { status(String(error)); });
});
node('download').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(lastReport, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a'); link.href = url; link.download = 'standing-wave-gpu-preflight.json'; link.click();
  setTimeout(() => { URL.revokeObjectURL(url); }, 1000);
});
