import { ACOUSTICS } from '../acoustics/config';
import { toneBurst } from '../acoustics/sources';
import type { SourceIncrement } from '../acoustics/cpu/solver';
import type { TickBackend } from '../acoustics/tick';
import type { SensorTimeline } from '../acoustics/sensors';
import { arrayAt, CONTENT_ID, integerAt, numberAt, objectAt, stringAt, UINT32_MAX } from '../core/validation';

interface SourceMap { width: number; height: number; halo: number; materials: ArrayLike<number> }
interface Loop { cell: number; firstStep: number; period: number; fade: number; samples: Float32Array }

/** Fixed oscillator bank, all below the existing source frequency ceiling.
 * A one-second table loops continuously; startup uses a one-second raised cosine.
 * Windowing/Float32 rounding can add spectral tails, as for player bursts. */
export const MACHINE_FREQUENCIES = Object.freeze([7, 11, 17, 23, 31, 37]);

/** Immutable authored sources. Phase depends only on the completed acoustic step,
 * so the existing content hash + field checkpoint also restore the source phase. */
export class AmbientSources {
  private readonly loops: readonly Loop[];
  get cells() { return [...new Set(this.loops.map((loop) => loop.cell))]; }
  constructor(value: unknown, map: SourceMap) {
    const sources = arrayAt(value, 'worldSources'), ids = new Set<string>();
    if (sources.length > 64) throw new Error('Too many world sources.');
    this.loops = sources.map((value, index) => {
      const path = `worldSources[${index}]`;
      if (value === null || typeof value !== 'object') throw new Error('Invalid world source.');
      const kind = (value as { kind?: unknown }).kind;
      if (kind !== 'drip' && kind !== 'machine') throw new Error('Invalid world source kind.');
      const source = objectAt(value, path, ['id', 'kind', 'cell', 'firstStep', 'amplitude',
        ...(kind === 'drip' ? ['periodSteps', 'durationSteps', 'frequency'] : ['seed'])]);
      const id = stringAt(source.id, `${path}.id`, CONTENT_ID);
      if (ids.has(id)) throw new Error('Duplicate world source id.');
      ids.add(id);
      const cell = integerAt(source.cell, `${path}.cell`, 0, map.width * map.height - 1);
      const x = cell % map.width, y = Math.floor(cell / map.width);
      if (x < map.halo || x >= map.width - map.halo || y < map.halo || y >= map.height - map.halo
        || map.materials[cell] === undefined || map.materials[cell] === 1) throw new Error('World source must be outside stone and the absorbing halo.');
      const firstStep = integerAt(source.firstStep, `${path}.firstStep`);
      const amplitude = numberAt(source.amplitude, `${path}.amplitude`, 0, 1);
      if (kind === 'drip') {
        const period = integerAt(source.periodSteps, `${path}.periodSteps`, 3, 840 * 3600);
        const duration = integerAt(source.durationSteps, `${path}.durationSteps`, 3, Math.min(period, 8400));
        const frequency = numberAt(source.frequency, `${path}.frequency`, Number.MIN_VALUE, 38.4);
        return { cell, firstStep, period, fade: 0, samples: toneBurst(frequency, duration / ACOUSTICS.sampleRate, amplitude) };
      }
      let seed = integerAt(source.seed, `${path}.seed`, 0, UINT32_MAX);
      const phases = MACHINE_FREQUENCIES.map(() => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 0x100000000 * 2 * Math.PI;
      });
      const samples = Float32Array.from({ length: ACOUSTICS.sampleRate }, (_, i) => amplitude / phases.length
        * MACHINE_FREQUENCIES.reduce((sum, frequency, k) => sum + Math.sin(2 * Math.PI * frequency * i / ACOUSTICS.sampleRate + phases[k]!), 0));
      return { cell, firstStep, period: samples.length, fade: samples.length, samples };
    });
  }
  at(step: number): SourceIncrement[] {
    integerAt(step, 'world source step');
    const result: SourceIncrement[] = [];
    for (const loop of this.loops) {
      const elapsed = step - loop.firstStep;
      if (elapsed < 0) continue;
      const index = elapsed % loop.period;
      if (index >= loop.samples.length) continue;
      const gain = loop.fade && elapsed < loop.fade ? 0.5 - 0.5 * Math.cos(Math.PI * elapsed / loop.fade) : 1;
      const value = Math.fround(loop.samples[index]! * gain);
      if (value !== 0) result.push({ cell: loop.cell, component: 2, value });
    }
    return result;
  }
}

/** Injects into every original physical update on CPU and both GPU APIs.
 * No side audio, detector hint, separate clock or source state to commit. */
export class AmbientBackend implements TickBackend {
  constructor(private readonly backend: TickBackend, private readonly sources: AmbientSources) {}
  get stepIndex() { return this.backend.stepIndex; }
  advance(steps: readonly (readonly SourceIncrement[])[], sensors?: SensorTimeline) {
    const firstStep = this.stepIndex;
    integerAt(firstStep + steps.length, 'ambient interval end');
    return this.backend.advance(steps.map((sources, k) => [...sources.map((source) => ({ ...source })), ...this.sources.at(firstStep + k)]), sensors);
  }
}
