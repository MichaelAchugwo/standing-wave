import type { SourceIncrement } from './solver';
import type { CpuAcoustics } from './solver';
import { sensorTimeline, type SensorPoint, type SensorTimeline } from '../sensors';

/** Ordinary tick backend for CPU replay and headless gameplay verification. */
export class CpuAcousticBackend {
  constructor(readonly solver: CpuAcoustics, readonly sensors: readonly SensorPoint[]) {}
  get stepIndex() { return this.solver.stepIndex; }
  async advance(steps: readonly (readonly SourceIncrement[])[], timeline?: SensorTimeline) {
    const positions = sensorTimeline(timeline, this.sensors, steps.length, this.solver.config.width, this.solver.config.height);
    const firstStep = this.stepIndex + 1, pressure = new Float32Array(steps.length * this.sensors.length);
    steps.forEach((sources, step) => {
      this.solver.advance(sources);
      positions[step]!.forEach((point, sensor) => { pressure[step * this.sensors.length + sensor] = this.solver.sample(point.x, point.y); });
    });
    return { firstStep, count: steps.length, sensorCount: this.sensors.length, pressure };
  }
}
