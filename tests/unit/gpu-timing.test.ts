import { expect, it } from 'vitest';
import { gpuPassTiming } from '../../src/acoustics/gpu/timing';

it('reports overlapping GPU intervals without summing them into an inflated total', () => {
  const timing = gpuPassTiming(BigUint64Array.from([10, 24, 10, 24.5], (value) => BigInt(value * 1e6)));
  expect(timing).toEqual({ gpuComputeMs: 14, gpuRenderMs: 14.5, gpuSpanMs: 14.5, gpuPassOverlapMs: 14, gpuRenderTailMs: 0.5, gpuComputeStartMs: 0, gpuRenderStartMs: 0 });
  const sequential = gpuPassTiming(BigUint64Array.from([10, 24, 25, 26], (value) => BigInt(value * 1e6)));
  expect(sequential.gpuSpanMs).toBe(16); expect(sequential.gpuPassOverlapMs).toBe(0); expect(sequential.gpuRenderTailMs).toBe(1);
  expect(sequential.gpuRenderStartMs).toBe(15);
  expect(gpuPassTiming(new BigUint64Array([10n, 9n])).gpuSpanMs).toBeNull();
  expect(gpuPassTiming(new BigUint64Array([10n, 20n])).gpuRenderMs).toBeNull();
});
