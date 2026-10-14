import { ACOUSTICS } from './config';
import type { CpuAcoustics } from './cpu/solver';
import type { SourceTimeline } from './sources';
export interface SensorPoint { readonly x: number; readonly y: number }
export type SensorTimeline = readonly (readonly SensorPoint[])[];
/** Quantize once to the same coordinates consumed by GPU float buffers. */
export function sensorTimeline(points: SensorTimeline | undefined, fixed: readonly SensorPoint[], steps: number, width: number, height: number): SensorTimeline {
  const rows = points ?? Array.from({ length: steps }, () => fixed);
  if (rows.length !== steps) throw new Error('Invalid sensor timeline length.');
  return rows.map((row) => {
    if (row.length !== fixed.length) throw new Error('Sensor count changed within a batch.');
    return row.map(({ x, y }) => {
      if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x > width - 1 || y > height - 1) throw new Error('Sensor outside the acoustic grid.');
      return { x: Math.fround(x), y: Math.fround(y) };
    });
  });
}
/** Attribution is world-side evidence, never an input to the blind listener.
 * Layout: (substep * sensorCount + sensor) * components + component. Total
 * pressure retains its original sum-corners-then-interpolate rounding order. */
export interface SensorAttribution { readonly components: 1 | 3; readonly pressure: Float32Array }
export interface SensorBlock { readonly firstStep: number; readonly count: number; readonly sensorCount: number; readonly pressure: Float32Array; readonly attribution?: SensorAttribution }

/** Sample AFTER every acoustic update. Step 1 is the state after advancing initial step 0. */
export function advanceCpuTick(solver: CpuAcoustics, sources: SourceTimeline, sensors: readonly SensorPoint[]): SensorBlock {
  if (sensors.length === 0) throw new Error('At least one sensor is required.');
  // Validate every position before mutating the field.
  for (const sensor of sensors) solver.sample(sensor.x, sensor.y);
  const firstStep = solver.stepIndex + 1;
  const pressure = new Float32Array(ACOUSTICS.substeps * sensors.length);
  for (let k = 0; k < ACOUSTICS.substeps; k++) {
    solver.advance(sources.at(solver.stepIndex));
    sensors.forEach((sensor, i) => { pressure[k * sensors.length + i] = solver.sample(sensor.x, sensor.y); });
  }
  return { firstStep, count: ACOUSTICS.substeps, sensorCount: sensors.length, pressure };
}

/** Bounded staging for delayed GPU readback. A gap stalls consumption; it never drops or reorders samples. */
export class SensorInbox {
  private next: number;
  private readonly blocks = new Map<number, SensorBlock>();
  constructor(readonly sensorCount: number, firstStep = 1, readonly capacity = 4) {
    if (!Number.isSafeInteger(sensorCount) || sensorCount < 1 || !Number.isSafeInteger(firstStep) || firstStep < 1
      || !Number.isSafeInteger(capacity) || capacity < 1) throw new Error('Invalid sensor inbox.');
    this.next = firstStep;
  }
  get expectedStep() { return this.next; }
  push(block: SensorBlock): void {
    if (!Number.isSafeInteger(block.firstStep) || block.firstStep < this.next || block.count !== ACOUSTICS.substeps
      || block.sensorCount !== this.sensorCount || (block.firstStep - this.next) % ACOUSTICS.substeps !== 0
      || !Number.isSafeInteger(block.firstStep + block.count) || block.firstStep >= this.next + this.capacity * ACOUSTICS.substeps
      || !(block.pressure instanceof Float32Array) || block.pressure.length !== block.count * block.sensorCount
      || block.pressure.some((v) => !Number.isFinite(v)) || this.blocks.has(block.firstStep) || this.blocks.size >= this.capacity) throw new Error('Invalid, duplicate, stale or overflowing sensor block.');
    const attribution = block.attribution;
    if (attribution !== undefined && (!attribution || ![1, 3].includes(attribution.components) || !(attribution.pressure instanceof Float32Array)
      || attribution.pressure.length !== block.count * block.sensorCount * attribution.components || attribution.pressure.some((v) => !Number.isFinite(v)))) throw new Error('Invalid sensor attribution.');
    this.blocks.set(block.firstStep, { ...block, pressure: block.pressure.slice(), ...(attribution ? { attribution: { components: attribution.components, pressure: attribution.pressure.slice() } } : {}) });
  }
  take(): SensorBlock | undefined {
    const block = this.blocks.get(this.next);
    if (!block) return undefined;
    this.blocks.delete(this.next); this.next += block.count; return block;
  }
}
