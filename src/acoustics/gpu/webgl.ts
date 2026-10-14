import { CpuAcoustics } from '../cpu/solver';
import type { AcousticSnapshot, SourceIncrement } from '../cpu/solver';
import type { SensorBlock, SensorPoint } from '../sensors';
import { sensorTimeline } from '../sensors';
import type { SensorTimeline } from '../sensors';
import { compactHaloLayout, gatherSensorAttribution, gatherSensorCorners, gpuCoefficients, gpuSources, vectorTextureLayout } from './layout';
import type { SourceWorkspace } from './layout';
import { acousticFragment, acousticVertex } from './gl-shader';
import { airFragment } from './air-gl-shader';
import { vectorAcousticFragment } from './vector-gl-shader';
import type { AcousticBatchTiming } from './timing';
import { coefficientRegions, regionVertex, splitSourceRegions } from './regions';
import { revealGl, revealPresentGl } from './reveal';
import { openedMaterials } from '../geometry';
import { insertAcousticMaterials } from '../insertion';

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
  private readonly quietPrograms: WebGLProgram[] = [];
  private previousSourceCells: string | undefined;
  private readonly proxyPrograms: WebGLProgram[] = [];
  private proxyBuffer: WebGLBuffer | undefined;
  private proxyCount = 0;
  private readonly shaders: WebGLShader[] = [];
  private readonly regionBuffers: { general: WebGLBuffer; generalCount: number; air: WebGLBuffer; airCount: number; airData: Float32Array<ArrayBuffer>; quiet: WebGLBuffer; quietCount: number }[] = [];
  private readonly vao: WebGLVertexArrayObject;
  private readonly staging: WebGLBuffer;
  private readonly states: WebGLTexture[][] = [];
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
  private readonly timer: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;
  lastTiming: AcousticBatchTiming | undefined;
  private presentation: WebGLProgram | undefined;
  private reveal: { textures: WebGLTexture[]; framebuffers: WebGLFramebuffer[]; program: WebGLProgram; side: number } | undefined;
  private readonly onLost = (event: Event) => { event.preventDefault(); this.failure = 'Acoustic WebGL context lost.'; };
  constructor(readonly canvas: HTMLCanvasElement, snapshot: AcousticSnapshot, readonly sensors: readonly SensorPoint[] = [], readonly temporal = false, readonly partition = false, compactRequested = false, readonly regions = false, readonly scalar = false, readonly sparse = false, readonly vector = false, readonly lean = false) {
    const cpu = CpuAcoustics.restore(snapshot); this.initial = cpu.snapshot(); this.completed = snapshot.step;
    if (sensors.length > 16) throw new Error('Too many acoustic sensors.');
    for (const sensor of sensors) cpu.sample(sensor.x, sensor.y);
    this.sensors = sensors.map((point) => ({ ...point }));
    const { width, height, components } = snapshot.config;
    this.compact = compactHaloLayout(snapshot.config);
    this.compact.enabled &&= compactRequested;
    if (this.compact.enabled && partition && !regions) throw new Error('Compact partitioning requires exact region draws.');
    if (regions && !partition) throw new Error('Region draws require partitioning.');
    if (scalar && this.compact.enabled) throw new Error('Scalar textures cannot use compact halo storage.');
    if (sparse && !regions) throw new Error('Sparse source specialization requires region draws.');
    if (vector && (components !== 3 || partition || compactRequested || regions || scalar || sparse)) throw new Error('Incompatible vector texture options.');
    if (lean && (scalar || vector || partition || compactRequested || temporal)) throw new Error('Lean air experiment requires the fused layout.');
    this.textureWidth = vector ? width : width * components; this.historyRows = Math.ceil(14 * sensors.length * components * 4 / this.textureWidth); this.textureHeight = height + this.historyRows;
    canvas.width = this.textureWidth; canvas.height = this.textureHeight;
    const gl = canvas.getContext('webgl2', { antialias: false, depth: false, stencil: false });
    if (!gl) throw new Error('WebGL2 unavailable.'); this.gl = gl;
    this.timer = gl.getExtension('EXT_disjoint_timer_query_webgl2') as typeof this.timer;
    this.vao = gl.createVertexArray()!; this.staging = gl.createBuffer()!;
    canvas.addEventListener('webglcontextlost', this.onLost);
    try {
      if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('Float render targets unavailable.');
      if (Math.max(this.textureWidth, this.textureHeight) > Number(gl.getParameter(gl.MAX_TEXTURE_SIZE))) throw new Error('Acoustic field exceeds texture limits.');
      const state = new Float32Array(this.textureWidth * this.textureHeight * 4), py = new Float32Array(this.textureWidth * this.textureHeight);
      for (let c = 0; !vector && c < components; c++) for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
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
        const pair: WebGLTexture[] = vector ? vectorTextureLayout(snapshot.config, this.textureHeight).pack(snapshot.state).map((plane) => this.texture(this.textureWidth, this.textureHeight, gl.RGBA32F, gl.RGBA, gl.FLOAT, plane)) : scalar ? [0, 1, 2].map((lane) => this.texture(this.textureWidth, this.textureHeight, gl.R32F, gl.RED, gl.FLOAT, state.filter((_, i) => i % 4 === lane))) : [this.texture(this.textureWidth, this.textureHeight, gl.RGBA32F, gl.RGBA, gl.FLOAT, state),
          this.compact.enabled ? this.texture(1, 1, gl.R32F, gl.RED, gl.FLOAT, new Float32Array(1)) : this.texture(this.textureWidth, this.textureHeight, gl.R32F, gl.RED, gl.FLOAT, py)];
        if (scalar) {
          const aux = new Float32Array(py.length * 2);
          for (let i = 0; i < py.length; i++) { aux[i * 2] = state[i * 4 + 3]!; aux[i * 2 + 1] = py[i]!; }
          pair.push(this.texture(this.textureWidth, this.textureHeight, gl.RG32F, gl.RG, gl.FLOAT, aux));
        }
        this.states.push(pair); const fbo = gl.createFramebuffer()!; this.framebuffers.push(fbo); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        pair.forEach((texture, index) => { if (!this.compact.enabled || index === 0) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + index, gl.TEXTURE_2D, texture, 0); });
        gl.drawBuffers(this.attachments());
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
        if (sparse) { const quiet = this.program(count, true, false, true); this.programs.push(quiet); this.quietPrograms.push(quiet); }
        if (regions && this.compact.enabled) { const proxy = this.program(count, false, true); this.programs.push(proxy); this.proxyPrograms.push(proxy); }
      }
      this.updateRegions(table.temporalIndices);
      if (regions && this.compact.enabled && this.compact.haloCells) {
        const halo = snapshot.config.halo ?? 0, iw = width - 2 * halo;
        const rows = Math.floor(this.compact.haloCells / iw), tail = this.compact.haloCells % iw, rectangles: number[] = [];
        for (let c = 0; c < components; c++) {
          if (rows) rectangles.push(c * width + halo, halo, c * width + halo + iw, halo + rows);
          if (tail) rectangles.push(c * width + halo, halo + rows, c * width + halo + tail, halo + rows + 1);
        }
        this.proxyBuffer = gl.createBuffer()!; this.proxyCount = rectangles.length / 4;
        gl.bindBuffer(gl.ARRAY_BUFFER, this.proxyBuffer); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(rectangles), gl.STATIC_DRAW);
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
  private program(steps: 1 | 2, air = false, proxy = false, quiet = false) {
    const gl = this.gl, program = gl.createProgram()!;
    const compile = (kind: number, source: string) => {
      const shader = gl.createShader(kind)!; this.shaders.push(shader); gl.shaderSource(shader, source); gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'Acoustic shader compilation failed.'); return shader;
    };
    try {
      gl.attachShader(program, compile(gl.VERTEX_SHADER, this.regions ? regionVertex(this.textureWidth, this.textureHeight) : acousticVertex)); gl.attachShader(program, compile(gl.FRAGMENT_SHADER, this.vector ? vectorAcousticFragment(this.initial.config, steps) : air ? airFragment(this.initial.config, steps, this.regions, this.scalar, quiet) : acousticFragment(this.initial.config, steps, this.compact.enabled, this.partition && !this.regions, this.scalar, this.regions, proxy, this.lean))); gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'Acoustic shader link failed.');
      gl.useProgram(program);
      (this.scalar || this.vector ? ['state', 'velocityX', 'velocityY', 'splitY', 'coefficients', 'indices', 'heads', 'sources'] : ['state', 'splitY', 'coefficients', 'indices', 'heads', 'sources']).forEach((name, unit) => gl.uniform1i(gl.getUniformLocation(program, name), unit));
      gl.uniform1i(gl.getUniformLocation(program, 'sensorCount'), this.sensors.length);
      if (this.sensors.length) {
        const points = new Float32Array(64), fixed = this.sensors.flatMap((point) => [point.x, point.y]);
        points.set(fixed); points.set(fixed, 32); gl.uniform2fv(gl.getUniformLocation(program, 'sensors'), points);
      }
      return program;
    } catch (error) { gl.deleteProgram(program); throw error; }
  }
  private check() {
    if (this.disposed || this.failure || this.gl.isContextLost()) throw new Error(this.failure ?? 'Acoustic WebGL unavailable.');
    const error = this.gl.getError(); if (error !== this.gl.NO_ERROR) throw new Error(`Acoustic WebGL error 0x${error.toString(16)}.`);
  }
  private attachments() { return Array.from({ length: this.scalar || this.vector ? 4 : this.compact.enabled ? 1 : 2 }, (_, i) => this.gl.COLOR_ATTACHMENT0 + i); }
  private updateRegions(indices: Uint32Array) {
    if (!this.regions) return;
    const gl = this.gl, { width, height, components } = this.initial.config;
    for (const [index, count] of (this.temporal ? [1, 2] : [1]).entries()) {
      const cover = coefficientRegions(width, height, indices, count === 1 ? 0x80000000 : 0x40000000), previous = this.regionBuffers[index];
      const make = (rectangles: Float32Array, history: boolean, existing?: WebGLBuffer) => {
        const values: number[] = [];
        for (let c = 0; c < components; c++) for (let i = 0; i < rectangles.length; i += 4) values.push(rectangles[i]! + c * width, rectangles[i + 1]!, rectangles[i + 2]! + c * width, rectangles[i + 3]!);
        if (history && this.historyRows) values.push(0, height, this.textureWidth, this.textureHeight);
        const data = new Float32Array(values), buffer = existing ?? gl.createBuffer()!;
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        return { buffer, count: values.length / 4, data };
      };
      const general = make(cover.general, true, previous?.general), air = make(cover.air, false, previous?.air);
      this.regionBuffers[index] = { general: general.buffer, generalCount: general.count, air: air.buffer, airCount: air.count, airData: air.data, quiet: previous?.quiet ?? gl.createBuffer()!, quietCount: 0 };
    }
    this.previousSourceCells = undefined;
  }
  /** Opens barriers without replacing any field, sensor or reveal texture. */
  async openCells(cells: readonly number[]) {
    this.ready();
    const materials = openedMaterials(this.initial.materials, cells);
    if (!cells.length) return;
    await this.updateMaterials(materials);
  }
  async insertMaterials(materials: Uint8Array) {
    this.ready(); this.busy = true;
    const owned = materials.slice();
    try {
      const next = insertAcousticMaterials(await this.readSnapshot(), owned);
      await this.updateMaterials(next.materials, next);
    } finally { this.busy = false; }
  }
  private uploadState(snapshot: AcousticSnapshot) {
    const gl = this.gl, { width, height, components } = snapshot.config;
    let planes: Float32Array<ArrayBuffer>[];
    if (this.vector) planes = vectorTextureLayout(snapshot.config, this.textureHeight).pack(snapshot.state);
    else {
      const state = new Float32Array(this.textureWidth * this.textureHeight * 4), py = new Float32Array(this.textureWidth * this.textureHeight);
      for (let c = 0; c < components; c++) for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const i = c * width * height + y * width + x, j = y * this.textureWidth + c * width + x;
        state.set([snapshot.state.p[i]!, snapshot.state.vx[i]!, snapshot.state.vy[i]!, snapshot.state.px[i]!], j * 4); py[j] = snapshot.state.py[i]!;
      }
      if (this.compact.enabled) {
        for (let c = 0; c < components; c++) for (let i = 0; i < width * height; i++) if (this.compact.haloIndex(i) < 0) state[(Math.floor(i / width) * this.textureWidth + c * width + i % width) * 4 + 3] = 0;
        for (let c = 0; c < components; c++) for (let h = 0; h < this.compact.haloCells; h++) {
          const proxy = this.compact.proxy(h), cell = this.compact.cell(h);
          state[(Math.floor(proxy / width) * this.textureWidth + c * width + proxy % width) * 4 + 3] = snapshot.state.py[c * width * height + cell]!;
        }
      }
      planes = this.scalar ? [0, 1, 2].map((lane) => state.filter((_, i) => i % 4 === lane)) : [state, py];
      if (this.scalar) {
        const aux = new Float32Array(py.length * 2);
        for (let i = 0; i < py.length; i++) { aux[i * 2] = state[i * 4 + 3]!; aux[i * 2 + 1] = py[i]!; }
        planes.push(aux);
      }
    }
    for (const textures of this.states) for (let i = 0; i < textures.length; i++) {
      if (this.compact.enabled && i > 0) continue;
      gl.bindTexture(gl.TEXTURE_2D, textures[i]!);
      const format = this.vector ? gl.RGBA : this.scalar ? i === 3 ? gl.RG : gl.RED : i === 0 ? gl.RGBA : gl.RED;
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.textureWidth, this.textureHeight, format, gl.FLOAT, planes[i]!);
    }
  }
  private async updateMaterials(materials: Uint8Array, snapshot?: AcousticSnapshot) {
    const table = gpuCoefficients(this.initial.config, materials), gl = this.gl;
    const rows = Math.ceil(table.data.length / (256 * 4));
    if (rows > Number(gl.getParameter(gl.MAX_TEXTURE_SIZE))) throw new Error('Acoustic coefficient table exceeds texture limits.');
    const data = new Float32Array(rows * 256 * 4); data.set(table.data);
    this.busy = true;
    const old = this.fixed.slice(0, 2);
    try {
      const next = [this.texture(256, rows, gl.RGBA32F, gl.RGBA, gl.FLOAT, data),
        this.texture(this.initial.config.width, this.initial.config.height, gl.R32UI, gl.RED_INTEGER, gl.UNSIGNED_INT, table.temporalIndices)];
      this.updateRegions(table.temporalIndices);
      if (snapshot) { this.uploadState(snapshot); await this.complete(); }
      this.check();
      this.fixed[0] = next[0]!; this.fixed[1] = next[1]!; this.initial.materials.set(materials);
      if (snapshot) for (const key of ['p', 'vx', 'vy', 'px', 'py'] as const) this.initial.state[key].set(snapshot.state[key]);
      for (const texture of old) { gl.deleteTexture(texture); this.textures.splice(this.textures.indexOf(texture), 1); }
    } catch (error) { this.failure = String(error); throw error; }
    finally { this.busy = false; }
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
  presentOn(canvas: HTMLCanvasElement, width: number, height: number, offscreen = false, dark = false) {
    this.ready();
    if (offscreen) throw new Error('WebGL offscreen diagnostic is not implemented.');
    if (canvas !== this.canvas || !Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) throw new Error('Invalid WebGL presentation surface.');
    const gl = this.gl, { width: w, height: h, components } = this.initial.config;
    const program = gl.createProgram()!;
    for (const [type, code] of [[gl.VERTEX_SHADER, acousticVertex], [gl.FRAGMENT_SHADER, dark ? revealPresentGl(w, h) : `#version 300 es
precision highp float;precision highp int;
uniform sampler2D field;uniform vec2 size;out vec4 color;
void main(){ivec2 p=ivec2(min(gl_FragCoord.xy/size*vec2(${w}.0,${h}.0),vec2(${w - 1}.0,${h - 1}.0)));
vec3 tint[3]=vec3[3](vec3(0.4,0.9,1.0),vec3(1.0,0.3,0.2),vec3(0.6,0.8,0.35));vec3 result=vec3(0.015,0.025,0.03);
for(int c=0;c<${components};c++)result+=tint[c]*min(1.0,abs(${this.vector ? 'texelFetch(field,p,0)[c]' : `texelFetch(field,p+ivec2(c*${w},0),0).r`})*24.0);color=vec4(result,1.0);}`]] as const) {
      const shader = gl.createShader(type)!; this.shaders.push(shader); gl.shaderSource(shader, code); gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) { gl.deleteProgram(program); throw new Error(gl.getShaderInfoLog(shader) ?? 'Presentation compile failed.'); }
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program); if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl.deleteProgram(program); throw new Error('Presentation link failed.'); }
    this.programs.push(program); this.presentation = program; canvas.width = width; canvas.height = height;
    gl.useProgram(program); gl.uniform1i(gl.getUniformLocation(program, 'field'), 0); gl.uniform2f(gl.getUniformLocation(program, 'size'), width, height); this.check();
    if (dark) {
      const glow = gl.createProgram()!; this.programs.push(glow);
      for (const [type, code] of [[gl.VERTEX_SHADER, acousticVertex], [gl.FRAGMENT_SHADER, revealGl(w, h, components, this.vector)]] as const) {
        const shader = gl.createShader(type)!; this.shaders.push(shader); gl.shaderSource(shader, code); gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'Glow shader failed.'); gl.attachShader(glow, shader);
      }
      gl.linkProgram(glow); if (!gl.getProgramParameter(glow, gl.LINK_STATUS)) throw new Error('Glow link failed.');
      const textures = [0, 1].map(() => this.texture(w, h, gl.RGBA16F, gl.RGBA, gl.FLOAT, new Float32Array(w * h * 4)));
      const framebuffers = textures.map((texture) => { const target = gl.createFramebuffer()!; this.framebuffers.push(target); gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0]); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Glow framebuffer incomplete.'); return target; });
      gl.useProgram(glow); gl.uniform1i(gl.getUniformLocation(glow, 'field'), 0); gl.uniform1i(gl.getUniformLocation(glow, 'previous'), 1);
      this.reveal = { textures, framebuffers, program: glow, side: 0 }; this.check();
    }
  }
  async advance(steps: readonly (readonly SourceIncrement[])[], movingSensors?: SensorTimeline): Promise<SensorBlock> {
    this.ready();
    const positions = sensorTimeline(movingSensors, this.sensors, steps.length, this.initial.config.width, this.initial.config.height);
    const started = performance.now(); this.lastTiming = undefined;
    const queries: WebGLQuery[] = []; let activeQuery = false;
    const beginTimer = () => { if (!this.timer) return; const query = this.gl.createQuery(); if (!query) throw new Error('GPU query allocation failed.'); queries.push(query); this.gl.beginQuery(this.timer.TIME_ELAPSED_EXT, query); activeQuery = true; };
    const endTimer = () => { if (this.timer && activeQuery) { this.gl.endQuery(this.timer.TIME_ELAPSED_EXT); activeQuery = false; } };
    if (!Number.isSafeInteger(this.completed + steps.length)) throw new Error('Acoustic step overflow.');
    const packed = gpuSources(this.initial.config, this.initial.materials, steps, this.sourceWorkspace), firstStep = this.completed + 1; this.sourceWorkspace = packed.workspace;
    this.busy = true;
    const gl = this.gl, { width, height } = this.initial.config;
    try {
      const sourceCells = packed.workspace.active.join(',');
      if (this.sparse && sourceCells !== this.previousSourceCells) {
        for (const [k, region] of this.regionBuffers.entries()) {
          const split = splitSourceRegions(region.airData, width, this.initial.config.components, packed.workspace.active, k);
          gl.bindBuffer(gl.ARRAY_BUFFER, region.air); gl.bufferData(gl.ARRAY_BUFFER, split.affected, gl.DYNAMIC_DRAW); region.airCount = split.affected.length / 4;
          gl.bindBuffer(gl.ARRAY_BUFFER, region.quiet); gl.bufferData(gl.ARRAY_BUFFER, split.untouched, gl.DYNAMIC_DRAW); region.quietCount = split.untouched.length / 4;
        }
        this.previousSourceCells = sourceCells;
      }
      gl.bindTexture(gl.TEXTURE_2D, this.fixed[2]!);
      for (const update of packed.updates) gl.texSubImage2D(gl.TEXTURE_2D, 0, update.cell % width, Math.floor(update.cell / width), 1, 1, gl.RED_INTEGER, gl.UNSIGNED_INT, new Uint32Array([update.head]));
      const rows = Math.ceil(packed.words.length / (256 * 4)), records = new Uint32Array(256 * rows * 4); records.set(packed.words);
      gl.bindTexture(gl.TEXTURE_2D, this.fixed[3]!); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, rows, gl.RGBA_INTEGER, gl.UNSIGNED_INT, records);
      gl.bindVertexArray(this.vao); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.DITHER);
      gl.viewport(0, 0, this.textureWidth, this.textureHeight);
      beginTimer();
      for (let step = 0; step < steps.length;) {
        const count = this.temporal && step + 1 < steps.length ? 2 : 1, program = this.computePrograms[count - 1]!;
        gl.useProgram(program); gl.uniform1i(gl.getUniformLocation(program, 'step'), step);
        if (this.sensors.length) {
          const points = new Float32Array(64);
          points.set(positions[step]!.flatMap((p) => [p.x, p.y])); points.set(positions[Math.min(step + 1, steps.length - 1)]!.flatMap((p) => [p.x, p.y]), 32);
          gl.uniform2fv(gl.getUniformLocation(program, 'sensors'), points);
        }
        [...this.states[this.side]!, ...this.fixed].forEach((texture, unit) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, texture); });
        const attachments = this.attachments();
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffers[1 - this.side]!); gl.drawBuffers(attachments);
        gl.invalidateFramebuffer(gl.FRAMEBUFFER, attachments);
        const regions = this.regionBuffers[count - 1];
        const regionDraw = (buffer: WebGLBuffer, count: number) => {
          gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(0, 1);
          gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, count);
        };
        if (regions) regionDraw(regions.general, regions.generalCount); else gl.drawArrays(gl.TRIANGLES, 0, 3);
        if (this.partition) {
          const air = this.airPrograms[count - 1]!; gl.useProgram(air); gl.uniform1i(gl.getUniformLocation(air, 'step'), step);
          gl.drawBuffers(this.scalar ? [gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2] : [gl.COLOR_ATTACHMENT0]);
          if (regions) regionDraw(regions.air, regions.airCount); else gl.drawArrays(gl.TRIANGLES, 0, 3);
          if (regions && this.sparse) {
            gl.useProgram(this.quietPrograms[count - 1]!); regionDraw(regions.quiet, regions.quietCount);
          }
        }
        if (regions && this.proxyBuffer) {
          const proxy = this.proxyPrograms[count - 1]!; gl.useProgram(proxy); gl.uniform1i(gl.getUniformLocation(proxy, 'step'), step);
          gl.colorMask(false, false, false, true); regionDraw(this.proxyBuffer, this.proxyCount); gl.colorMask(true, true, true, true);
        }
        this.side = 1 - this.side; step += count;
      }
      endTimer();
      if (this.sensors.length) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffers[this.side]!); gl.readBuffer(gl.COLOR_ATTACHMENT0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.staging);
        gl.readPixels(0, height, this.textureWidth, this.historyRows, gl.RGBA, gl.FLOAT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      }
      if (this.presentation) {
        beginTimer();
        gl.disableVertexAttribArray(0); gl.vertexAttribDivisor(0, 0);
        if (this.reveal) {
          const glow = this.reveal; gl.bindFramebuffer(gl.FRAMEBUFFER, glow.framebuffers[1 - glow.side]!); gl.drawBuffers([gl.COLOR_ATTACHMENT0]); gl.viewport(0, 0, this.initial.config.width, height);
          gl.useProgram(glow.program); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.states[this.side]![0]!); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, glow.textures[glow.side]!); gl.drawArrays(gl.TRIANGLES, 0, 3); glow.side = 1 - glow.side;
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.drawBuffers([gl.BACK]); gl.viewport(0, 0, this.canvas.width, this.canvas.height);
        gl.useProgram(this.presentation); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.reveal ? this.reveal.textures[this.reveal.side]! : this.states[this.side]![0]!); gl.drawArrays(gl.TRIANGLES, 0, 3);
        endTimer();
      }
      const submitted = performance.now();
      await this.complete();
      const completed = performance.now();
      let pressure = new Float32Array(steps.length * this.sensors.length);
      let attribution = { components: this.initial.config.components, pressure: new Float32Array() };
      if (pressure.length) {
        const data = new Float32Array(this.textureWidth * this.historyRows * 4);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.staging); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, data); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
        pressure = gatherSensorCorners(data, steps.length, this.initial.config.components, this.sensors, 4, positions);
        attribution = gatherSensorAttribution(data, steps.length, this.initial.config.components, this.sensors, 4, positions);
        if (pressure.some((value) => !Number.isFinite(value))) throw new Error('Nonfinite acoustic sensor.');
      }
      this.check(); this.completed += steps.length;
      const queryMs = (index: number): number | null => {
        const query = queries[index]; if (!this.timer || !query || gl.getParameter(this.timer.GPU_DISJOINT_EXT) || !gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) return null;
        const ns = Number(gl.getQueryParameter(query, gl.QUERY_RESULT)); return Number.isFinite(ns) && ns >= 0 ? ns / 1e6 : null;
      };
      this.lastTiming = { submissionMs: submitted - started, completionWaitMs: completed - submitted, sensorDecodeMs: performance.now() - completed, gpuComputeMs: queryMs(0), gpuRenderMs: queryMs(1) };
      return { firstStep, count: steps.length, sensorCount: this.sensors.length, pressure, attribution };
    } catch (error) { this.failure = String(error); throw error; } finally { endTimer(); for (const query of queries) this.gl.deleteQuery(query); this.busy = false; }
  }
  async snapshot(): Promise<AcousticSnapshot> {
    this.ready(); this.busy = true;
    try { return await this.readSnapshot(); } finally { this.busy = false; }
  }
  private async readSnapshot(): Promise<AcousticSnapshot> {
      await this.complete();
      const gl = this.gl, { width, height, components } = this.initial.config;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffers[this.side]!); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      const state = new Float32Array(this.textureWidth * height * 4), py = new Float32Array(state.length);
      gl.readBuffer(gl.COLOR_ATTACHMENT0); gl.readPixels(0, 0, this.textureWidth, height, gl.RGBA, gl.FLOAT, state);
      if (this.vector) {
        const planes = [state];
        for (let lane = 1; lane < 4; lane++) { const data = new Float32Array(state.length); gl.readBuffer(gl.COLOR_ATTACHMENT0 + lane); gl.readPixels(0, 0, this.textureWidth, height, gl.RGBA, gl.FLOAT, data); planes.push(data); }
        this.check();
        const result: AcousticSnapshot = { ...this.initial, step: this.completed, config: { ...this.initial.config }, materials: this.initial.materials.slice(), state: vectorTextureLayout(this.initial.config).unpack(planes, this.initial.state) };
        if ((['p', 'vx', 'vy', 'px', 'py'] as const).some((name) => result.state[name].some((value) => !Number.isFinite(value)))) throw new Error('Nonfinite vector GPU state.');
        return result;
      }
      if (this.scalar) {
        const result = CpuAcoustics.restore(this.initial).snapshot(); result.step = this.completed;
        const planes = [state];
        for (let lane = 1; lane < 4; lane++) { const data = new Float32Array(state.length); gl.readBuffer(gl.COLOR_ATTACHMENT0 + lane); gl.readPixels(0, 0, this.textureWidth, height, gl.RGBA, gl.FLOAT, data); planes.push(data); }
        this.check();
        for (let c = 0; c < components; c++) for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
          const i = c * width * height + y * width + x, j = (y * this.textureWidth + c * width + x) * 4;
          result.state.p[i] = planes[0]![j]!; result.state.vx[i] = planes[1]![j]!; result.state.vy[i] = planes[2]![j]!;
          if ((this.initial.config.haloLoss ?? 120) > 0 && this.compact.haloIndex(y * width + x) >= 0) { result.state.px[i] = planes[3]![j]!; result.state.py[i] = planes[3]![j + 1]!; }
        }
        for (const name of ['p', 'vx', 'vy', 'px', 'py'] as const) if (result.state[name].some((value) => !Number.isFinite(value))) throw new Error('Nonfinite scalar GPU state.');
        return result;
      }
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
  }
  destroy() {
    if (this.disposed) return; this.disposed = true; const gl = this.gl;
    this.canvas.removeEventListener('webglcontextlost', this.onLost);
    for (const texture of this.textures) gl.deleteTexture(texture);
    for (const framebuffer of this.framebuffers) gl.deleteFramebuffer(framebuffer);
    for (const program of this.programs) gl.deleteProgram(program);
    for (const shader of this.shaders) gl.deleteShader(shader);
    for (const region of this.regionBuffers) { gl.deleteBuffer(region.general); gl.deleteBuffer(region.air); gl.deleteBuffer(region.quiet); }
    if (this.proxyBuffer) gl.deleteBuffer(this.proxyBuffer);
    gl.deleteBuffer(this.staging); gl.deleteVertexArray(this.vao);
  }
}
