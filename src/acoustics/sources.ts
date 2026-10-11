import { ACOUSTICS } from './config';
import type { SourceIncrement } from './cpu/solver';

export interface ScheduledSource { readonly firstStep: number; readonly cell: number; readonly component: number; readonly samples: Float32Array }
/** Shared CPU/GPU table. Finite Hann bursts have spectral tails; they are not strictly band-limited. */
export function toneBurst(frequency: number, seconds: number, amplitude = 1, phase = 0): Float32Array {
  if (!Number.isFinite(frequency) || frequency <= 0 || frequency > 38.4 || !Number.isFinite(seconds) || seconds <= 0
    || seconds > 3600 || !Number.isFinite(amplitude) || !Number.isFinite(Math.fround(amplitude)) || !Number.isFinite(phase)) throw new Error('Invalid acoustic waveform.');
  const count = Math.max(3, Math.round(seconds * ACOUSTICS.sampleRate));
  return Float32Array.from({ length: count }, (_, i) => Math.fround(amplitude * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (count - 1)))
    * Math.sin(2 * Math.PI * frequency * i / ACOUSTICS.sampleRate + phase)));
}
export class SourceTimeline {
  private readonly sources: readonly ScheduledSource[];
  constructor(sources: readonly ScheduledSource[]) {
    this.sources = sources.map((source) => {
      if (!Number.isSafeInteger(source.firstStep) || source.firstStep < 0 || !Number.isSafeInteger(source.firstStep + source.samples.length)
        || !Number.isInteger(source.cell) || source.cell < 0 || !Number.isInteger(source.component) || source.component < 0 || source.component > 2
        || !(source.samples instanceof Float32Array) || source.samples.length === 0 || source.samples.some((v) => !Number.isFinite(v))) throw new Error('Invalid scheduled source.');
      return { ...source, samples: source.samples.slice() };
    });
  }
  at(step: number): SourceIncrement[] {
    if (!Number.isSafeInteger(step) || step < 0) throw new Error('Invalid source step.');
    const result: SourceIncrement[] = [];
    for (const source of this.sources) {
      const index = step - source.firstStep;
      if (index >= 0 && index < source.samples.length) result.push({ cell: source.cell, component: source.component, value: source.samples[index]! });
    }
    return result;
  }
}
