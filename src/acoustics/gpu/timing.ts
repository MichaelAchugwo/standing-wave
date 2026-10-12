/** Host phases include driver/scheduling overhead. Optional GPU intervals may
 * overlap; they are not additive exclusive costs. Null means unavailable. */
export interface AcousticBatchTiming {
  submissionMs: number;
  completionWaitMs: number;
  sensorDecodeMs: number;
  gpuComputeMs?: number | null;
  gpuRenderMs?: number | null;
  gpuSpanMs?: number | null;
  gpuPassOverlapMs?: number | null;
  gpuRenderTailMs?: number | null;
  gpuComputeStartMs?: number | null;
  gpuRenderStartMs?: number | null;
}

/** All offsets use the earliest pass start, never a host-clock timestamp. */
export function gpuPassTiming(times: BigUint64Array) {
  const empty = { gpuComputeMs: null, gpuRenderMs: null, gpuSpanMs: null, gpuPassOverlapMs: null, gpuRenderTailMs: null, gpuComputeStartMs: null, gpuRenderStartMs: null };
  if ((times.length !== 2 && times.length !== 4) || times[1]! < times[0]! || (times.length === 4 && times[3]! < times[2]!)) return empty;
  const ms = (value: bigint) => Number(value) / 1e6;
  const start = times[0]!, end = times[1]!;
  if (times.length === 2) return { ...empty, gpuComputeMs: ms(end - start), gpuSpanMs: ms(end - start), gpuComputeStartMs: 0 };
  const renderStart = times[2]!, renderEnd = times[3]!;
  const min = (a: bigint, b: bigint) => a < b ? a : b, max = (a: bigint, b: bigint) => a > b ? a : b;
  const origin = min(start, renderStart);
  return { gpuComputeMs: ms(end - start), gpuRenderMs: ms(renderEnd - renderStart), gpuSpanMs: ms(max(end, renderEnd) - origin),
    gpuPassOverlapMs: ms(max(0n, min(end, renderEnd) - max(start, renderStart))),
    gpuRenderTailMs: ms(max(0n, renderEnd - max(end, renderStart))), gpuComputeStartMs: ms(start - origin), gpuRenderStartMs: ms(renderStart - origin) };
}
