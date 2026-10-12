import { CpuAcoustics } from '../cpu/solver';
import type { AcousticSnapshot, SourceIncrement } from '../cpu/solver';
import type { SensorBlock, SensorPoint } from '../sensors';
import { compactHaloLayout, gatherSensorCorners, gpuCoefficients, gpuSources } from './layout';
import type { SourceWorkspace } from './layout';
import { acousticFragment, acousticVertex } from './gl-shader';
import { airFragment } from './air-gl-shader';
import type { AcousticBatchTiming } from './timing';

type Scheduler = { postTask(callback: () => void, options: { delay: number; priority: 'user-visible' }): Promise<void> };
/** Full WebGL2 path, with exact intermediate sources and sensors in two-step fusion. */
export class WebGlAcoustics {
  readonly gl: WebGL2RenderingContext;
  private readonly initial: AcousticSnapshot;
  private readonly textures: WebGLTexture[] = [];
  private readonly framebuffers: WebGLFramebuffer[] = [];
  private readonly programs: WebGLProgram[] = [];
  private readonly computePrograms: WebGLProgram[] = [];
  private readonly airPrograms: WebGLProgram[] = [];
  private readonly shaders: WebGLShader[] = [];
  private readonly vao: WebGLVertexArrayObject;
  private readonly staging: WebGLBuffer;
  private readonly states: [WebGLTexture, WebGLTexture][] = [];
  private readonly fixed: WebGLTexture[] = [];
  private readonly textureWidth: number;
  private readonly historyRows: number;
  private readonly textureHeight: number;
  private readonly compact;
  private completed: number;
  private side = 0;
  private busy = false;
  private failure: string | undefined;
  private disposed = false;
  private sourceWorkspace: SourceWorkspace | undefined;
  lastTiming: AcousticBatchTiming | undefined;
  private presentation: WebGLProgram | undefined;
  private readonly onLost = (event: Event) => { event.preventDefault(); this.failure = 'Acoustic WebGL context lost.'; };
  constructor(readonly canvas: HTMLCanvasElement, snapshot: AcousticSnapshot, readonly sensors: readonly SensorPoint[] = [], readonly temporal = false, readonly partition = false, compactRequested = false) {
    const cpu = CpuAcoustics.restore(snapshot); this.initial = cpu.snapshot(); this.completed = snapshot.step;
    if (sensors.length > 16) throw new Error('Too many acoustic sensors.');
    for (const sensor of sensors) cpu.sample(sensor.x, sensor.y);
    this.sensors = sensors.map((point) => ({ ...point }));
    const { width, height, components } = snapshot.config;
    this.compact = compactHaloLayout(snapshot.config);
    this.compact.enabled &&= compactRequested;
    if (this.compact.enabled && partition) throw new Error('Compact halo and partitioned draws cannot be combined.');
    this.textureWidth = width * components; this.historyRows = Math.ceil(14 * sensors.length * components * 4 / this.textureWidth); this.textureHeight = height + this.historyRows;
    canvas.width = this.textureWidth; canvas.height = this.textureHeight;
    const gl = canvas.getContext('webgl2', { antialias: false, depth: false, stencil: false });
    if (!gl) throw new Error('WebGL2 unavailable.'); this.gl = gl;
    this.vao = gl.createVertexArray()!; this.staging = gl.createBuffer()!;
    canvas.addEventListener('webglcontextlost', this.onLost);
    try {
      if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('Float render targets unavailable.');
      if (Math.max(this.textureWidth, this.textureHeight) > Number(gl.getParameter(gl.MAX_TEXTURE_SIZE))) throw new Error('Acoustic field exceeds texture limits.');
      const state = new Float32Array(this.textureWidth * this.textureHeight * 4), py = new Float32Array(this.textureWidth * this.textureHeight);
      for (let c = 0; c < components; c++) for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const i = c * width * height + y * width + x, j = y * this.textureWidth + c * width + x;
        state.set([snapshot.state.p[i]!, snapshot.state.vx[i]!, snapshot.state.vy[i]!, snapshot.state.px[i]!], j * 4); py[j] = snapshot.state.py[i]!;
      }
      if (this.compact.enabled) {
        for (let c = 0; c < components; c++) for (let i = 0; i < width * height; i++) {
          if (this.compact.haloIndex(i) < 0) state[(Math.floor(i / width) * this.textureWidth + c * width + i % width) * 4 + 3] = 0;
        }
        for (let c = 0; c < components; c++) for (let h = 0; h < this.compact.haloCells; h++) {
          const proxy = this.compact.proxy(h), cell = this.compact.cell(h);
          state[(Math.floor(proxy / width) * this.textureWidth + c * width + proxy % width) * 4 + 3] = snapshot.state.py[c * width * height + cell]!;
        }
      }
      for (let side = 0; side < 2; side++) {
        const pair: [WebGLTexture, WebGLTexture] = [this.texture(this.textureWidth, this.textureHeight, gl.RGBA32F, gl.RGBA, gl.FLOAT, state),
          this.compact.enabled ? this.texture(1, 1, gl.R32F, gl.RED, gl.FLOAT, new Float32Array(1)) : this.texture(this.textureWidth, this.textureHeight, gl.R32F, gl.RED, gl.FLOAT, py)];
        this.states.push(pair); const fbo = gl.createFramebuffer()!; this.framebuffers.push(fbo); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        pair.forEach((texture, index) => { if (!this.compact.enabled || index === 0) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + index, gl.TEXTURE_2D, texture, 0); });
        gl.drawBuffers(this.compact.enabled ? [gl.COLOR_ATTACHMENT0] : [gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Incomplete acoustic float framebuffer.');
      }
      const table = gpuCoefficients(snapshot.config, snapshot.materials), rows = Math.ceil(table.data.length / (256 * 4));
      const data = new Float32Array(rows * 256 * 4); data.set(table.data);
      if (rows > Number(gl.getParameter(gl.MAX_TEXTURE_SIZE))) throw new Error('Acoustic coefficient table exceeds texture limits.');
      this.fixed.push(this.texture(256, rows, gl.RGBA32F, gl.RGBA, gl.FLOAT, data),
        this.texture(width, height, gl.R32UI, gl.RED_INTEGER, gl.UNSIGNED_INT, table.temporalIndices),
        this.texture(width, height, gl.R32UI, gl.RED_INTEGER, gl.UNSIGNED_INT, new Uint32Array(width * height)),
        this.texture(256, 9, gl.RGBA32UI, gl.RGBA_INTEGER, gl.UNSIGNED_INT, new Uint32Array(256 * 9 * 4)));
      for (const count of (temporal ? [1, 2] : [1]) as (1 | 2)[]) {
        const main = this.program(count); this.programs.push(main); this.computePrograms.push(main);
        if (partition) { const air = this.program(count, true); this.programs.push(air); this.airPrograms.push(air); }
      }
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.staging); gl.bufferData(gl.PIXEL_PACK_BUFFER, Math.max(16, this.historyRows * this.textureWidth * 16), gl.STREAM_READ); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      this.check();
    } catch (error) { this.destroy(); throw error; }
  }
  private texture(w: number, h: number, internal: number, format: number, type: number, data: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>) {
    const gl = this.gl, texture = gl.createTexture()!; this.textures.push(texture); gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data); return texture;
  }
  private program(steps: 1 | 2, air = false) {
    const gl = this.gl, program = gl.createProgram()!;
    const compile = (kind: number, source: string) => {
      const shader = gl.createShader(kind)!; this.shaders.push(shader); gl.shaderSource(shader, source); gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'Acoustic shader compilation failed.'); return shader;
    };
    try {
      gl.attachShader(program, compile(gl.VERTEX_SHADER, acousticVertex)); gl.attachShader(program, compile(gl.FRAGMENT_SHADER, air ? airFragment(this.initial.config, steps) : acousticFragment(this.initial.config, steps, this.compact.enabled, this.partition))); gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'Acoustic shader link failed.');
      gl.useProgram(program);
      ['state', 'splitY', 'coefficients', 'indices', 'heads', 'sources'].forEach((name, unit) => gl.uniform1i(gl.getUniformLocation(program, name), unit));
      gl.uniform1i(gl.getUniformLocation(program, 'sensorCount'), this.sensors.length);
      if (this.sensors.length) gl.uniform2fv(gl.getUniformLocation(program, 'sensors'), this.sensors.flatMap((point) => [point.x, point.y]));
      return program;
    } catch (error) { gl.deleteProgram(program); throw error; }
  }
  private check() {
    if (this.disposed || this.failure || this.gl.isContextLost()) throw new Error(this.failure ?? 'Acoustic WebGL unavailable.');
    const error = this.gl.getError(); if (error !== this.gl.NO_ERROR) throw new Error(`Acoustic WebGL error 0x${error.toString(16)}.`);
  }
  private ready() { this.check(); if (this.busy) throw new Error('Acoustic operation already in flight.'); }
  private async complete() {
    const gl = this.gl, fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!fence) throw new Error('Acoustic GPU fence unavailable.'); gl.flush();
    const deadline = performance.now() + 15000, scheduler = (globalThis as typeof globalThis & { scheduler?: Scheduler }).scheduler;
    try { for (;;) {
      this.check(); const status = gl.clientWaitSync(fence, 0, 0);
      if (status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED) return;
      if (status === gl.WAIT_FAILED || performance.now() > deadline) throw new Error('Acoustic GPU completion failed or timed out.');
      if (scheduler?.postTask) await scheduler.postTask(() => {}, { delay: 1, priority: 'user-visible' });
      else await new Promise<void>((resolve) => setTimeout(resolve, 0));
    } } finally { gl.deleteSync(fence); }
  }
  get stepIndex() { return this.completed; }
  presentOn(canvas: HTMLCanvasElement, width: number, height: number, offscreen = false) {
    this.ready();
    if (offscreen) throw new Error('WebGL offscreen diagnostic is not implemented.');
    if (canvas !== this.canvas || !Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) throw new Error('Invalid WebGL presentation surface.');
    const gl = this.gl, { width: w, height: h, components } = this.initial.config;
    const program = gl.createProgram()!;
    for (const [type, code] of [[gl.VERTEX_SHADER, acousticVertex], [gl.FRAGMENT_SHADER, `#version 300 es
precision highp float;precision highp int;
uniform sampler2D field;uniform vec2 size;out vec4 color;
void main(){ivec2 p=ivec2(min(gl_FragCoord.xy/size*vec2(${w}.0,${h}.0),vec2(${w - 1}.0,${h - 1}.0)));
vec3 tint[3]=vec3[3](vec3(0.4,0.9,1.0),vec3(1.0,0.3,0.2),vec3(0.6,0.8,0.35));vec3 result=vec3(0.015,0.025,0.03);
for(int c=0;c<${components};c++)result+=tint[c]*min(1.0,abs(texelFetch(field,p+ivec2(c*${w},0),0).r)*24.0);color=vec4(result,1.0);}`]] as const) {
      const shader = gl.createShader(type)!; this.shaders.push(shader); gl.shaderSource(shader, code); gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) { gl.deleteProgram(program); throw new Error(gl.getShaderInfoLog(shader) ?? 'Presentation compile failed.'); }
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program); if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl.deleteProgram(program); throw new Error('Presentation link failed.'); }
    this.programs.push(program); this.presentation = program; canvas.width = width; canvas.height = height;
    gl.useProgram(program); gl.uniform1i(gl.getUniformLocation(program, 'field'), 0); gl.uniform2f(gl.getUniformLocation(program, 'size'), width, height); this.check();
  }
  async advance(steps: readonly (readonly SourceIncrement[])[]): Promise<SensorBlock> {
    this.ready();
    const started = performance.now(); this.lastTiming = undefined;
    if (!Number.isSafeInteger(this.completed + steps.length)) throw new Error('Acoustic step overflow.');
    const packed = gpuSources(this.initial.config, this.initial.materials, steps, this.sourceWorkspace), firstStep = this.completed + 1; this.sourceWorkspace = packed.workspace;
    this.busy = true;
    const gl = this.gl, { width, height } = this.initial.config;
    try {
      gl.bindTexture(gl.TEXTURE_2D, this.fixed[2]!);
      for (const update of packed.updates) gl.texSubImage2D(gl.TEXTURE_2D, 0, update.cell % width, Math.floor(update.cell / width), 1, 1, gl.RED_INTEGER, gl.UNSIGNED_INT, new Uint32Array([update.head]));
      const rows = Math.ceil(packed.words.length / (256 * 4)), records = new Uint32Array(256 * rows * 4); records.set(packed.words);
      gl.bindTexture(gl.TEXTURE_2D, this.fixed[3]!); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, rows, gl.RGBA_INTEGER, gl.UNSIGNED_INT, records);
      gl.bindVertexArray(this.vao); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.DITHER);
      gl.viewport(0, 0, this.textureWidth, this.textureHeight);
      for (let step = 0; step < steps.length;) {
        const count = this.temporal && step + 1 < steps.length ? 2 : 1, program = this.computePrograms[count - 1]!;
        gl.useProgram(program); gl.uniform1i(gl.getUniformLocation(program, 'step'), step);
        [...this.states[this.side]!, ...this.fixed].forEach((texture, unit) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, texture); });
        const attachments = this.compact.enabled ? [gl.COLOR_ATTACHMENT0] : [gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1];
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffers[1 - this.side]!); gl.drawBuffers(attachments);
        gl.invalidateFramebuffer(gl.FRAMEBUFFER, attachments); gl.drawArrays(gl.TRIANGLES, 0, 3);
        if (this.partition) {
          const air = this.airPrograms[count - 1]!; gl.useProgram(air); gl.uniform1i(gl.getUniformLocation(air, 'step'), step);
          gl.drawBuffers([gl.COLOR_ATTACHMENT0]); gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
        this.side = 1 - this.side; step += count;
      }
      if (this.sensors.length) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffers[this.side]!); gl.readBuffer(gl.COLOR_ATTACHMENT0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.staging);
        gl.readPixels(0, height, this.textureWidth, this.historyRows, gl.RGBA, gl.FLOAT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      }
      if (this.presentation) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.drawBuffers([gl.BACK]); gl.viewport(0, 0, this.canvas.width, this.canvas.height);
        gl.useProgram(this.presentation); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.states[this.side]![0]); gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      const submitted = performance.now();
      await this.complete();
      const completed = performance.now();
      let pressure = new Float32Array(steps.length * this.sensors.length);
      if (pressure.length) {
        const data = new Float32Array(this.textureWidth * this.historyRows * 4);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.staging); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, data); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
        pressure = gatherSensorCorners(data, steps.length, this.initial.config.components, this.sensors);
        if (pressure.some((value) => !Number.isFinite(value))) throw new Error('Nonfinite acoustic sensor.');
      }
      this.check(); this.completed += steps.length;
      this.lastTiming = { submissionMs: submitted - started, completionWaitMs: completed - submitted, sensorDecodeMs: performance.now() - completed };
      return { firstStep, count: steps.length, sensorCount: this.sensors.length, pressure };
    } catch (error) { this.failure = String(error); throw error; } finally { this.busy = false; }
  }
  async snapshot(): Promise<AcousticSnapshot> {
    this.ready(); this.busy = true;
    try {
      await this.complete();
      const gl = this.gl, { width, height, components } = this.initial.config;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffers[this.side]!); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      const state = new Float32Array(this.textureWidth * height * 4), py = new Float32Array(state.length);
      gl.readBuffer(gl.COLOR_ATTACHMENT0); gl.readPixels(0, 0, this.textureWidth, height, gl.RGBA, gl.FLOAT, state);
      if (!this.compact.enabled) { gl.readBuffer(gl.COLOR_ATTACHMENT1); gl.readPixels(0, 0, this.textureWidth, height, gl.RGBA, gl.FLOAT, py); } this.check();
      const result = CpuAcoustics.restore(this.initial).snapshot(); result.step = this.completed;
      for (let c = 0; c < components; c++) for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const i = c * width * height + y * width + x, j = y * this.textureWidth + c * width + x;
        result.state.p[i] = state[j * 4]!; result.state.vx[i] = state[j * 4 + 1]!; result.state.vy[i] = state[j * 4 + 2]!;
        if (!this.compact.enabled) {
          if ((this.initial.config.haloLoss ?? 120) > 0 && this.compact.haloIndex(y * width + x) >= 0) { result.state.px[i] = state[j * 4 + 3]!; result.state.py[i] = py[j * 4]!; }
        }
        else {
          const h = this.compact.haloIndex(y * width + x);
          if (h >= 0) {
            const proxy = this.compact.proxy(h), address = Math.floor(proxy / width) * this.textureWidth + c * width + proxy % width;
            result.state.px[i] = state[j * 4 + 3]!; result.state.py[i] = state[address * 4 + 3]!;
          }
        }
      }
      for (const name of ['p', 'vx', 'vy', 'px', 'py'] as const) if (result.state[name].some((value) => !Number.isFinite(value))) throw new Error('Nonfinite acoustic GPU state.');
      return result;
    } finally { this.busy = false; }
  }
  destroy() {
    if (this.disposed) return; this.disposed = true; const gl = this.gl;
    this.canvas.removeEventListener('webglcontextlost', this.onLost);
    for (const texture of this.textures) gl.deleteTexture(texture);
    for (const framebuffer of this.framebuffers) gl.deleteFramebuffer(framebuffer);
    for (const program of this.programs) gl.deleteProgram(program);
    for (const shader of this.shaders) gl.deleteShader(shader);
    gl.deleteBuffer(this.staging); gl.deleteVertexArray(this.vao);
  }
}
