/** Capability diagnostics are developer data; player copy belongs in the UI catalog. */
export type BackendPreference = 'auto' | 'webgpu' | 'webgl2' | 'none';
export type GraphicsBackend = 'webgpu' | 'webgl2';

export type CapabilityFailure =
  | 'insecure-context'
  | 'api-unavailable'
  | 'no-adapter'
  | 'missing-extension'
  | 'invalid-framebuffer'
  | 'shader-failed'
  | 'timeout'
  | 'device-lost'
  | 'context-lost'
  | 'numerical-mismatch'
  | 'execution-failed';

export interface AdapterMetadata {
  vendor: string;
  architecture: string;
  device: string;
  description: string;
  isFallbackAdapter: boolean | null;
}

export interface CapabilityAttempt {
  backend: GraphicsBackend;
  available: boolean;
  reason: CapabilityFailure | null;
  detail: string;
  /** null means that exposed adapter information cannot establish this. */
  software: boolean | null;
  adapter?: AdapterMetadata;
  limits?: Record<string, number>;
  numericalValues?: number[];
}

export interface CapabilityReport {
  requestedBackend: BackendPreference;
  backend: GraphicsBackend | 'none';
  available: boolean;
  attempts: CapabilityAttempt[];
}

const OPERATION_TIMEOUT_MS = 5_000;
const INPUT = [-1.5, 0.25, 2, 4.5];
const EXPECTED = [-0.625, 0.25, 1.125, 2.375];
const SOFTWARE_RENDERER = /swiftshader|software|llvmpipe|softpipe|basic render|\bwarp\b/i;
const HARDWARE_RENDERER = /nvidia|geforce|radeon|\bamd\b|\bintel\b|\bapple\b|adreno|\bmali\b|powervr/i;

class ProbeFailure extends Error {
  constructor(readonly reason: CapabilityFailure, detail: string) {
    super(detail);
  }
}

/** Some browser promises cannot be cancelled; dispose a device if it arrives late. */
function bounded<T>(promise: Promise<T>, operation: string, onLate?: (value: T) => void): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let expired = false;
    const timer = setTimeout(() => {
      expired = true;
      reject(new ProbeFailure('timeout', `${operation} exceeded ${OPERATION_TIMEOUT_MS} ms.`));
    }, OPERATION_TIMEOUT_MS);
    promise.then(
      (value) => {
        clearTimeout(timer);
        if (expired) {
          onLate?.(value);
        } else {
          resolve(value);
        }
      },
      (error: unknown) => {
        clearTimeout(timer);
        if (!expired) reject(error);
      },
    );
  });
}

function classifySoftware(adapter: AdapterMetadata): boolean | null {
  const description = [adapter.vendor, adapter.architecture, adapter.device, adapter.description].join(' ');
  if (adapter.isFallbackAdapter === true || SOFTWARE_RENDERER.test(description)) return true;
  if (HARDWARE_RENDERER.test(description)) return false;
  return null;
}

function verifyNumbers(values: number[]): void {
  if (values.length !== EXPECTED.length || values.some((value, index) => {
    const expected = EXPECTED[index];
    return expected === undefined || !Number.isFinite(value) || Math.abs(value - expected) > 1e-6;
  })) {
    throw new ProbeFailure('numerical-mismatch', `Float32 readback did not match the probe: ${JSON.stringify(values)}.`);
  }
}

function failedAttempt(backend: GraphicsBackend, error: unknown, evidence: Partial<CapabilityAttempt> = {}): CapabilityAttempt {
  return {
    ...evidence,
    backend,
    available: false,
    reason: error instanceof ProbeFailure ? error.reason : 'execution-failed',
    detail: error instanceof Error ? error.message : String(error),
    software: evidence.software ?? null,
  };
}

async function probeWebGPU(): Promise<CapabilityAttempt> {
  let device: GPUDevice | undefined;
  const buffers: GPUBuffer[] = [];
  let errorScopeOpen = false;
  let readback: GPUBuffer | undefined;
  const evidence: Partial<CapabilityAttempt> = {};
  try {
    if (typeof isSecureContext !== 'undefined' && !isSecureContext) {
      throw new ProbeFailure('insecure-context', 'WebGPU requires a secure context.');
    }
    if (typeof navigator === 'undefined' || !navigator.gpu) {
      throw new ProbeFailure('api-unavailable', 'The browser does not expose navigator.gpu.');
    }
    const adapter = await bounded(navigator.gpu.requestAdapter(), 'Adapter request');
    if (!adapter) throw new ProbeFailure('no-adapter', 'The browser did not return a WebGPU adapter.');
    const info = adapter.info;
    evidence.adapter = {
      vendor: info?.vendor ?? '',
      architecture: info?.architecture ?? '',
      device: info?.device ?? '',
      description: info?.description ?? '',
      isFallbackAdapter: info?.isFallbackAdapter ?? null,
    };
    evidence.software = classifySoftware(evidence.adapter);
    device = await bounded(adapter.requestDevice(), 'Device request', (lateDevice) => { lateDevice.destroy(); });
    evidence.limits = {
      maxBufferSize: device.limits.maxBufferSize,
      maxStorageBufferBindingSize: device.limits.maxStorageBufferBindingSize,
      maxComputeInvocationsPerWorkgroup: device.limits.maxComputeInvocationsPerWorkgroup,
      maxComputeWorkgroupSizeX: device.limits.maxComputeWorkgroupSizeX,
      maxStorageBuffersPerShaderStage: device.limits.maxStorageBuffersPerShaderStage,
    };
    const uncapturedErrors: string[] = [];
    device.addEventListener('uncapturederror', (event) => {
      uncapturedErrors.push((event as GPUUncapturedErrorEvent).error.message);
    });
    const deviceLost = device.lost.then((loss): never => {
      throw new ProbeFailure('device-lost', `Probe device was lost: ${loss.reason}; ${loss.message}`);
    });
    // Observe loss even if it occurs between awaited operations or during cleanup.
    void deviceLost.catch(() => undefined);
    const onDevice = <T>(promise: Promise<T>, operation: string): Promise<T> => bounded(Promise.race([promise, deviceLost]), operation);
    device.pushErrorScope('validation');
    errorScopeOpen = true;
    const data = device.createBuffer({
      label: 'Capability float32 input/output',
      size: 16,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST,
    });
    buffers.push(data);
    readback = device.createBuffer({ label: 'Capability readback', size: 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    buffers.push(readback);
    device.queue.writeBuffer(data, 0, new Float32Array(INPUT));
    const module = device.createShaderModule({
      label: 'Capability float32 arithmetic',
      code: `@group(0) @binding(0) var<storage, read_write> values: array<f32>;
@compute @workgroup_size(4)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
  values[id.x] = values[id.x] * 0.5 + 0.125;
}`,
    });
    const pipeline = await onDevice(device.createComputePipelineAsync({ layout: 'auto', compute: { module, entryPoint: 'main' } }), 'Compute pipeline creation');
    const bindings = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: data } }] });
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindings);
    pass.dispatchWorkgroups(1);
    pass.end();
    encoder.copyBufferToBuffer(data, 0, readback, 0, 16);
    device.queue.submit([encoder.finish()]);
    await onDevice(readback.mapAsync(GPUMapMode.READ), 'Compute readback');
    evidence.numericalValues = Array.from(new Float32Array(readback.getMappedRange()));
    readback.unmap();
    const validationPromise = device.popErrorScope();
    errorScopeOpen = false;
    const validationError = await onDevice(validationPromise, 'Validation result');
    if (validationError || uncapturedErrors.length > 0) {
      throw new ProbeFailure('execution-failed', validationError?.message ?? uncapturedErrors.join('; '));
    }
    verifyNumbers(evidence.numericalValues);
    return {
      ...evidence,
      backend: 'webgpu', available: true, reason: null,
      detail: 'WebGPU Float32 compute and readback passed.', software: evidence.software ?? null,
    };
  } catch (error) {
    return failedAttempt('webgpu', error, evidence);
  } finally {
    if (device && errorScopeOpen) void device.popErrorScope().catch(() => undefined);
    if (readback?.mapState === 'mapped') readback.unmap();
    for (const buffer of buffers) buffer.destroy();
    device?.destroy();
  }
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new ProbeFailure('shader-failed', 'Could not allocate the probe shader.');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const detail = gl.getShaderInfoLog(shader) ?? 'Probe shader compilation failed.';
    gl.deleteShader(shader);
    throw new ProbeFailure('shader-failed', detail);
  }
  return shader;
}

async function waitForFence(gl: WebGL2RenderingContext, fence: WebGLSync): Promise<void> {
  const deadline = Date.now() + OPERATION_TIMEOUT_MS;
  while (true) {
    if (gl.isContextLost()) throw new ProbeFailure('context-lost', 'The WebGL2 probe context was lost.');
    const state = gl.clientWaitSync(fence, 0, 0);
    if (state === gl.ALREADY_SIGNALED || state === gl.CONDITION_SATISFIED) return;
    if (state === gl.WAIT_FAILED) throw new ProbeFailure('execution-failed', 'The WebGL2 probe fence failed.');
    if (Date.now() >= deadline) throw new ProbeFailure('timeout', `WebGL2 drawing exceeded ${OPERATION_TIMEOUT_MS} ms.`);
    await new Promise<void>((resolve) => { setTimeout(resolve, 10); });
  }
}

async function probeWebGL2(): Promise<CapabilityAttempt> {
  let gl: WebGL2RenderingContext | null = null;
  const shaders: WebGLShader[] = [];
  const textures: WebGLTexture[] = [];
  let program: WebGLProgram | null = null;
  let framebuffer: WebGLFramebuffer | null = null;
  let vertexArray: WebGLVertexArrayObject | null = null;
  let fence: WebGLSync | null = null;
  const evidence: Partial<CapabilityAttempt> = {};
  try {
    if (typeof document === 'undefined') throw new ProbeFailure('api-unavailable', 'No browser document is available for WebGL2.');
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    gl = canvas.getContext('webgl2', { antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false });
    if (!gl) throw new ProbeFailure('api-unavailable', 'The browser did not create a WebGL2 context.');
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    evidence.adapter = {
      vendor: String(gl.getParameter(debug?.UNMASKED_VENDOR_WEBGL ?? gl.VENDOR)),
      architecture: '', device: '',
      description: String(gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)),
      isFallbackAdapter: null,
    };
    evidence.software = classifySoftware(evidence.adapter);
    if (!gl.getExtension('EXT_color_buffer_float')) throw new ProbeFailure('missing-extension', 'EXT_color_buffer_float is unavailable.');
    evidence.limits = {
      maxTextureSize: Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)),
      maxColorAttachments: Number(gl.getParameter(gl.MAX_COLOR_ATTACHMENTS)),
      maxDrawBuffers: Number(gl.getParameter(gl.MAX_DRAW_BUFFERS)),
    };
    for (let index = 0; index < 2; index += 1) {
      const texture = gl.createTexture();
      if (!texture) throw new ProbeFailure('execution-failed', 'Could not allocate the probe texture.');
      textures.push(texture);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 1, 1, 0, gl.RGBA, gl.FLOAT, index === 0 ? new Float32Array(INPUT) : null);
    }
    framebuffer = gl.createFramebuffer();
    if (!framebuffer) throw new ProbeFailure('invalid-framebuffer', 'Could not allocate the probe framebuffer.');
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, textures[1] ?? null, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      throw new ProbeFailure('invalid-framebuffer', 'The RGBA32F probe framebuffer is incomplete.');
    }
    shaders.push(compileShader(gl, gl.VERTEX_SHADER, `#version 300 es
void main() {
  vec2 position = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(position * 2.0 - 1.0, 0.0, 1.0);
}`));
    shaders.push(compileShader(gl, gl.FRAGMENT_SHADER, `#version 300 es
precision highp float;
uniform highp sampler2D source;
out vec4 result;
void main() {
  result = texelFetch(source, ivec2(0), 0) * 0.5 + vec4(0.125);
}`));
    program = gl.createProgram();
    if (!program) throw new ProbeFailure('shader-failed', 'Could not allocate the probe program.');
    for (const shader of shaders) gl.attachShader(program, shader);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new ProbeFailure('shader-failed', gl.getProgramInfoLog(program) ?? 'Probe program linking failed.');
    }
    vertexArray = gl.createVertexArray();
    if (!vertexArray) throw new ProbeFailure('execution-failed', 'Could not allocate the probe vertex array.');
    gl.bindVertexArray(vertexArray);
    gl.useProgram(program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textures[0] ?? null);
    gl.uniform1i(gl.getUniformLocation(program, 'source'), 0);
    gl.viewport(0, 0, 1, 1);
    gl.disable(gl.DITHER);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!fence) throw new ProbeFailure('execution-failed', 'Could not create the probe completion fence.');
    gl.flush();
    await waitForFence(gl, fence);
    const values = new Float32Array(4);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, values);
    if (gl.isContextLost()) throw new ProbeFailure('context-lost', 'The WebGL2 probe context was lost during readback.');
    const error = gl.getError();
    if (error !== gl.NO_ERROR) throw new ProbeFailure('execution-failed', `WebGL2 probe error: 0x${error.toString(16)}.`);
    evidence.numericalValues = Array.from(values);
    verifyNumbers(evidence.numericalValues);
    return {
      ...evidence,
      backend: 'webgl2', available: true, reason: null,
      detail: 'WebGL2 RGBA32F shader drawing and Float32 readback passed.', software: evidence.software ?? null,
    };
  } catch (error) {
    return failedAttempt('webgl2', error, evidence);
  } finally {
    if (gl) {
      if (fence) gl.deleteSync(fence);
      if (vertexArray) gl.deleteVertexArray(vertexArray);
      if (program) gl.deleteProgram(program);
      for (const shader of shaders) gl.deleteShader(shader);
      if (framebuffer) gl.deleteFramebuffer(framebuffer);
      for (const texture of textures) gl.deleteTexture(texture);
      // A probe owns its offscreen context; do not accumulate dormant contexts.
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  }
}

/** Forced modes never fall back. No device or rendering context is retained. */
export async function detectCapabilities(options: { backend?: BackendPreference } = {}): Promise<CapabilityReport> {
  const requestedBackend = options.backend ?? 'auto';
  const attempts: CapabilityAttempt[] = [];
  const candidates: GraphicsBackend[] = requestedBackend === 'auto'
    ? ['webgpu', 'webgl2']
    : requestedBackend === 'none' ? [] : [requestedBackend];
  for (const backend of candidates) {
    const result = await (backend === 'webgpu' ? probeWebGPU() : probeWebGL2());
    attempts.push(result);
    if (result.available) return { requestedBackend, backend, available: true, attempts };
  }
  return { requestedBackend, backend: 'none', available: false, attempts };
}
