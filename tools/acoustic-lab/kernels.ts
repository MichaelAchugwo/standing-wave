/** Baseline bookends expose drift during one physical-device allocation.
 * Sweeps diagnose candidates; they never replace sustained qualification. */
export function fullKernelSequence(backend: string, kernel: string): string[] {
  if (kernel === 'lean-sweep') { if (backend !== 'webgl2') throw new Error('Lean sweep requires WebGL2.'); return ['fused', 'lean', 'fused']; }
  if (kernel === 'rows2-sweep') { if (backend !== 'webgpu') throw new Error('Rows2 sweep requires WebGPU.'); return ['fused', 'rows2', 'fused']; }
  if (kernel === 'vector-sweep') {
    if (backend !== 'webgl2') throw new Error('Vector sweep requires WebGL2.');
    return ['fused', 'vector', 'vector-temporal', 'fused'];
  }
  if (kernel !== 'sweep') return [kernel];
  if (backend === 'webgpu') return ['fused', 'narrow', 'packed', 'fused'];
  if (backend === 'webgl2') return ['fused', 'regions', 'scalar', 'compact-regions', 'sparse-regions', 'fused'];
  throw new Error('Unknown full solver backend.');
}
