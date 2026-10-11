import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { ACOUSTICS, COURANT } from '../../src/acoustics/config';

/** Closed, weakly damped material cavity. Observe its spatial fundamental,
 * independently of the drive frequency; no resonator lookup or pitch trigger. */
export function cavityFixture() {
  const width = 32, height = 24, driveSteps = 6720, decaySteps = 6720;
  const frequency = ACOUSTICS.sampleRate / Math.PI * Math.asin(COURANT * Math.sin(Math.PI / (2 * width)));
  const mode = Float64Array.from({ length: width * height }, (_, i) => Math.cos(Math.PI * (i % width + 0.5) / width));
  const runs = [frequency, frequency * 1.4].map((driveFrequency) => {
    const solver = new CpuAcoustics({ width, height, components: 3, debug: true }, new Uint8Array(width * height).fill(2));
    const trace: number[] = [];
    for (let step = 0; step < driveSteps + decaySteps; step++) {
      const value = Math.fround(0.02 * Math.sin(2 * Math.PI * driveFrequency * step / ACOUSTICS.sampleRate));
      solver.advance(step < driveSteps ? [{ cell: 12 * width + 4, component: 1, value }] : []);
      let pressure = 0;
      for (let i = 0; i < mode.length; i++) pressure += solver.sample(i % width, Math.floor(i / width)) * mode[i]!;
      trace.push(2 * pressure / mode.length);
    }
    const rms = (start: number, end: number) => Math.sqrt(trace.slice(start, end).reduce((sum, p) => sum + p * p, 0) / (end - start));
    return { driveFrequency, earlyRms: rms(0, 840), drivenRms: rms(driveSteps - 840, driveSteps),
      firstDecayRms: rms(driveSteps + 840, driveSteps + 1680), lastDecayRms: rms(driveSteps + decaySteps - 840, driveSteps + decaySteps), trace };
  });
  const resonant = runs[0]!, detuned = runs[1]!;
  const expectedDecayRatio = Math.exp(-0.15 * 6);
  const decayRatio = resonant.lastDecayRms / resonant.firstDecayRms;
  const passed = resonant.drivenRms > 3 * resonant.earlyRms && resonant.drivenRms > 3 * detuned.drivenRms
    && Math.abs(decayRatio / expectedDecayRatio - 1) < 0.05;
  return { passed, frequency, width, height, material: 'metal', driveSteps, decaySteps, runs,
    decayRatio, expectedDecayRatio, criteria: 'build-up >3x first-second RMS; resonance >3x detuned RMS; ring-down within 5% of exp(-loss*t)' };
}

export function throughputFixture() {
  const config = { width: 704, height: 576, components: 3 as const, halo: 32, debug: false };
  const solver = new CpuAcoustics(config);
  solver.advance([{ cell: 288 * 704 + 352, component: 0, value: 1 }]);
  for (let i = 0; i < 14; i++) solver.advance();
  const started = performance.now();
  for (let i = 0; i < 28; i++) solver.advance();
  const elapsedMs = performance.now() - started;
  solver.assertFinite();
  const cellUpdatesPerSecond = config.width * config.height * config.components * 28 / (elapsedMs / 1000);
  const realtimeMultiple = config.width * config.height * config.components * 840 / cellUpdatesPerSecond;
  return { config, measuredSteps: 28, elapsedMs, cellUpdatesPerSecond, realtimeMultiple,
    projectedFiveMinuteReplaySeconds: 300 * realtimeMultiple,
    projectedHundredFiveMinuteReplaysHours: 100 * 300 * realtimeMultiple / 3600,
    limitation: 'Short warm CPU throughput measurement; extrapolation, not measured campaign replay. Debug finite checks excluded from timing.' };
}
