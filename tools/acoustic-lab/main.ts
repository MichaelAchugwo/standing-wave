import { checkMonsterFloors } from './monster-floors';
import { checkRoomGlass } from './room-glass';
import { checkBellRoom } from './bell-room';
import { checkHandBell } from './hand-bell';
import { checkChapter7 } from './chapter7';
import { checkChapter4 } from './chapter4';
import { checkChapter5 } from './chapter5';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import type { AcousticSnapshot, SourceIncrement } from '../../src/acoustics/cpu/solver';
import { WebGpuAcoustics } from '../../src/acoustics/gpu/webgpu';
import { WebGlAcoustics } from '../../src/acoustics/gpu/webgl';
import type { SensorPoint } from '../../src/acoustics/sensors';
import type { AcousticBatchTiming } from '../../src/acoustics/gpu/timing';
import { AcousticTicks } from '../../src/acoustics/tick';
import { fullKernelSequence } from './kernels';
import { playerComparison } from './player';
import { monsterComparison } from './monster';
import { encounterComparison } from './encounter';
import { checkReveal } from './reveal-check';
import './style.css';
import { AmbientBackend, AmbientSources } from '../../src/world/ambient';
import { barrierComparison } from './barriers';
import { checkBarrierVariants } from './barrier-variants';

export async function parity(backend: 'webgpu' | 'webgl2' = 'webgpu', temporal = false, offscreen = false, partition = false, regions = false, workgroupRows: 1 | 2 | 4 = 4, scalar = false, compact = false, packed = false, sparse = false, vector = false, lean = false) {
  const adapter = backend === 'webgpu' ? await navigator.gpu?.requestAdapter() : undefined;
  if (backend === 'webgpu' && !adapter) throw new Error('No WebGPU adapter for full solver parity.');
  const device = await adapter?.requestDevice();
  const errors: string[] = [];
  device?.addEventListener('uncapturederror', (event) => errors.push(event.error.message));
  const canvas = document.createElement('canvas');
  document.body.append(canvas);
  const create = (snapshot: AcousticSnapshot, sensors: readonly SensorPoint[]) => device
    ? WebGpuAcoustics.create(device, snapshot, sensors, workgroupRows, packed) : Promise.resolve(new WebGlAcoustics(canvas, snapshot, sensors, temporal, partition, compact, regions, scalar, sparse, vector, lean));
  const scenes = [];
  try {
    for (const variant of ['rigid', 'materials-halo', 'periodic'] as const) {
      document.querySelector('main')!.textContent = `Checking ${backend} ${variant}`;
      const config = { width: 40, height: 32, components: 3 as const, halo: variant === 'materials-halo' ? 4 : 0,
        boundary: variant === 'periodic' ? 'periodic' as const : 'rigid' as const };
      const ids = new Uint8Array(config.width * config.height);
      if (variant === 'materials-halo') for (let y = 6; y < 26; y++) for (let x = 18; x < 36; x++) ids[y * config.width + x] = 1 + Math.floor((x - 18) / 3);
      const cpu = new CpuAcoustics(config, ids);
      const ambient = new AmbientSources([
        { id: 'drip', kind: 'drip', cell: 10 * config.width + 10, firstStep: 17, periodSteps: 280, durationSteps: 70, frequency: 24, amplitude: 0.003 },
        { id: 'machine', kind: 'machine', cell: 11 * config.width + 10, firstStep: 0, amplitude: 0.003, seed: 1234 },
      ], { ...config, materials: ids });
      let seed = 0x2795bced;
      const random = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 0x1_0000_0000 - 0.5; };
      const pressure = Float32Array.from(cpu.state.p, () => 0.04 * random()); pressure[10 * config.width + 10] = 1;
      cpu.initializePressure(pressure);
      for (const name of ['vx', 'vy'] as const) for (let j = 0; j < cpu.state[name].length; j++) cpu.state[name][j] = 0.01 * random();
      cpu.setMaterials(ids);
      const sensors = [{ x: 10.375, y: 10.625 }, { x: 3.25, y: 2.5 }, { x: 25, y: 15 }];
      let gpu = await create(cpu.snapshot(), sensors);
      await gpu.presentOn(canvas, 320, 180, offscreen);
      let maxError = 0, sensorError = 0, attributionError = 0, location = '', samples = 0;
      const started = performance.now();
      try {
        while (cpu.stepIndex < 1000) {
          const count = Math.min(14, 1000 - cpu.stepIndex, 500 - cpu.stepIndex > 0 ? 500 - cpu.stepIndex : 14);
          const steps: SourceIncrement[][] = [], expected: number[] = [], expectedAttribution: number[] = [];
          for (let k = 0; k < count; k++) {
            const t = cpu.stepIndex;
            const sourceCell = 10 * config.width + 10 + (t >= 250 && t < 750 ? 1 : 0);
            const sources = [
              { cell: sourceCell, component: t % 3, value: Math.fround(0.005 * Math.sin(t * 0.13)) },
              { cell: sourceCell, component: t % 3, value: Math.fround(0.002 * Math.cos(t * 0.17)) },
              ...(t % 17 < 10 ? [{ cell: config.width + 1, component: 2, value: Math.fround(0.001 * Math.sin(t * 0.07)) }] : []),
            ];
            steps.push(sources); cpu.advance([...sources, ...ambient.at(t)]);
            for (const sensor of sensors) { expected.push(cpu.sample(sensor.x, sensor.y)); for (let c = 0; c < 3; c++) expectedAttribution.push(cpu.sample(sensor.x, sensor.y, c)); }
          }
          const block = await new AmbientBackend(gpu, ambient).advance(steps);
          if (block.attribution?.components !== 3 || block.attribution.pressure.length !== expectedAttribution.length) throw new Error('Missing physical attribution samples.');
          block.attribution.pressure.forEach((value, i) => { attributionError = Math.max(attributionError, Math.abs(value - expectedAttribution[i]!)); });
          if (!gpu.lastTiming || Object.values(gpu.lastTiming).some((value) => value !== null && (!Number.isFinite(value) || value < 0))) throw new Error('Invalid host batch timing.');
          if (block.firstStep !== cpu.stepIndex - count + 1 || block.count !== count) throw new Error('Incorrect sensor timestamps.');
          block.pressure.forEach((value, i) => { sensorError = Math.max(sensorError, Math.abs(value - expected[i]!)); }); samples += block.pressure.length;
          if (cpu.stepIndex === 500 || cpu.stepIndex === 1000) {
            const snapshot = await gpu.snapshot();
            for (const name of ['p', 'vx', 'vy', 'px', 'py'] as const) for (let j = 0; j < cpu.state[name].length; j++) {
              const error = Math.abs(snapshot.state[name][j]! - cpu.state[name][j]!);
              if (error > maxError) { maxError = error; location = `${name}[${j}] at ${cpu.stepIndex}`; }
            }
            if (cpu.stepIndex === 500 && variant === 'materials-halo') {
              // Checkpoint geometry edits clear every source class and halo field coherently.
              ids[10 * config.width + 20] = 0; ids[12 * config.width + 12] = 1;
              cpu.setMaterials(ids);
              const gpuEdit = CpuAcoustics.restore(snapshot); gpuEdit.setMaterials(ids);
              gpu.destroy(); gpu = await create(gpuEdit.snapshot(), sensors);
              await gpu.presentOn(canvas, 320, 180, offscreen);
            }
          }
        }
        scenes.push({ variant, worldSources: ['drip', 'machine'], steps: cpu.stepIndex, cpuReferencePeak: 1, maxRelativeError: maxError, sensorMaxRelativeError: sensorError, attributionMaxRelativeError: attributionError,
          location, samples, durationMs: performance.now() - started, passed: maxError <= 0.001 && sensorError <= 0.001 && attributionError <= 0.001 });
      } finally { gpu.destroy(); }
    }
    const player = await playerComparison(async (snapshot, sensors) => {
      const solver = await create(snapshot, sensors);
      try { await solver.presentOn(canvas, 320, 180, offscreen); return solver; } catch (error) { solver.destroy(); throw error; }
    });
    const monster = await monsterComparison(create);
    const encounter = await encounterComparison(create);
    const barriers = await barrierComparison(create);
    const gl = backend === 'webgl2' ? canvas.getContext('webgl2') : null;
    const debug = gl?.getExtension('WEBGL_debug_renderer_info');
    return { backend, temporal, partition, regions, scalar, compact, packed: backend === 'webgpu' ? packed : undefined, sparse, vector, lean, workgroupRows: backend === 'webgpu' ? workgroupRows : undefined, presentation: offscreen ? 'offscreen GPU texture, no canvas presentation' : 'canvas', adapter: adapter ? { vendor: adapter.info.vendor, architecture: adapter.info.architecture, device: adapter.info.device, description: adapter.info.description }
      : { renderer: gl?.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER) as string },
      userAgent: navigator.userAgent, scenes, player, monster, encounter, barriers, errors, passed: scenes.every((scene) => scene.passed) && player.passed && monster.passed && encounter.passed && barriers.passed && errors.length === 0 };
  } finally { device?.destroy(); if (backend === 'webgl2') canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext(); canvas.remove(); }
}
interface LabOptions { backends: ('webgpu' | 'webgl2')[]; components: number[]; kernel: string; warmupSeconds: number; measuredSeconds: number; runs: number; deviceLabel?: string; offscreen?: boolean; quality?: 'desktop' | 'phone' }
interface Trial { run: number; status: string; samples: number[]; hostPhases: AcousticBatchTiming[]; completedSteps: number; durationMs: number; batchesPerSecond: number; p95Ms: number; solverBudgetMet: boolean }
interface LabCase { backend: string; kernel: string; components: number; status: string; validation?: Awaited<ReturnType<typeof parity>>; error?: string; trials: Trial[]; finalPeaks?: number[] }
let lastReport: { kind: string; buildInfo: unknown; hiddenDuringRun: boolean; canceled: boolean; cases: LabCase[]; options: LabOptions; workload: unknown } | undefined;
let running = false;
export async function runFullSolver(options: LabOptions) {
  if (running) throw new Error('Full solver test already running.');
  if (options.quality !== undefined && !['desktop', 'phone'].includes(options.quality)) throw new Error('Invalid rendering tier.');
  if (options.components.length !== 1 || options.components[0] !== 3 || !options.backends.length
    || options.backends.some((value) => !['webgpu', 'webgl2'].includes(value)) || new Set(options.backends).size !== options.backends.length
    || !['fused', 'temporal', 'packed', 'partitioned', 'regions', 'regions-single', 'narrow', 'scalar', 'scalar-single', 'compact-regions', 'sparse-regions', 'rows2', 'rows2-sweep', 'lean', 'lean-sweep', 'vector', 'vector-temporal', 'vector-sweep', 'sweep'].includes(options.kernel) || !Number.isInteger(options.runs) || options.runs < 1 || options.runs > 3
    || !Number.isFinite(options.warmupSeconds) || options.warmupSeconds < 0 || options.warmupSeconds > 60
    || !Number.isFinite(options.measuredSeconds) || options.measuredSeconds < 1 || options.measuredSeconds > 120) throw new Error('Invalid full solver options.');
  if (options.kernel.endsWith('sweep') && (options.runs !== 1 || options.measuredSeconds > 5 || options.warmupSeconds > 2)) throw new Error('Kernel sweeps are short diagnostics only.');
  if ((options.kernel.startsWith('vector') || options.kernel.startsWith('lean')) && options.backends.some((backend) => backend !== 'webgl2')) throw new Error('Vector kernels require WebGL2.');
  if (options.kernel.startsWith('rows2') && options.backends.some((backend) => backend !== 'webgpu')) throw new Error('Rows2 requires WebGPU.');
  const response = await fetch('./build-info.json'); if (!response.ok) throw new Error('Missing full solver provenance.');
  const buildInfo = await response.json();
  if (buildInfo.source?.kind !== 'acoustic-lab') throw new Error('Wrong build scope for full solver.');
  running = true;
  const portrait = innerHeight > innerWidth;
  const renderWidth = options.quality === 'phone' ? (portrait ? 540 : 960) : 1920;
  const renderHeight = options.quality === 'phone' ? (portrait ? 960 : 540) : 1080;
  const hidden = () => { if (document.visibilityState !== 'visible' && lastReport) lastReport.hiddenDuringRun = true; };
  document.addEventListener('visibilitychange', hidden);
  lastReport = { kind: 'full-acoustic-solver', buildInfo, options, hiddenDuringRun: document.visibilityState !== 'visible', canceled: false, cases: [],
    workload: { width: 704, height: 576, components: 3, halo: 32, stepsPerBatch: 14, sampleRate: 840, precision: 'Float32', renderWidth, renderHeight,
      renderingTier: options.quality ?? 'desktop', viewport: [innerWidth, innerHeight], devicePixelRatio,
      phaseTimingMethod: 'Host performance.now: submission includes source packing, uploads, command encoding and possible driver stalls; completion wait includes GPU work, transfers and browser scheduling; sensor decode includes host transfer, interpolation and checks. Optional WebGPU timestamps describe pass intervals, which may overlap and are not additive exclusive costs. Span, overlap, render tail and starts relative to the earliest pass start are recorded. Render tail is an interval after compute, not exclusive rendering cost. WebGL elapsed queries require EXT_disjoint_timer_query_webgl2, available results and a non-disjoint clock; unavailable intervals are null. Timer readback is included in completion. No phase is subtracted from acceptance.',
      sourcesPerStep: 6, sensors: 4, includes: ['all passive materials', 'split PML', 'ordered live source samples', 'every-substep total-field sensors', 'field visualization at declared rendering tier', 'actual GPU completion'],
      excludes: ['gameplay', 'audio processing', 'moving geometry during timed trials', 'thermal qualification beyond recorded duration'],
      acceptance: 'Full physical solver timing only. This does not establish complete gameplay or R3/T2 acceptance.' } };
  try {
    for (const backend of options.backends) for (const kernel of fullKernelSequence(backend, options.kernel)) {
      const entry: LabCase = { backend, kernel, components: 3, status: 'validating', trials: [] }; lastReport.cases.push(entry);
      try {
        const temporal = backend === 'webgl2' && ['temporal', 'partitioned', 'regions', 'scalar', 'compact-regions', 'sparse-regions', 'vector-temporal'].includes(kernel), vector = kernel === 'vector' || kernel === 'vector-temporal', sparse = kernel === 'sparse-regions', compact = kernel === 'compact-regions', scalar = backend === 'webgl2' && kernel.startsWith('scalar'), regions = backend === 'webgl2' && (kernel.startsWith('regions') || scalar || compact || sparse), partition = backend === 'webgl2' && (kernel === 'partitioned' || regions);
        entry.validation = await parity(backend, temporal, options.offscreen === true, partition, regions, kernel === 'narrow' ? 1 : kernel === 'rows2' ? 2 : 4, scalar, compact, kernel === 'packed', sparse, vector, kernel === 'lean');
        if (!entry.validation.passed) throw new Error('Full CPU parity failed.');
        const config = { width: 704, height: 576, components: 3 as const, halo: 32, debug: false };
        const materials = new Uint8Array(config.width * config.height);
        for (let y = 80; y < 496; y++) for (let x = 240; x < 520; x++) {
          if (x % 40 < 4 && y % 100 > 25) materials[y * config.width + x] = 1 + Math.floor((x - 240) / 40) % 6;
        }
        const initial = new CpuAcoustics(config, materials);
        const p = new Float32Array(initial.state.p.length);
        for (let i = 0; i < p.length; i++) p[i] = 1e-5 * Math.sin(i * 1.618);
        initial.initializePressure(p);
        const canvas = document.createElement('canvas'); document.body.append(canvas);
        let device: GPUDevice | undefined, solver: WebGpuAcoustics | WebGlAcoustics | undefined;
        try {
          const sensors = [{ x: 352.25, y: 288.25 }, { x: 355.25, y: 288.25 }, { x: 200, y: 150 }, { x: 540, y: 300 }];
          if (backend === 'webgpu') { const adapter = await navigator.gpu.requestAdapter(); if (!adapter) throw new Error('No WebGPU adapter.'); device = await adapter.requestDevice({ requiredFeatures: adapter.features.has('timestamp-query') ? ['timestamp-query'] : [] }); solver = await WebGpuAcoustics.create(device, initial.snapshot(), sensors, kernel === 'narrow' ? 1 : kernel === 'rows2' ? 2 : 4, kernel === 'packed'); }
          else solver = new WebGlAcoustics(canvas, initial.snapshot(), sensors, temporal, partition, compact, regions, scalar, sparse, vector, kernel === 'lean');
          await solver.presentOn(canvas, renderWidth, renderHeight, options.offscreen === true);
          const ticks = new AcousticTicks(solver, sensors.length);
          const sourceAt = (step: number) => Array.from({ length: 6 }, (_, source) => ({
            cell: (120 + source * 50) * 704 + 120 + source * 20, component: source % 3,
            value: Math.fround(0.01 * Math.sin(2 * Math.PI * (6 + source * 3) * step / 840)),
          }));
          for (let run = 0; run < options.runs; run++) {
            entry.status = 'warming'; document.querySelector('main')!.textContent = `Checking ${backend} ${run + 1}/${options.runs}`;
            const warmupEnd = performance.now() + options.warmupSeconds * 1000;
            while (performance.now() < warmupEnd) { hidden(); if (lastReport.hiddenDuringRun) throw new Error('Page became hidden.'); await ticks.advance(sourceAt); }
            const trial: Trial = { run, status: 'measuring', samples: [], hostPhases: [], completedSteps: 0, durationMs: 0, batchesPerSecond: 0, p95Ms: 0, solverBudgetMet: false }; entry.trials.push(trial);
            const started = performance.now();
            do {
              hidden(); if (lastReport.hiddenDuringRun) throw new Error('Page became hidden.');
              const before = performance.now(); const block = await ticks.advance(sourceAt);
              if (block.count !== 14 || block.pressure.length !== 56) throw new Error('Incomplete substep sensor block.');
              trial.samples.push(performance.now() - before); trial.completedSteps += 14;
              if (!solver.lastTiming || Object.values(solver.lastTiming).some((value) => value !== null && (!Number.isFinite(value) || value < 0))) throw new Error('Invalid host batch timing.');
              trial.hostPhases.push({ ...solver.lastTiming });
            } while (performance.now() - started < options.measuredSeconds * 1000);
            trial.durationMs = performance.now() - started; trial.batchesPerSecond = trial.samples.length / (trial.durationMs / 1000);
            const sorted = [...trial.samples].sort((a, b) => a - b); trial.p95Ms = sorted[Math.max(0, Math.ceil(sorted.length * 0.95) - 1)]!;
            trial.solverBudgetMet = trial.batchesPerSecond >= 60 && trial.p95Ms <= 16.7; trial.status = 'measured';
          }
          const snapshot = await solver.snapshot(); entry.finalPeaks = [];
          for (let c = 0; c < 3; c++) { let peak = 0; for (let i = 0; i < 704 * 576; i++) peak = Math.max(peak, Math.abs(snapshot.state.p[c * 704 * 576 + i]!)); entry.finalPeaks.push(peak); }
          if (entry.finalPeaks.some((peak) => !Number.isFinite(peak) || peak === 0)) throw new Error('Inactive or nonfinite final source component.');
          entry.status = 'measured';
        } finally { solver?.destroy(); device?.destroy(); if (backend === 'webgl2') canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext(); canvas.remove(); }
      } catch (error) { entry.status = 'failed'; entry.error = String(error); }
    }
    return lastReport;
  } finally { running = false; document.removeEventListener('visibilitychange', hidden); }
}
Object.assign(window, { acousticLab: { parity, runFullSolver, checkReveal, checkBarrierVariants, checkRoomGlass, checkBellRoom, checkHandBell, checkChapter7, checkChapter4, checkChapter5, checkMonsterFloors }, runPreflight: runFullSolver, preflightReport: () => lastReport });
