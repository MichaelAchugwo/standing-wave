import { CpuAcoustics } from '../cpu/solver';
import type { AcousticSnapshot, SourceIncrement } from '../cpu/solver';
import type { SensorBlock, SensorPoint } from '../sensors';
import { sensorTimeline } from '../sensors';
import type { SensorTimeline } from '../sensors';
import { gatherSensorAttribution, gatherSensorCorners, gpuCoefficients, gpuLayout, gpuPackedLayout, gpuSources } from './layout';
import type { SourceWorkspace } from './layout';
import { acousticShader } from './shader';
import type { AcousticBatchTiming } from './timing';
import { gpuPassTiming } from './timing';
import { createGpuReveal } from './reveal';
import { openedMaterials } from '../geometry';
import { insertAcousticMaterials } from '../insertion';

/** Full physical WebGPU implementation. One in-flight batch, pooled sensor
 * staging, explicit completion. Timing must include this completion boundary. */
export class WebGpuAcoustics {
  private readonly buffers: GPUBuffer[] = [];
  private readonly layout;
  private readonly initial: AcousticSnapshot;
  private readonly states: [GPUBuffer, GPUBuffer];
  private readonly heads: GPUBuffer;
  private readonly sources: GPUBuffer;
  private readonly history: GPUBuffer;
  private readonly staging: GPUBuffer;
  private readonly params: GPUBuffer;
  private sensorBuffer!: GPUBuffer;
  private coefficientBuffers!: [GPUBuffer, GPUBuffer];
  private reveal: ReturnType<typeof createGpuReveal> | undefined;
  private readonly timer: { queries: GPUQuerySet; resolve: GPUBuffer; staging: GPUBuffer } | undefined;
  private groups: [GPUBindGroup, GPUBindGroup] | undefined;
  private pipeline: GPUComputePipeline | undefined;
  private side = 0;
  private completed: number;
  private pending = false;
  private failure: string | undefined;
  private destroyed = false;
  private sourceWorkspace: SourceWorkspace | undefined;
  lastTiming: AcousticBatchTiming | undefined;
  private presentation: { context?: GPUCanvasContext; target?: GPUTexture; pipeline: GPURenderPipeline; groups: GPUBindGroup[] } | undefined;
  private constructor(readonly device: GPUDevice, snapshot: AcousticSnapshot, readonly sensors: readonly SensorPoint[], readonly workgroupRows: 1 | 2 | 4, readonly packed: boolean) {
    this.initial = CpuAcoustics.restore(snapshot).snapshot(); this.completed = snapshot.step;
    this.layout = packed ? gpuPackedLayout(snapshot.config) : gpuLayout(snapshot.config);
    const buffer = (size: number, usage: GPUBufferUsageFlags, label: string) => {
      const result = device.createBuffer({ size: Math.max(16, size), usage, label }); this.buffers.push(result); return result;
    };
    const storage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST;
    this.states = [buffer(this.layout.size * 4, storage | GPUBufferUsage.COPY_SRC, 'acoustic state A'), buffer(this.layout.size * 4, storage | GPUBufferUsage.COPY_SRC, 'acoustic state B')];
    const initialData = this.layout.pack(this.initial.state);
    device.queue.writeBuffer(this.states[0], 0, initialData); device.queue.writeBuffer(this.states[1], 0, initialData);
    this.heads = buffer(this.layout.cells * 4, storage, 'source heads');
    this.sources = buffer(2049 * 16, storage, 'ordered source records');
    this.history = buffer(14 * sensors.length * snapshot.config.components * 4 * 4, storage | GPUBufferUsage.COPY_SRC, 'substep sensor corner history');
    this.staging = buffer(14 * sensors.length * snapshot.config.components * 4 * 4, GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST, 'pooled sensor readback');
    this.params = buffer(14 * 256, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, 'substep uniforms');
    if (device.features.has('timestamp-query')) this.timer = {
      queries: device.createQuerySet({ type: 'timestamp', count: 4 }),
      resolve: buffer(32, GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC, 'acoustic timestamp resolve'),
      staging: buffer(32, GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ, 'acoustic timestamp readback'),
    };
    const parameters = new Uint32Array(14 * 64);
    for (let step = 0; step < 14; step++) { parameters[step * 64] = step; parameters[step * 64 + 1] = sensors.length; }
    device.queue.writeBuffer(this.params, 0, parameters);
    void device.lost.then((info) => { this.failure = `Acoustic device lost: ${info.reason}: ${info.message}`; });
  }
  static async create(device: GPUDevice, snapshot: AcousticSnapshot, sensors: readonly SensorPoint[] = [], workgroupRows: 1 | 2 | 4 = 4, packed = false) {
    if (![1, 2, 4].includes(workgroupRows)) throw new Error('Invalid acoustic workgroup size.');
    const validator = CpuAcoustics.restore(snapshot);
    if (sensors.length > Math.min(16, snapshot.config.width * snapshot.config.components)) throw new Error('Too many acoustic sensors.');
    for (const sensor of sensors) validator.sample(sensor.x, sensor.y);
    device.pushErrorScope('validation');
    let solver: WebGpuAcoustics | undefined;
    try {
      solver = new WebGpuAcoustics(device, snapshot, sensors.map((p) => ({ ...p })), workgroupRows, packed);
      await solver.initialize();
    } catch (error) { solver?.destroy(); await device.popErrorScope(); throw error; }
    const error = await device.popErrorScope();
    if (error) { solver.destroy(); throw new Error(error.message); }
    return solver;
  }
  private async initialize() {
    const device = this.device;
    const table = gpuCoefficients(this.initial.config, this.initial.materials);
    const storage = (data: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>, label: string) => {
      const buffer = device.createBuffer({ size: Math.max(16, data.byteLength), usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST, label });
      this.buffers.push(buffer); if (data.byteLength) device.queue.writeBuffer(buffer, 0, data); return buffer;
    };
    const coefficientBuffer = storage(table.data, 'interned acoustic coefficients');
    const indexBuffer = storage(table.fastIndices, 'acoustic coefficient indices and exact air specialization');
    this.coefficientBuffers = [coefficientBuffer, indexBuffer];
    const sensorBuffer = storage(new Float32Array(14 * this.sensors.length * 2), 'per-substep sensor coordinates');
    this.sensorBuffer = sensorBuffer;
    const shader = device.createShaderModule({ code: acousticShader(this.initial.config, this.workgroupRows, this.packed), label: 'full acoustic stencil and sensors' });
    const messages = (await shader.getCompilationInfo()).messages.filter((message) => message.type === 'error');
    if (messages.length) throw new Error(messages.map((m) => `${m.lineNum}:${m.linePos} ${m.message}`).join('\n'));
    const bindLayout = device.createBindGroupLayout({ entries: Array.from({ length: 9 }, (_, binding) => ({
      binding, visibility: GPUShaderStage.COMPUTE,
      buffer: binding === 8 ? { type: 'uniform' as const, hasDynamicOffset: true, minBindingSize: 8 }
        : { type: binding === 1 || binding === 7 ? 'storage' as const : 'read-only-storage' as const },
    })) });
    this.pipeline = await device.createComputePipelineAsync({ layout: device.createPipelineLayout({ bindGroupLayouts: [bindLayout] }), compute: { module: shader, entryPoint: 'main' } });
    this.groups = [0, 1].map((side) => device.createBindGroup({ layout: bindLayout, entries: [this.states[side]!, this.states[1 - side]!, coefficientBuffer,
      indexBuffer, this.heads, this.sources, sensorBuffer, this.history, this.params].map((buffer, binding) => ({ binding, resource: { buffer, ...(binding === 8 ? { size: 8 } : {}) } })) })) as [GPUBindGroup, GPUBindGroup];
  }
  get stepIndex() { return this.completed; }
  /** Commit new coefficient tables between completed batches. State buffers,
   * sensor clocks and reveal history remain resident and untouched. */
  async openCells(cells: readonly number[]) {
    this.ready();
    const materials = openedMaterials(this.initial.materials, cells);
    if (!cells.length) return;
    await this.updateMaterials(materials);
  }
  async insertMaterials(materials: Uint8Array) {
    this.ready(); this.pending = true;
    const owned = materials.slice();
    try {
      const next = insertAcousticMaterials(await this.readSnapshot(), owned);
      await this.updateMaterials(next.materials, next);
    } finally { this.pending = false; }
  }
  private async updateMaterials(materials: Uint8Array, next?: AcousticSnapshot) {
    const table = gpuCoefficients(this.initial.config, materials), device = this.device;
    this.pending = true; device.pushErrorScope('validation'); let scopeOpen = true;
    const allocated: GPUBuffer[] = [];
    try {
      const buffers = [table.data, table.fastIndices].map((data, index) => {
        const buffer = device.createBuffer({ size: Math.max(16, data.byteLength), usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST, label: `opened barrier coefficients ${index}` });
        allocated.push(buffer); device.queue.writeBuffer(buffer, 0, data); return buffer;
      }) as [GPUBuffer, GPUBuffer];
      const groups = [0, 1].map((side) => device.createBindGroup({ layout: this.pipeline!.getBindGroupLayout(0), entries: [this.states[side]!, this.states[1 - side]!, ...buffers,
        this.heads, this.sources, this.sensorBuffer, this.history, this.params].map((buffer, binding) => ({ binding, resource: { buffer, ...(binding === 8 ? { size: 8 } : {}) } })) })) as [GPUBindGroup, GPUBindGroup];
      if (next) { const packed = this.layout.pack(next.state); for (const state of this.states) device.queue.writeBuffer(state, 0, packed); }
      await device.queue.onSubmittedWorkDone();
      scopeOpen = false; const error = await device.popErrorScope();
      if (error || this.failure) throw new Error(error?.message ?? this.failure);
      for (const old of this.coefficientBuffers) { old.destroy(); this.buffers.splice(this.buffers.indexOf(old), 1); }
      this.coefficientBuffers = buffers; this.buffers.push(...buffers); this.groups = groups; this.initial.materials.set(materials);
      if (next) for (const key of ['p', 'vx', 'vy', 'px', 'py'] as const) this.initial.state[key].set(next.state[key]);
    } catch (error) {
      allocated.forEach((buffer) => buffer.destroy()); this.failure = String(error); throw error;
    } finally { if (scopeOpen) await device.popErrorScope().catch(() => undefined); this.pending = false; }
  }
  async presentOn(canvas: HTMLCanvasElement, width: number, height: number, offscreen = false, dark = false) {
    this.ready();
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) throw new Error('Invalid presentation size.');
    const context = offscreen ? null : canvas.getContext('webgpu'); if (!offscreen && !context) throw new Error('WebGPU presentation unavailable.');
    canvas.width = width; canvas.height = height;
    this.presentation?.context?.unconfigure(); this.presentation?.target?.destroy();
    const format = offscreen ? 'rgba8unorm' : navigator.gpu.getPreferredCanvasFormat(); context?.configure({ device: this.device, format, alphaMode: 'opaque' });
    const target = offscreen ? this.device.createTexture({ size: [width, height], format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC }) : undefined;
    const { width: w, height: h, components } = this.initial.config;
    const shader = this.device.createShaderModule({ code: `
@group(0) @binding(0) var<storage,read> field:array<f32>;
struct Vertex { @builtin(position) position:vec4f, @location(0) uv:vec2f }
@vertex fn vertex(@builtin(vertex_index) i:u32)->Vertex {let p=vec2f(f32((i<<1u)&2u),f32(i&2u));return Vertex(vec4f(p*2.0-1.0,0.0,1.0),p);}
@fragment fn fragment(input:Vertex)->@location(0) vec4f {
 let x=min(u32(input.uv.x*${w}.0),${w - 1}u);let y=min(u32(input.uv.y*${h}.0),${h - 1}u);let i=y*${w}u+x;
 var color=vec3f(0.015,0.025,0.03); let tint=array<vec3f,3>(vec3f(0.4,0.9,1.0),vec3f(1.0,0.3,0.2),vec3f(0.6,0.8,0.35));
 for(var c=0u;c<${components}u;c++){color+=tint[c]*min(1.0,abs(field[${this.packed ? '4u*' : ''}(c*${w * h}u+i)])*24.0);}return vec4f(color,1.0);
}` });
    const pipeline = await this.device.createRenderPipelineAsync({ layout: 'auto', vertex: { module: shader, entryPoint: 'vertex' }, fragment: { module: shader, entryPoint: 'fragment', targets: [{ format }] }, primitive: { topology: 'triangle-list' } });
    const groups = this.states.map((buffer) => this.device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer } }] }));
    this.presentation = { ...(context ? { context } : {}), ...(target ? { target } : {}), pipeline, groups };
    this.reveal?.textures.forEach((texture) => texture.destroy()); this.reveal = undefined;
    if (dark) { this.reveal = createGpuReveal(this.device, this.states, w, h, components, this.packed, format); this.presentation.pipeline = this.reveal.displayPipeline; this.presentation.groups = this.reveal.displayGroups; }
  }
  private ready() {
    if (this.destroyed || this.failure || this.pending) throw new Error(this.failure ?? (this.pending ? 'Acoustic operation already in flight.' : 'Acoustic solver destroyed.'));
  }
  async advance(steps: readonly (readonly SourceIncrement[])[], movingSensors?: SensorTimeline): Promise<SensorBlock> {
    this.ready();
    const positions = sensorTimeline(movingSensors, this.sensors, steps.length, this.initial.config.width, this.initial.config.height);
    const started = performance.now(); this.lastTiming = undefined;
    if (!Number.isSafeInteger(this.completed + steps.length)) throw new Error('Acoustic step overflow.');
    const sources = gpuSources(this.initial.config, this.initial.materials, steps, this.sourceWorkspace); this.sourceWorkspace = sources.workspace;
    const firstStep = this.completed + 1;
    this.pending = true;
    try {
      if (this.sensors.length) this.device.queue.writeBuffer(this.sensorBuffer, 0, new Float32Array(positions.flatMap((row) => row.flatMap((p) => [p.x, p.y]))));
      for (const update of sources.updates) this.device.queue.writeBuffer(this.heads, update.cell * 4, new Uint32Array([update.head]));
      this.device.queue.writeBuffer(this.sources, 0, sources.words);
      const encoder = this.device.createCommandEncoder({ label: 'complete acoustic batch' });
      const pass = encoder.beginComputePass(this.timer ? { timestampWrites: { querySet: this.timer.queries, beginningOfPassWriteIndex: 0, endOfPassWriteIndex: 1 } } : {}); pass.setPipeline(this.pipeline!);
      for (let step = 0; step < steps.length; step++) {
        pass.setBindGroup(0, this.groups![this.side]!, [step * 256]);
        const rows = Math.max(this.initial.config.height, Math.ceil(this.sensors.length * 4 / this.initial.config.width));
        pass.dispatchWorkgroups(Math.ceil(this.initial.config.width * this.initial.config.components / 64), Math.ceil(rows / this.workgroupRows));
        this.side = 1 - this.side;
      }
      pass.end();
      const bytes = steps.length * this.sensors.length * this.initial.config.components * 4 * 4;
      if (this.reveal) {
        const glow = this.reveal;
        const pass = encoder.beginRenderPass({ colorAttachments: [{ view: glow.textures[1 - glow.side]!.createView(), loadOp: 'clear', storeOp: 'store' }] });
        pass.setPipeline(glow.pipeline); pass.setBindGroup(0, glow.groups[this.side * 2 + glow.side]!); pass.draw(3); pass.end(); glow.side = 1 - glow.side;
      }
      if (this.presentation) {
        const draw = encoder.beginRenderPass({ ...(this.timer ? { timestampWrites: { querySet: this.timer.queries, beginningOfPassWriteIndex: 2, endOfPassWriteIndex: 3 } } : {}), colorAttachments: [{ view: (this.presentation.target ?? this.presentation.context!.getCurrentTexture()).createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }] });
        draw.setPipeline(this.presentation.pipeline); draw.setBindGroup(0, this.presentation.groups[this.reveal?.side ?? this.side]!); draw.draw(3); draw.end();
      }
      // Readback follows drawing so its completion includes the entire batch.
      if (bytes) encoder.copyBufferToBuffer(this.history, 0, this.staging, 0, bytes);
      const timerBytes = this.presentation ? 32 : 16;
      if (this.timer) { encoder.resolveQuerySet(this.timer.queries, 0, timerBytes / 8, this.timer.resolve, 0); encoder.copyBufferToBuffer(this.timer.resolve, 0, this.timer.staging, 0, timerBytes); }
      this.device.queue.submit([encoder.finish()]);
      const submitted = performance.now();
      let pressure: Float32Array;
      let attribution = { components: this.initial.config.components, pressure: new Float32Array() };
      await Promise.all([
        bytes ? this.staging.mapAsync(GPUMapMode.READ, 0, bytes) : this.device.queue.onSubmittedWorkDone(),
        ...(this.timer ? [this.timer.staging.mapAsync(GPUMapMode.READ, 0, timerBytes)] : []),
      ]);
      const completed = performance.now();
      if (bytes) {
        const data = new Float32Array(this.staging.getMappedRange(0, bytes).slice(0)); this.staging.unmap();
        pressure = gatherSensorCorners(data, steps.length, this.initial.config.components, this.sensors, 1, positions);
        attribution = gatherSensorAttribution(data, steps.length, this.initial.config.components, this.sensors, 1, positions);
      } else { pressure = new Float32Array(); }
      let gpuTiming = gpuPassTiming(new BigUint64Array());
      if (this.timer) {
        const times = new BigUint64Array(this.timer.staging.getMappedRange(0, timerBytes));
        gpuTiming = gpuPassTiming(times);
        this.timer.staging.unmap();
      }
      if (this.failure || pressure.some((value) => !Number.isFinite(value))) throw new Error(this.failure ?? 'Nonfinite acoustic sensor.');
      this.completed += steps.length;
      this.lastTiming = { submissionMs: submitted - started, completionWaitMs: completed - submitted, sensorDecodeMs: performance.now() - completed, ...gpuTiming };
      return { firstStep, count: steps.length, sensorCount: this.sensors.length, pressure, attribution };
    } catch (error) { this.failure = String(error); throw error; }
    finally { this.pending = false; }
  }
  async snapshot(): Promise<AcousticSnapshot> {
    this.ready(); this.pending = true;
    try { return await this.readSnapshot(); } finally { this.pending = false; }
  }
  private async readSnapshot(): Promise<AcousticSnapshot> {
    const staging = this.device.createBuffer({ size: this.layout.size * 4, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    try {
      const encoder = this.device.createCommandEncoder(); encoder.copyBufferToBuffer(this.states[this.side]!, 0, staging, 0, this.layout.size * 4);
      this.device.queue.submit([encoder.finish()]); await staging.mapAsync(GPUMapMode.READ);
      const packed = new Float32Array(staging.getMappedRange().slice(0));
      if (packed.some((value) => !Number.isFinite(value))) throw new Error('Nonfinite acoustic GPU state.');
      return { version: 1, config: { ...this.initial.config }, step: this.completed, materials: this.initial.materials.slice(), state: this.layout.unpack(packed, this.initial.state) };
    } finally { staging.destroy(); }
  }
  destroy() { this.destroyed = true; this.timer?.queries.destroy(); this.reveal?.textures.forEach((texture) => texture.destroy()); this.presentation?.context?.unconfigure(); this.presentation?.target?.destroy(); for (const buffer of this.buffers) buffer.destroy(); }
}
