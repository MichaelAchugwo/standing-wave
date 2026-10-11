import { SUBSTEPS as SUBSTEPS_PER_FRAME } from './types';
import type { FieldConfig, FieldState, FrameTiming, SolverBackend } from './types';
import { packScalarPlanes, unpackScalarPlanes } from './layout';
import { temporalWebGPU } from './temporal';

/** Bare, homogeneous staggered-grid compute only; this does not measure the full game. */
const OPERATION_TIMEOUT_MS = 15_000;
const WORKGROUP_SIZE = 8;

/** Browser requests cannot be cancelled, so clean up devices that arrive after timeout. */
function requestWithDeadline<T>(promise: Promise<T>, label: string, onLate?: (value: T) => void): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let expired = false;
    const timer = setTimeout(() => {
      expired = true;
      reject(new Error(`${label} exceeded ${OPERATION_TIMEOUT_MS} ms.`));
    }, OPERATION_TIMEOUT_MS);
    promise.then((value) => {
      clearTimeout(timer);
      if (expired) onLate?.(value);
      else resolve(value);
    }, (error: unknown) => {
      clearTimeout(timer);
      if (!expired) reject(error);
    });
  });
}

function kernels(config: FieldConfig): { velocity: string; pressure: string } {
  const valueType = config.components === 1 ? 'f32' : 'vec4f';
  const constants = `
const WIDTH: u32 = ${config.width}u;
const HEIGHT: u32 = ${config.height}u;
const LAMBDA: f32 = ${Math.fround(config.lambda).toExponential(9)};
`;
  const invocation = `
@compute @workgroup_size(${WORKGROUP_SIZE}, ${WORKGROUP_SIZE})
fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= WIDTH || id.y >= HEIGHT) { return; }
  let i = id.y * WIDTH + id.x;
`;
  return {
    velocity: `${constants}
@group(0) @binding(0) var<storage, read> p: array<${valueType}>;
@group(0) @binding(1) var<storage, read> vx: array<${valueType}>;
@group(0) @binding(2) var<storage, read> vy: array<${valueType}>;
@group(0) @binding(3) var<storage, read_write> nextVx: array<${valueType}>;
@group(0) @binding(4) var<storage, read_write> nextVy: array<${valueType}>;
${invocation}
  var x = ${valueType}(0.0);
  var y = ${valueType}(0.0);
  if (id.x + 1u < WIDTH) { x = vx[i] - LAMBDA * (p[i + 1u] - p[i]); }
  if (id.y + 1u < HEIGHT) { y = vy[i] - LAMBDA * (p[i + WIDTH] - p[i]); }
  ${config.components === 3 ? 'x.w = 0.0; y.w = 0.0;' : ''}
  nextVx[i] = x;
  nextVy[i] = y;
}

`,
    pressure: `${constants}
@group(0) @binding(0) var<storage, read> p: array<${valueType}>;
@group(0) @binding(1) var<storage, read> nextVx: array<${valueType}>;
@group(0) @binding(2) var<storage, read> nextVy: array<${valueType}>;
@group(0) @binding(3) var<storage, read_write> nextP: array<${valueType}>;
${invocation}
  var left = ${valueType}(0.0);
  var up = ${valueType}(0.0);
  if (id.x > 0u) { left = nextVx[i - 1u]; }
  if (id.y > 0u) { up = nextVy[i - WIDTH]; }
  var value = p[i] - LAMBDA * ((nextVx[i] - left) + (nextVy[i] - up));
  ${config.components === 3 ? 'value.w = 0.0;' : ''}
  nextP[i] = value;
}
`,
  };
}

function fusedKernel(config: FieldConfig): string {
  return `
const WIDTH: u32 = ${config.width}u;
const STRIDE: u32 = ${config.width * config.components}u;
const HEIGHT: u32 = ${config.height}u;
const LAMBDA: f32 = ${Math.fround(config.lambda).toExponential(9)};
@group(0) @binding(0) var<storage, read> p: array<f32>;
@group(0) @binding(1) var<storage, read> vx: array<f32>;
@group(0) @binding(2) var<storage, read> vy: array<f32>;
@group(0) @binding(3) var<storage, read_write> nextVx: array<f32>;
@group(0) @binding(4) var<storage, read_write> nextVy: array<f32>;
@group(0) @binding(5) var<storage, read_write> nextP: array<f32>;
@compute @workgroup_size(${config.kernel === 'packed' ? 64 : WORKGROUP_SIZE}, ${config.kernel === 'packed' ? 4 : WORKGROUP_SIZE})
fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= STRIDE || id.y >= HEIGHT) { return; }
  let x = id.x % WIDTH;
  let i = id.y * STRIDE + id.x;
  let center = p[i];
  var right = 0.0; var down = 0.0; var left = 0.0; var up = 0.0;
  if (x + 1u < WIDTH) { right = vx[i] - LAMBDA * (p[i + 1u] - center); }
  if (id.y + 1u < HEIGHT) { down = vy[i] - LAMBDA * (p[i + STRIDE] - center); }
  if (x > 0u) { left = vx[i - 1u] - LAMBDA * (center - p[i - 1u]); }
  if (id.y > 0u) { up = vy[i - STRIDE] - LAMBDA * (center - p[i - STRIDE]); }
  nextVx[i] = right;
  nextVy[i] = down;
  nextP[i] = center - LAMBDA * ((right - left) + (down - up));
}`;
}

export async function createWebGPUBackend(
  canvas: HTMLCanvasElement,
  config: FieldConfig,
  initial: FieldState,
): Promise<SolverBackend> {
  // The common backend contract accepts a canvas; this benchmark has no render pass.
  void canvas;
  const { width, height, components, lambda } = config;
  const temporal = config.kernel === 'temporal' || config.kernel === 'temporal-packed';
  const tile = config.kernel === 'temporal-packed' ? 16 : WORKGROUP_SIZE;
  const fused = config.kernel === 'fused' || config.kernel === 'packed' || temporal;
  const workgroupWidth = config.kernel === 'packed' ? 64 : tile;
  const workgroupHeight = config.kernel === 'packed' ? 4 : tile;
  const stepsPerPass = temporal ? 2 : 1;
  const dispatchWidth = fused ? width * components : width;
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1
    || (components !== 1 && components !== 3) || !Number.isFinite(lambda) || lambda <= 0) {
    throw new Error('Invalid WebGPU preflight grid configuration.');
  }
  const lanes = components === 1 ? 1 : 4;
  const valueCount = width * height * lanes;
  const fieldBytes = width * height * (fused ? components : lanes) * Float32Array.BYTES_PER_ELEMENT;
  if (!Number.isSafeInteger(fieldBytes)) throw new Error('The grid is too large.');
  for (const [field, values] of Object.entries(initial)) {
    if (!(values instanceof Float32Array) || values.length !== valueCount) {
      throw new Error(`${field} must contain ${valueCount} Float32 values.`);
    }
    for (let i = 0; i < values.length; i++) {
      if (!Number.isFinite(values[i]) || (lanes === 4 && i % 4 === 3 && values[i] !== 0)) {
        throw new Error(`${field} contains an invalid value or nonzero padding lane at ${i}.`);
      }
    }
  }
  if (!globalThis.isSecureContext || !navigator.gpu) {
    throw new Error('WebGPU requires navigator.gpu in a secure context.');
  }
  const adapter = await requestWithDeadline(navigator.gpu.requestAdapter(), 'WebGPU adapter request');
  if (!adapter) throw new Error('No WebGPU adapter is available.');
  if (fieldBytes > adapter.limits.maxStorageBufferBindingSize || fieldBytes > adapter.limits.maxBufferSize
    || Math.ceil(dispatchWidth / WORKGROUP_SIZE) > adapter.limits.maxComputeWorkgroupsPerDimension
    || Math.ceil(height / WORKGROUP_SIZE) > adapter.limits.maxComputeWorkgroupsPerDimension) {
    throw new Error('The requested grid exceeds this WebGPU adapter’s limits.');
  }
  const timestamps = adapter.features.has('timestamp-query');
  const device = await requestWithDeadline(adapter.requestDevice({
    requiredFeatures: timestamps ? ['timestamp-query'] : [],
  }), 'WebGPU device request', (lateDevice) => lateDevice.destroy());
  const buffers = new Set<GPUBuffer>();
  let querySet: GPUQuerySet | undefined;
  let disposed = false;
  let busy = false;
  let fatalError: Error | undefined;
  let rejectFatal: (error: Error) => void = () => {};
  const fatal = new Promise<never>((_resolve, reject) => { rejectFatal = reject; });
  // Loss can occur between operations; retain it without an unhandled rejection.
  void fatal.catch(() => {});
  const fail = (error: Error) => {
    if (!fatalError) {
      fatalError = error;
      rejectFatal(error);
    }
  };
  const onUncapturedError = (event: GPUUncapturedErrorEvent) => {
    fail(new Error(`Uncaptured WebGPU error: ${event.error.message}`));
  };
  device.addEventListener('uncapturederror', onUncapturedError);
  void device.lost.then((info) => {
    if (!disposed) fail(new Error(`WebGPU device lost (${info.reason}): ${info.message}`));
  });

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    fail(new Error('WebGPU benchmark backend was disposed.'));
    device.removeEventListener('uncapturederror', onUncapturedError);
    for (const buffer of buffers) buffer.destroy();
    buffers.clear();
    querySet?.destroy();
    device.destroy();
  }

  function ensureAvailable(): void {
    if (fatalError) throw fatalError;
    if (disposed) throw new Error('WebGPU benchmark backend was disposed.');
  }

  async function bounded<T>(promise: Promise<T>, label: string): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        const error = new Error(`${label} exceeded ${OPERATION_TIMEOUT_MS} ms.`);
        fail(error);
        device.destroy();
        reject(error);
      }, OPERATION_TIMEOUT_MS);
    });
    try {
      return await Promise.race([promise, fatal, deadline]);
    } finally {
      clearTimeout(timer);
    }
  }

  async function checked<T>(operation: () => Promise<T>): Promise<T> {
    ensureAvailable();
    device.pushErrorScope('out-of-memory');
    device.pushErrorScope('internal');
    device.pushErrorScope('validation');
    let result: T | undefined;
    let operationFailed = false;
    let operationError: unknown;
    try {
      result = await operation();
    } catch (error) {
      operationFailed = true;
      operationError = error;
    }
    const errors = await bounded(Promise.all([
      device.popErrorScope(), device.popErrorScope(), device.popErrorScope(),
    ]), 'WebGPU error collection');
    const error = errors.find((entry) => entry !== null);
    if (error) {
      const failure = new Error(`WebGPU ${error.constructor.name}: ${error.message}`);
      fail(failure);
      throw failure;
    }
    if (operationFailed) throw operationError;
    ensureAvailable();
    return result as T;
  }

  function allocate(label: string, size: number, usage: GPUBufferUsageFlags): GPUBuffer {
    const buffer = device.createBuffer({ label, size, usage });
    buffers.add(buffer);
    return buffer;
  }

  try {
    const setup = await checked(async () => {
      const state = ([0, 1] as const).map((index) => ({
        p: allocate(`p-${index}`, fieldBytes, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST),
        vx: allocate(`vx-${index}`, fieldBytes, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST),
        vy: allocate(`vy-${index}`, fieldBytes, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST),
      })) as [{ p: GPUBuffer; vx: GPUBuffer; vy: GPUBuffer }, { p: GPUBuffer; vx: GPUBuffer; vy: GPUBuffer }];
      const uploaded = fused ? packScalarPlanes(config, initial) : initial;
      for (const field of ['p', 'vx', 'vy'] as const) {
        // Copy into an ArrayBuffer-backed view accepted by WebGPU's source type.
        device.queue.writeBuffer(state[0][field], 0, new Float32Array(uploaded[field]));
      }
      const code = kernels(config);
      const [velocityPipeline, pressurePipeline] = await bounded(Promise.all([
        device.createComputePipelineAsync({
          label: 'staggered-velocity', layout: 'auto',
          compute: { module: device.createShaderModule({ code: temporal ? temporalWebGPU(config) : fused ? fusedKernel(config) : code.velocity }), entryPoint: 'main' },
        }),
        device.createComputePipelineAsync({
          label: 'staggered-pressure', layout: 'auto',
          compute: { module: device.createShaderModule({ code: code.pressure }), entryPoint: 'main' },
        }),
      ]), 'WebGPU compute pipeline compilation');
      const bindings = ([0, 1] as const).map((index) => {
        const source = state[index];
        const destination = state[index === 0 ? 1 : 0];
        return {
          velocity: device.createBindGroup({
            layout: velocityPipeline.getBindGroupLayout(0),
            entries: [source.p, source.vx, source.vy, destination.vx, destination.vy, ...(fused ? [destination.p] : [])]
              .map((buffer, binding) => ({ binding, resource: { buffer } })),
          }),
          pressure: device.createBindGroup({
            layout: pressurePipeline.getBindGroupLayout(0),
            entries: [source.p, destination.vx, destination.vy, destination.p]
              .map((buffer, binding) => ({ binding, resource: { buffer } })),
          }),
        };
      }) as [{ velocity: GPUBindGroup; pressure: GPUBindGroup }, { velocity: GPUBindGroup; pressure: GPUBindGroup }];
      let timestampResolve: GPUBuffer | undefined;
      let timestampReadback: GPUBuffer | undefined;
      if (timestamps) {
        querySet = device.createQuerySet({ type: 'timestamp', count: 2 });
        timestampResolve = allocate('timestamp-resolve', 256, GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC);
        timestampReadback = allocate('timestamp-readback', 16, GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ);
      }
      await bounded(device.queue.onSubmittedWorkDone(), 'Initial WebGPU upload');
      return { state, velocityPipeline, pressurePipeline, bindings, timestampResolve, timestampReadback };
    });
    let current: 0 | 1 = 0;
    const adapterInfo = adapter.info;
    return {
      name: 'webgpu' as const,
      metadata: {
        adapter: {
          vendor: adapterInfo.vendor, architecture: adapterInfo.architecture,
          device: adapterInfo.device, description: adapterInfo.description,
          isFallbackAdapter: adapterInfo.isFallbackAdapter,
        },
        components, storageLanes: fused ? components : lanes, width, height, lambda: Math.fround(lambda),
        kernel: config.kernel ?? 'baseline', storageLayout: fused ? 'scalar component planes' : 'padded component vectors',
        stepsPerPass, workgroupStorageBytes: temporal ? (tile + 4) ** 2 * 16 * 2 : 0,
        workgroup: [workgroupWidth, workgroupHeight], substepsPerFrame: SUBSTEPS_PER_FRAME,
        computeDispatchesPerFrame: SUBSTEPS_PER_FRAME * (fused ? 1 : 2) / stepsPerPass,
        timestampQuery: timestamps,
        timestampAuxiliaryBufferBytes: timestamps ? 272 : 0,
        submitTiming: 'CPU command encoding and queue.submit wall time',
        completionTiming: 'wall time from encoding start through queue.onSubmittedWorkDone; includes submitMs',
        gpuTiming: timestamps ? `GPU timestamp interval spanning all ${temporal ? 7 : fused ? 14 : 28} compute passes, in milliseconds` : 'unavailable',
        workload: 'homogeneous staggered-grid compute only; no rendering, PML, materials, sensors, or gameplay',
      } satisfies Record<string, unknown>,
      stateBytes: 6 * fieldBytes,
      logicalBytesPerCellStep: temporal ? (((tile + 4) ** 2 + tile ** 2) * 12 / (tile ** 2 * 2)) * components : fused ? 48 * components : components === 1 ? 52 : 208,
      async stepFrame(): Promise<FrameTiming> {
        ensureAvailable();
        if (busy) throw new Error('WebGPU benchmark operations must run sequentially.');
        busy = true;
        try {
          return await checked(async () => {
            const start = performance.now();
            const encoder = device.createCommandEncoder({ label: 'bare-grid-frame' });
            for (let step = 0; step < SUBSTEPS_PER_FRAME; step += stepsPerPass) {
              const velocityPass = encoder.beginComputePass({
                label: `velocity-${step}`,
                ...(querySet && (step === 0 || (fused && step === SUBSTEPS_PER_FRAME - stepsPerPass)) ? { timestampWrites: {
                  querySet, ...(step === 0 ? { beginningOfPassWriteIndex: 0 } : {}),
                  ...(fused && step === SUBSTEPS_PER_FRAME - stepsPerPass ? { endOfPassWriteIndex: 1 } : {}),
                } } : {}),
              });
              velocityPass.setPipeline(setup.velocityPipeline);
              velocityPass.setBindGroup(0, setup.bindings[current].velocity);
              velocityPass.dispatchWorkgroups(Math.ceil((temporal ? width : dispatchWidth) / workgroupWidth), Math.ceil(height / workgroupHeight), temporal ? components : 1);
              velocityPass.end();
              if (fused) { current = current === 0 ? 1 : 0; continue; }
              // A separate pass ensures all updated velocities are visible to pressure.
              const pressurePass = encoder.beginComputePass({
                label: `pressure-${step}`,
                ...(querySet && step === SUBSTEPS_PER_FRAME - 1 ? { timestampWrites: { querySet, endOfPassWriteIndex: 1 } } : {}),
              });
              pressurePass.setPipeline(setup.pressurePipeline);
              pressurePass.setBindGroup(0, setup.bindings[current].pressure);
              pressurePass.dispatchWorkgroups(Math.ceil(width / WORKGROUP_SIZE), Math.ceil(height / WORKGROUP_SIZE));
              pressurePass.end();
              current = current === 0 ? 1 : 0;
            }
            if (querySet && setup.timestampResolve && setup.timestampReadback) {
              encoder.resolveQuerySet(querySet, 0, 2, setup.timestampResolve, 0);
              encoder.copyBufferToBuffer(setup.timestampResolve, 0, setup.timestampReadback, 0, 16);
            }
            device.queue.submit([encoder.finish()]);
            const submitMs = performance.now() - start;
            await bounded(device.queue.onSubmittedWorkDone(), 'WebGPU frame completion');
            const completionMs = performance.now() - start;
            let gpuMs: number | null = null;
            if (setup.timestampReadback) {
              await bounded(setup.timestampReadback.mapAsync(GPUMapMode.READ), 'GPU timestamp readback');
              try {
                const times = new BigUint64Array(setup.timestampReadback.getMappedRange());
                const first = times[0];
                const last = times[1];
                if (first === undefined || last === undefined || last < first) {
                  throw new Error('Invalid WebGPU timestamp interval.');
                }
                gpuMs = Number(last - first) / 1_000_000;
              } finally {
                setup.timestampReadback.unmap();
              }
            }
            return { submitMs, completionMs, gpuMs };
          });
        } finally {
          busy = false;
        }
      },
      async readState(): Promise<FieldState> {
        ensureAvailable();
        if (busy) throw new Error('WebGPU benchmark operations must run sequentially.');
        busy = true;
        const staging: GPUBuffer[] = [];
        try {
          return await checked(async () => {
            const encoder = device.createCommandEncoder({ label: 'grid-state-readback' });
            for (const field of ['p', 'vx', 'vy'] as const) {
              const buffer = allocate(`${field}-readback`, fieldBytes, GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ);
              staging.push(buffer);
              encoder.copyBufferToBuffer(setup.state[current][field], 0, buffer, 0, fieldBytes);
            }
            device.queue.submit([encoder.finish()]);
            await bounded(Promise.all(staging.map((buffer) => buffer.mapAsync(GPUMapMode.READ))), 'WebGPU state readback');
            const values = staging.map((buffer) => new Float32Array(buffer.getMappedRange().slice(0)));
            const result = { p: values[0]!, vx: values[1]!, vy: values[2]! };
            return fused ? unpackScalarPlanes(config, result) : result;
          });
        } finally {
          for (const buffer of staging) {
            buffer.destroy();
            buffers.delete(buffer);
          }
          busy = false;
        }
      },
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
