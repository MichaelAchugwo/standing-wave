/** Baseline bookends expose drift during one physical-device allocation.
 * Sweeps diagnose candidates; they never replace sustained qualification. */
export function fullKernelSequence(backend: string, kernel: string): string[] {
  if (kernel !== 'sweep') return [kernel];
  if (backend === 'webgpu') return ['fused', 'narrow', 'packed', 'fused'];
  if (backend === 'webgl2') return ['fused', 'regions', 'scalar', 'compact-regions', 'sparse-regions', 'fused'];
  throw new Error('Unknown full solver backend.');
}
