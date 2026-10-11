import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { ACOUSTICS, dispersion } from '../../src/acoustics/config';
import type { Measurement } from '../gates';

export interface PhysicsMeasurement { id: string; measured: Record<string, Measurement>; details: unknown }
export function stabilityFixture(progress: (message: string) => void = () => {}): PhysicsMeasurement {
  const config = { width: 32, height: 24, components: 1 as const, debug: true };
  const solver = new CpuAcoustics(config);
  let seed = 0x723a519d;
  const random = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 0x1_0000_0000 - 0.5; };
  for (let i = 0; i < solver.cellCount; i++) {
    solver.state.p[i] = random() * 0.1;
    solver.state.vx[i] = i % config.width === config.width - 1 ? 0 : random() * 0.1;
    solver.state.vy[i] = i >= (config.height - 1) * config.width ? 0 : random() * 0.1;
  }
  const initial = solver.energy();
  const series = [{ step: 0, ...initial }];
  const started = performance.now();
  for (let step = 1; step <= 100_000; step++) {
    solver.advance();
    if (step % 100 === 0) series.push({ step, ...solver.energy() });
    if (step % 25_000 === 0) progress(`P5: ${step}/100000 steps, finite assertions enabled`);
  }
  const durationMs = performance.now() - started;
  const meanX = series.reduce((v, p) => v + p.step, 0) / series.length;
  const meanY = series.reduce((v, p) => v + p.invariant, 0) / series.length;
  const slope = series.reduce((v, p) => v + (p.step - meanX) * (p.invariant - meanY), 0)
    / series.reduce((v, p) => v + (p.step - meanX) ** 2, 0);
  const quarter = Math.floor(series.length / 4);
  const firstMean = series.slice(0, quarter).reduce((v, p) => v + p.invariant, 0) / quarter;
  const lastMean = series.slice(-quarter).reduce((v, p) => v + p.invariant, 0) / quarter;
  const projectedRiseFraction = slope * 100_000 / initial.invariant;
  return { id: 'P5', measured: { steps: solver.stepIndex, closedRigidBox: true, absorption: 0,
    initialEnergy: initial.invariant, energyDriftFraction: Math.max(...series.map((p) => Math.abs(p.invariant / initial.invariant - 1))),
    upwardTrend: projectedRiseFraction > 1e-4 && (lastMean - firstMean) / initial.invariant > 1e-4, nonFiniteValues: 0 },
  details: { config, seed: 'xorshift32-723a519d', durationMs, cellUpdatesPerSecond: solver.cellCount * 100_000 / (durationMs / 1000),
    energyDefinition: 'docs/PHYSICS.md revision 1; normalized area integral', slope, projectedRiseFraction, firstMean, lastMean,
    trendDetectionFraction: 1e-4, series,
    analyticalDispersion: [20, 40].flatMap((wavelengthCells) => [0, Math.PI / 4].map((angle) => ({ wavelengthCells, angle, ...dispersion(wavelengthCells, angle) }))),
    acousticSeconds: 100_000 / ACOUSTICS.sampleRate } };
}
