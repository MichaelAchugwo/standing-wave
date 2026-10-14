import { WebGpuAcoustics } from '../../src/acoustics/gpu/webgpu';
import { WebGlAcoustics } from '../../src/acoustics/gpu/webgl';
import { barrierComparison } from './barriers';

/** Exercise every current representation after live coefficient edits. These
 * small numerical comparisons do not measure target-device performance. */
export async function checkBarrierVariants(backend: 'webgpu' | 'webgl2') {
  if (backend !== 'webgpu' && backend !== 'webgl2') throw new Error('Unknown barrier backend.');
  const adapter = backend === 'webgpu' ? await navigator.gpu?.requestAdapter() : undefined;
  if (backend === 'webgpu' && !adapter) throw new Error('WebGPU unavailable for barrier checks.');
  const device = await adapter?.requestDevice(), errors: string[] = [];
  device?.addEventListener('uncapturederror', (event) => errors.push(event.error.message));
  const canvas = document.createElement('canvas'); document.body.append(canvas);
  const kernels = backend === 'webgpu' ? ['fused', 'rows2', 'narrow', 'packed']
    : ['fused', 'temporal', 'partitioned', 'regions', 'regions-single', 'scalar', 'scalar-single', 'compact-regions', 'sparse-regions', 'vector', 'vector-temporal', 'lean'];
  const results = [];
  try {
    for (const kernel of kernels) {
      const temporal = ['temporal', 'partitioned', 'regions', 'scalar', 'compact-regions', 'sparse-regions', 'vector-temporal'].includes(kernel);
      const scalar = kernel.startsWith('scalar'), compact = kernel === 'compact-regions', sparse = kernel === 'sparse-regions';
      const regions = kernel.startsWith('regions') || scalar || compact || sparse;
      const result = await barrierComparison(async (snapshot, sensors) => {
        const solver = device ? await WebGpuAcoustics.create(device, snapshot, sensors, kernel === 'rows2' ? 2 : kernel === 'narrow' ? 1 : 4, kernel === 'packed')
          : new WebGlAcoustics(canvas, snapshot, sensors, temporal, kernel === 'partitioned' || regions, compact, regions, scalar, sparse, kernel.startsWith('vector'), kernel === 'lean');
        try { await solver.presentOn(canvas, 160, 128, !!device, true); return solver; } catch (error) { solver.destroy(); throw error; }
      });
      results.push({ kernel, ...result });
    }
    return { backend, results, errors, passed: results.length === kernels.length && results.every((r) => r.passed) && !errors.length,
      adapter: adapter ? { vendor: adapter.info.vendor, architecture: adapter.info.architecture, device: adapter.info.device, description: adapter.info.description } : undefined,
      scope: 'Small-field numerical representation coverage, offscreen WebGPU presentation. No real-phone or timing qualification.' };
  } finally { device?.destroy(); if (!device) canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext(); canvas.remove(); }
}
