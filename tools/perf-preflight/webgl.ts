/** Bare, rigid-boundary FDTD cost only: no materials, PML, sources, sensors, or scene drawing. */
type Config = { width: number; height: number; components: 1 | 3; lambda: number };
type State = { p: Float32Array; vx: Float32Array; vy: Float32Array };
type Timing = { submitMs: number; completionMs: number; gpuMs: number | null };
type TimerExtension = { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number };
type TextureState = { p: WebGLTexture; vx: WebGLTexture; vy: WebGLTexture };
const SUBSTEPS = 14;
const TIMEOUT_MS = 15_000;

export async function createWebGLBackend(canvas: HTMLCanvasElement, config: Config, initial: State) {
  const { width, height, components, lambda } = config;
  const lanes = components === 1 ? 1 : 4;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1
    || ![1, 3].includes(components) || !Number.isFinite(lambda) || lambda <= 0 || lambda > Math.SQRT1_2) {
    throw new Error('Invalid WebGL FDTD dimensions, components, or Courant number.');
  }
  for (const values of [initial.p, initial.vx, initial.vy]) {
    if (values.length !== width * height * lanes || values.some((value) => !Number.isFinite(value))) {
      throw new Error('WebGL FDTD initial state has the wrong length or a nonfinite value.');
    }
  }
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('webgl2', {
    antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false,
  });
  if (!context) throw new Error('WebGL2 is unavailable.');
  const gl = context;
  const textures: WebGLTexture[] = [];
  const shaders: WebGLShader[] = [];
  const programs: WebGLProgram[] = [];
  const framebuffers: WebGLFramebuffer[] = [];
  let vao: WebGLVertexArrayObject | null = null;
  let disposed = false;
  let lost = false;
  let busy = false;
  const onLost = (event: Event) => { event.preventDefault(); lost = true; };
  canvas.addEventListener('webglcontextlost', onLost);

  function check(operation: string) {
    if (disposed) throw new Error(`WebGL backend disposed during ${operation}.`);
    if (lost || gl.isContextLost()) throw new Error(`WebGL context lost during ${operation}.`);
    const error = gl.getError();
    if (error !== gl.NO_ERROR) throw new Error(`WebGL error 0x${error.toString(16)} during ${operation}.`);
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    canvas.removeEventListener('webglcontextlost', onLost);
    for (const item of framebuffers) gl.deleteFramebuffer(item);
    for (const item of textures) gl.deleteTexture(item);
    for (const item of programs) gl.deleteProgram(item);
    for (const item of shaders) gl.deleteShader(item);
    if (vao) gl.deleteVertexArray(vao);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
  async function waitFence(fence: WebGLSync) {
    const deadline = performance.now() + TIMEOUT_MS;
    while (true) {
      check('GPU completion');
      const result = gl.clientWaitSync(fence, 0, 0);
      if (result === gl.ALREADY_SIGNALED || result === gl.CONDITION_SATISFIED) return;
      if (result === gl.WAIT_FAILED) throw new Error('WebGL GPU completion fence failed.');
      if (performance.now() >= deadline) throw new Error(`WebGL GPU completion exceeded ${TIMEOUT_MS} ms.`);
      await new Promise<void>((resolve) => { setTimeout(resolve, 0); });
    }
  }
  async function finishSubmittedWork() {
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!fence) throw new Error('Could not allocate WebGL completion fence.');
    try {
      gl.flush();
      await waitFence(fence);
    } finally { gl.deleteSync(fence); }
  }

  try {
    if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('EXT_color_buffer_float is required.');
    if (Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) < Math.max(width, height)
      || Number(gl.getParameter(gl.MAX_DRAW_BUFFERS)) < 2
      || Number(gl.getParameter(gl.MAX_COLOR_ATTACHMENTS)) < 2) {
      throw new Error('WebGL2 limits cannot fit the full FDTD grid and velocity MRT.');
    }
    const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2') as TimerExtension | null;
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    const vendor = String(gl.getParameter(debug?.UNMASKED_VENDOR_WEBGL ?? gl.VENDOR));
    const renderer = String(gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER));
    const softwarePattern = /swiftshader|software|llvmpipe|softpipe|basic render|\bwarp\b/i;
    const hardwarePattern = /nvidia|geforce|radeon|\bamd\b|\bintel\b|\bapple\b|adreno|\bmali\b|powervr/i;
    const description = `${vendor} ${renderer}`;
    const metadata: Record<string, unknown> = {
      vendor, renderer, software: softwarePattern.test(description) ? true : hardwarePattern.test(description) ? false : null,
      api: String(gl.getParameter(gl.VERSION)), shadingLanguage: String(gl.getParameter(gl.SHADING_LANGUAGE_VERSION)),
      textureFormat: components === 1 ? 'R32F' : 'RGBA32F', activeComponents: components, storageLanes: lanes,
      timerQueryAvailable: timer !== null, completionMethod: 'fenceSync/clientWaitSync with asynchronous polling',
      substepsPerFrame: SUBSTEPS, drawsPerFrame: SUBSTEPS * 2, renderTargetsInVelocityPass: 2,
      maxTextureSize: Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)),
      maxDrawBuffers: Number(gl.getParameter(gl.MAX_DRAW_BUFFERS)),
      logicalTrafficNote: 'Nominal interior: 10 texture fetches and 3 texture writes per cell-step; excludes caches, attachment traffic, and all game features.',
    };
    function makeTexture(data: Float32Array | null) {
      const texture = gl.createTexture();
      if (!texture) throw new Error('Could not allocate WebGL FDTD texture.');
      textures.push(texture);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, lanes === 1 ? gl.R32F : gl.RGBA32F, width, height, 0,
        lanes === 1 ? gl.RED : gl.RGBA, gl.FLOAT, data);
      return texture;
    }
    function makeState(data: State | null): TextureState {
      return { p: makeTexture(data?.p ?? null), vx: makeTexture(data?.vx ?? null), vy: makeTexture(data?.vy ?? null) };
    }
    const states: [TextureState, TextureState] = [makeState(initial), makeState(null)];
    function framebuffer(attachments: WebGLTexture[]) {
      const result = gl.createFramebuffer();
      if (!result) throw new Error('Could not allocate WebGL FDTD framebuffer.');
      framebuffers.push(result);
      gl.bindFramebuffer(gl.FRAMEBUFFER, result);
      attachments.forEach((texture, index) => {
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + index, gl.TEXTURE_2D, texture, 0);
      });
      gl.drawBuffers(attachments.map((_, index) => gl.COLOR_ATTACHMENT0 + index));
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        throw new Error('WebGL float FDTD framebuffer is incomplete.');
      }
      return result;
    }
    const outputs = states.map((state) => ({ velocity: framebuffer([state.vx, state.vy]), pressure: framebuffer([state.p]) }));
    const readFramebuffer = framebuffer([states[0].p]);
    function shader(type: number, source: string) {
      const result = gl.createShader(type);
      if (!result) throw new Error('Could not allocate WebGL FDTD shader.');
      shaders.push(result);
      gl.shaderSource(result, source);
      gl.compileShader(result);
      if (!gl.getShaderParameter(result, gl.COMPILE_STATUS)) {
        throw new Error(`WebGL FDTD shader compilation failed: ${gl.getShaderInfoLog(result) ?? 'unknown error'}`);
      }
      return result;
    }
    const vertex = shader(gl.VERTEX_SHADER, `#version 300 es
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`);
    const valueType = lanes === 1 ? 'float' : 'vec4';
    const component = lanes === 1 ? '.r' : '';
    const zero = `${valueType}(0.0)`;
    const header = `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D pressure;
uniform highp sampler2D velocityX;
uniform highp sampler2D velocityY;
uniform float lambda;
uniform ivec2 gridSize;
`;
    function program(fragmentSource: string) {
      const result = gl.createProgram();
      if (!result) throw new Error('Could not allocate WebGL FDTD program.');
      programs.push(result);
      gl.attachShader(result, vertex);
      gl.attachShader(result, shader(gl.FRAGMENT_SHADER, fragmentSource));
      gl.linkProgram(result);
      if (!gl.getProgramParameter(result, gl.LINK_STATUS)) {
        throw new Error(`WebGL FDTD program linking failed: ${gl.getProgramInfoLog(result) ?? 'unknown error'}`);
      }
      gl.useProgram(result);
      gl.uniform1i(gl.getUniformLocation(result, 'pressure'), 0);
      gl.uniform1i(gl.getUniformLocation(result, 'velocityX'), 1);
      gl.uniform1i(gl.getUniformLocation(result, 'velocityY'), 2);
      gl.uniform1f(gl.getUniformLocation(result, 'lambda'), lambda);
      gl.uniform2i(gl.getUniformLocation(result, 'gridSize'), width, height);
      return result;
    }
    const velocityProgram = program(`${header}
layout(location=0) out ${valueType} nextX;
layout(location=1) out ${valueType} nextY;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  ${valueType} p = texelFetch(pressure, at, 0)${component};
  nextX = at.x + 1 < gridSize.x
    ? texelFetch(velocityX, at, 0)${component} - lambda * (texelFetch(pressure, at + ivec2(1, 0), 0)${component} - p)
    : ${zero};
  nextY = at.y + 1 < gridSize.y
    ? texelFetch(velocityY, at, 0)${component} - lambda * (texelFetch(pressure, at + ivec2(0, 1), 0)${component} - p)
    : ${zero};
}`);
    const pressureProgram = program(`${header}
layout(location=0) out ${valueType} nextPressure;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  ${valueType} left = at.x > 0 ? texelFetch(velocityX, at - ivec2(1, 0), 0)${component} : ${zero};
  ${valueType} up = at.y > 0 ? texelFetch(velocityY, at - ivec2(0, 1), 0)${component} : ${zero};
  nextPressure = texelFetch(pressure, at, 0)${component} - lambda * (
    texelFetch(velocityX, at, 0)${component} - left + texelFetch(velocityY, at, 0)${component} - up);
}`);
    vao = gl.createVertexArray();
    if (!vao) throw new Error('Could not allocate WebGL FDTD vertex array.');
    gl.bindVertexArray(vao);
    gl.viewport(0, 0, width, height);
    gl.disable(gl.DITHER);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.SCISSOR_TEST);
    check('initialization');
    await finishSubmittedWork();
    let current: 0 | 1 = 0;
    function bindInputs(p: WebGLTexture, vx: WebGLTexture, vy: WebGLTexture) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, p);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, vx);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, vy);
    }
    async function stepFrame(): Promise<Timing> {
      if (busy) throw new Error('WebGL FDTD operations must be awaited sequentially.');
      check('frame start');
      busy = true;
      let query: WebGLQuery | null = null;
      let queryActive = false;
      try {
        const disjointBefore = timer ? Boolean(gl.getParameter(timer.GPU_DISJOINT_EXT)) : false;
        if (timer) {
          query = gl.createQuery();
          if (!query) throw new Error('Could not allocate WebGL GPU timing query.');
        }
        const started = performance.now();
        if (timer && query) { gl.beginQuery(timer.TIME_ELAPSED_EXT, query); queryActive = true; }
        for (let substep = 0; substep < SUBSTEPS; substep += 1) {
          const next: 0 | 1 = current === 0 ? 1 : 0;
          const source = states[current];
          const target = states[next];
          const output = outputs[next];
          if (!output) throw new Error('WebGL FDTD output framebuffer is missing.');
          gl.useProgram(velocityProgram);
          gl.bindFramebuffer(gl.FRAMEBUFFER, output.velocity);
          bindInputs(source.p, source.vx, source.vy);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
          gl.useProgram(pressureProgram);
          gl.bindFramebuffer(gl.FRAMEBUFFER, output.pressure);
          bindInputs(source.p, target.vx, target.vy);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
          current = next;
        }
        if (timer && query) { gl.endQuery(timer.TIME_ELAPSED_EXT); queryActive = false; }
        const submitted = performance.now();
        await finishSubmittedWork();
        const completed = performance.now();
        check('frame completion');
        let gpuMs: number | null = null;
        if (timer && query) {
          const deadline = performance.now() + TIMEOUT_MS;
          while (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
            check('GPU timing');
            if (performance.now() >= deadline) throw new Error(`WebGL GPU timing exceeded ${TIMEOUT_MS} ms.`);
            await new Promise<void>((resolve) => { setTimeout(resolve, 0); });
          }
          const elapsed = Number(gl.getQueryParameter(query, gl.QUERY_RESULT)) / 1_000_000;
          const disjointAfter = Boolean(gl.getParameter(timer.GPU_DISJOINT_EXT));
          if (!disjointBefore && !disjointAfter && Number.isFinite(elapsed) && elapsed >= 0) gpuMs = elapsed;
        }
        return { submitMs: submitted - started, completionMs: completed - started, gpuMs };
      } finally {
        if (timer && queryActive) gl.endQuery(timer.TIME_ELAPSED_EXT);
        if (query) gl.deleteQuery(query);
        busy = false;
      }
    }
    async function readState(): Promise<State> {
      if (busy) throw new Error('WebGL FDTD operations must be awaited sequentially.');
      check('state readback');
      busy = true;
      try {
        await finishSubmittedWork();
        const read = (texture: WebGLTexture) => {
          gl.bindFramebuffer(gl.FRAMEBUFFER, readFramebuffer);
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
          gl.readBuffer(gl.COLOR_ATTACHMENT0);
          // RGBA/FLOAT is the portable float attachment read pair; compact scalar R32F on the CPU.
          const rgba = new Float32Array(width * height * 4);
          gl.readPixels(0, 0, width, height, gl.RGBA, gl.FLOAT, rgba);
          check('float state readback');
          if (lanes === 4) return rgba;
          const scalar = new Float32Array(width * height);
          for (let index = 0; index < scalar.length; index += 1) scalar[index] = rgba[index * 4] ?? Number.NaN;
          return scalar;
        };
        const state = states[current];
        return { p: read(state.p), vx: read(state.vx), vy: read(state.vy) };
      } finally { busy = false; }
    }
    return {
      name: 'webgl2' as const, metadata,
      stateBytes: 6 * width * height * lanes * Float32Array.BYTES_PER_ELEMENT,
      logicalBytesPerCellStep: 52 * lanes,
      stepFrame, readState, dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
