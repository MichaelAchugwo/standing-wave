import type { SourceIncrement } from './solver';
import type { CpuAcoustics } from './solver';
import { sensorTimeline, type SensorPoint, type SensorTimeline } from '../sensors';
import { insertAcousticMaterials } from '../insertion';

/** Ordinary tick backend for CPU replay and headless gameplay verification. */
export class CpuAcousticBackend {
  constructor(readonly solver: CpuAcoustics, readonly sensors: readonly SensorPoint[]) {}
  get stepIndex() { return this.solver.stepIndex; }
  async openCells(cells: readonly number[]) { this.solver.openCells(cells); }
  async insertMaterials(materials: Uint8Array) {
    const next = insertAcousticMaterials(this.solver.snapshot(), materials);
    this.solver.setMaterials(next.materials);
    for (const key of ['p', 'vx', 'vy', 'px', 'py'] as const) this.solver.state[key].set(next.state[key]);
  }
  async advance(steps: readonly (readonly SourceIncrement[])[], timeline?: SensorTimeline) {
    const positions = sensorTimeline(timeline, this.sensors, steps.length, this.solver.config.width, this.solver.config.height);
    const firstStep = this.stepIndex + 1, pressure = new Float32Array(steps.length * this.sensors.length);
    const components = this.solver.config.components, attributed = new Float32Array(pressure.length * components);
    steps.forEach((sources, step) => {
      this.solver.advance(sources);
      positions[step]!.forEach((point, sensor) => {
        const index = step * this.sensors.length + sensor;
        pressure[index] = this.solver.sample(point.x, point.y);
        for (let c = 0; c < components; c++) attributed[index * components + c] = this.solver.sample(point.x, point.y, c);
      });
    });
    return { firstStep, count: steps.length, sensorCount: this.sensors.length, pressure, attribution: { components, pressure: attributed } };
  }
}
