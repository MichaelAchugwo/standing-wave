import { createGpuReveal, revealDecay, revealGl, revealPresentGl } from '../../src/acoustics/gpu/reveal';
import { acousticVertex } from '../../src/acoustics/gpu/gl-shader';

/** Read actual render targets, including positive controls: a blank canvas can
 * never pass this check. This does not alter or stand in for solver parity. */
export async function checkReveal(backend: 'webgpu' | 'webgl2') {
  const cases = [
    { name: 'cancellation', values: [0.01, -0.01, 0], expected: [0, 0, 0], display: [0, 0, 0], decay: 0 },
    { name: 'player', values: [0.01, 0, 0], expected: [0.45, 0, 0], display: [98, 221, 246], decay: 0 },
    { name: 'addition', values: [0.01, 0.01, 0], expected: [0.45, 0.45, 0], display: [178, 152, 152], decay: 0 },
    { name: 'partial-cancellation', values: [0.02, -0.01, 0], expected: [0.3, 0.15, 0], display: [147, 172, 180], decay: 0 },
    { name: 'world', values: [0, 0, 0.01], expected: [0, 0, 0.45], display: [246, 172, 74], decay: 0 },
    { name: 'persistence', values: [0.01, 0, 0], expected: [0.45 * revealDecay ** 24, 0, 0], display: [89, 200, 222], decay: 24 },
    { name: 'weak-player', values: [0.00008, 0, 0], expected: [0.0036, 0, 0], display: [24, 54, 60], decay: 0 },
    { name: 'weak-world', values: [0, 0, 0.00008], expected: [0, 0, 0.0036], display: [60, 42, 18], decay: 0 },
  ];
  const results = [];
  const device = backend === 'webgpu' ? await (await navigator.gpu.requestAdapter())?.requestDevice() : undefined;
  if (backend === 'webgpu' && !device) throw new Error('Reveal check needs WebGPU.');
  const canvas = document.createElement('canvas');
  const gl = backend === 'webgl2' ? canvas.getContext('webgl2') : null;
  if (backend === 'webgl2' && (!gl || !gl.getExtension('EXT_color_buffer_float'))) throw new Error('Reveal check needs float WebGL2.');
  try {
    for (const fixture of cases) {
      let actual: number[], display: number[];
      if (device) {
        const data = Float32Array.from({ length: 48 }, (_, i) => fixture.values[Math.floor(i / 16)]!);
        const buffer = device.createBuffer({ size: data.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
        const output = device.createBuffer({ size: 512, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
        const target = device.createTexture({ size: [4, 4], format: 'rgba8unorm', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
        const reveal = createGpuReveal(device, [buffer], 4, 4, 3, false, 'rgba8unorm');
        try {
          for (let tick = 0; tick <= fixture.decay; tick++) {
            device.queue.writeBuffer(buffer, 0, tick === 0 ? data : new Float32Array(48));
            const encoder = device.createCommandEncoder();
            const pass = encoder.beginRenderPass({ colorAttachments: [{ view: reveal.textures[1 - reveal.side]!.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }] });
            pass.setPipeline(reveal.pipeline); pass.setBindGroup(0, reveal.groups[reveal.side]!); pass.draw(3); pass.end();
            reveal.side = 1 - reveal.side;
            if (tick === fixture.decay) {
              encoder.copyTextureToBuffer({ texture: reveal.textures[reveal.side]! }, { buffer: output, bytesPerRow: 256 }, [1, 1]);
              const present = encoder.beginRenderPass({ colorAttachments: [{ view: target.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }] });
              present.setPipeline(reveal.displayPipeline); present.setBindGroup(0, reveal.displayGroups[reveal.side]!); present.draw(3); present.end();
              encoder.copyTextureToBuffer({ texture: target }, { buffer: output, offset: 256, bytesPerRow: 256 }, [1, 1]);
            }
            device.queue.submit([encoder.finish()]);
          }
          await output.mapAsync(GPUMapMode.READ);
          const mapped = output.getMappedRange();
          actual = [...new Uint16Array(mapped).slice(0, 3)].map((bits) => {
            const exponent = (bits >> 10) & 31, fraction = bits & 1023;
            return (bits & 32768 ? -1 : 1) * (exponent ? (1 + fraction / 1024) * 2 ** (exponent - 15) : fraction * 2 ** -24);
          });
          display = [...new Uint8Array(mapped).slice(256, 259)]; output.unmap();
        } finally { buffer.destroy(); output.destroy(); target.destroy(); reveal.textures.forEach((texture) => texture.destroy()); }
      } else {
        const g = gl!, shaders: WebGLShader[] = [], textures: WebGLTexture[] = [];
        const program = g.createProgram()!, presentation = g.createProgram()!, framebuffer = g.createFramebuffer()!;
        try {
          for (const [type, code] of [[g.VERTEX_SHADER, acousticVertex], [g.FRAGMENT_SHADER, revealGl(4, 4, 3, false)]] as const) {
            const shader = g.createShader(type)!; shaders.push(shader); g.shaderSource(shader, code); g.compileShader(shader);
            if (!g.getShaderParameter(shader, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(shader)!);
            g.attachShader(program, shader);
          }
          g.linkProgram(program); if (!g.getProgramParameter(program, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(program)!);
          g.useProgram(program); g.uniform1i(g.getUniformLocation(program, 'field'), 0); g.uniform1i(g.getUniformLocation(program, 'previous'), 1);
          for (let i = 0; i < 3; i++) {
            const texture = g.createTexture()!; textures.push(texture); g.bindTexture(g.TEXTURE_2D, texture);
            g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.NEAREST);
            g.texImage2D(g.TEXTURE_2D, 0, g.RGBA32F, i === 0 ? 12 : 4, 4, 0, g.RGBA, g.FLOAT, null);
          }
          let side = 0;
          const data = new Float32Array(12 * 4 * 4);
          for (let y = 0; y < 4; y++) for (let x = 0; x < 12; x++) data[(y * 12 + x) * 4] = fixture.values[Math.floor(x / 4)]!;
          for (let tick = 0; tick <= fixture.decay; tick++) {
            g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, textures[0]!);
            g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, 12, 4, g.RGBA, g.FLOAT, tick === 0 ? data : new Float32Array(data.length));
            g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, textures[1 + side]!);
            g.bindFramebuffer(g.FRAMEBUFFER, framebuffer); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, textures[2 - side]!, 0);
            if (g.checkFramebufferStatus(g.FRAMEBUFFER) !== g.FRAMEBUFFER_COMPLETE) throw new Error('Incomplete reveal target.');
            g.viewport(0, 0, 4, 4); g.drawArrays(g.TRIANGLES, 0, 3); side = 1 - side;
          }
          const pixel = new Float32Array(4); g.readPixels(0, 0, 1, 1, g.RGBA, g.FLOAT, pixel);
          if (g.getError() !== g.NO_ERROR) throw new Error('Reveal render/readback failed.');
          actual = [...pixel.slice(0, 3)];
          for (const [type, code] of [[g.VERTEX_SHADER, acousticVertex], [g.FRAGMENT_SHADER, revealPresentGl(4, 4)]] as const) {
            const shader = g.createShader(type)!; shaders.push(shader); g.shaderSource(shader, code); g.compileShader(shader);
            if (!g.getShaderParameter(shader, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(shader)!);
            g.attachShader(presentation, shader);
          }
          g.linkProgram(presentation); if (!g.getProgramParameter(presentation, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(presentation)!);
          const target = g.createTexture()!; textures.push(target); g.bindTexture(g.TEXTURE_2D, target);
          g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA8, 4, 4);
          g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, target, 0);
          if (g.checkFramebufferStatus(g.FRAMEBUFFER) !== g.FRAMEBUFFER_COMPLETE) throw new Error('Incomplete display target.');
          g.useProgram(presentation); g.uniform1i(g.getUniformLocation(presentation, 'field'), 0); g.uniform2f(g.getUniformLocation(presentation, 'size'), 4, 4);
          g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, textures[1 + side]!); g.drawArrays(g.TRIANGLES, 0, 3);
          const bytes = new Uint8Array(4); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, bytes);
          if (g.getError() !== g.NO_ERROR) throw Error('Display render/readback failed.'); display = [...bytes.slice(0, 3)];
        } finally { g.deleteProgram(program); g.deleteProgram(presentation); g.deleteFramebuffer(framebuffer); shaders.forEach((s) => g.deleteShader(s)); textures.forEach((t) => g.deleteTexture(t)); }
      }
      const error = Math.max(...actual.map((v, i) => Math.abs(v - fixture.expected[i]!)));
      const displayError = Math.max(...display.map((v, i) => Math.abs(v - fixture.display[i]!)));
      results.push({ name: fixture.name, actual, expected: fixture.expected, error, display, expectedDisplay: fixture.display, displayError,
        passed: Number.isFinite(error) && error < 0.003 && displayError <= 1 });
    }
    return { backend, cases: results, passed: results.every((result) => result.passed) };
  } finally { device?.destroy(); gl?.getExtension('WEBGL_lose_context')?.loseContext(); }
}
