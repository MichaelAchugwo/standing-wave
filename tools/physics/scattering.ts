import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { ACOUSTICS } from '../../src/acoustics/config';
import type { SourceIncrement } from '../../src/acoustics/cpu/solver';
import type { PhysicsMeasurement } from './fixtures';
import { fitIntensityPeak } from './peak-fit';
import { PIPE, PIPE_CORRIDOR, pipeMaterials, pipeCorridorMaterials } from './pipe-geometry';

function planeDrive(width: number, height: number, x: number): SourceIncrement[] {
  return Array.from({ length: height - 66 }, (_, index) => ({ cell: (index + 33) * width + x, component: 0, value: 0 }));
}
function drive(sources: SourceIncrement[], step: number, frequency: number, ramp: number): void {
  const phase = 2 * Math.PI * frequency * step / ACOUSTICS.sampleRate;
  const amplitude = 0.02 * Math.sin(phase) * (step < ramp ? 0.5 - 0.5 * Math.cos(Math.PI * step / ramp) : 1);
  sources.forEach((s, i) => {
    const taper = Math.min(1, i / 12, (sources.length - 1 - i) / 12);
    s.value = Math.fround(amplitude * (0.5 - 0.5 * Math.cos(Math.PI * taper)));
  });
}

export function slitFixture(progress: (message: string) => void = () => {}): PhysicsMeasurement {
  const config = { width: 448, height: 704, components: 1 as const, halo: 32, debug: true };
  const spacing = 30, wavelength = 12, radius = 300, wallX = 96, middle = 352;
  const frequency = ACOUSTICS.soundSpeed / (wavelength * ACOUSTICS.cellSize);
  const ids = new Uint8Array(config.width * config.height);
  for (let y = 0; y < config.height; y++) if (y !== middle - spacing / 2 && y !== middle + spacing / 2) ids[y * config.width + wallX] = 1;
  const solver = new CpuAcoustics(config, ids), sources = planeDrive(config.width, config.height, 60);
  const curve = Array.from({ length: 2241 }, (_, index) => {
    const degrees = -70 + index * 0.0625, radians = degrees * Math.PI / 180;
    return { degrees, x: wallX + radius * Math.cos(radians), y: middle + radius * Math.sin(radians), re: 0, im: 0, power: 0 };
  });
  const warmup = 1800, measuredSteps = 525;
  for (let step = 0; step < warmup + measuredSteps; step++) {
    drive(sources, step, frequency, 420); solver.advance(sources);
    if (step >= warmup) {
      const phase = 2 * Math.PI * frequency * (step + 1) / ACOUSTICS.sampleRate;
      const re = Math.cos(phase), im = Math.sin(phase);
      for (const point of curve) { const p = solver.sample(point.x, point.y); point.re += p * re; point.im += p * im; }
    }
    if ((step + 1) % 400 === 0) progress(`P2: ${step + 1}/${warmup + measuredSteps} steps`);
  }
  for (const point of curve) point.power = (point.re ** 2 + point.im ** 2) / measuredSteps ** 2;
  const peaks = [];
  for (const order of [-2, -1, 1, 2]) {
    const expectedSin = order * wavelength / spacing, expectedDegrees = Math.asin(expectedSin) * 180 / Math.PI;
    // All three spacings and all three fitting windows must satisfy the original
    // error bound. Bilinear spatial interpolation can create false tiny local maxima.
    const fits = [1, 2, 4].flatMap((stride) => [3, 4, 5].map((window) => {
      const fit = fitIntensityPeak(curve.filter((_, i) => i % stride === 0), expectedDegrees, window);
      const measuredSin = Math.sin(fit.measuredDegrees * Math.PI / 180);
      return { ...fit, angularIncrement: stride * 0.0625, measuredSin, relativeError: Math.abs(measuredSin / expectedSin - 1) };
    }));
    peaks.push({ order, expectedDegrees, expectedSin, fits, relativeError: Math.max(...fits.map((f) => f.relativeError)) });
  }
  return { id: 'P2', measured: { arcOverSlitSpacing: radius / spacing, measuredNoncentralOrders: peaks.length,
    maxSinThetaRelativeError: Math.max(...peaks.map((p) => p.relativeError)) },
  details: { config, spacingCells: spacing, slitWidthCells: 1, wallThicknessCells: 1, wavelengthCells: wavelength,
    radiusCells: radius, wallX, centerY: middle, sourceX: 60, frequency, warmup, measuredSteps,
    rampSteps: 420, method: 'steady Fourier pressure intensity; fixed quadratic least-squares peaks, every 3/4/5-degree window and 0.0625/0.125/0.25-degree spacing must pass', peaks, curve } };
}

export function pipeFixture(progress: (message: string) => void = () => {}, sweep?: readonly number[], enclosure: 'open' | 'corridor' = 'open'): PhysicsMeasurement {
  const config = { width: PIPE.width, height: PIPE.height, components: 1 as const, halo: PIPE.halo, debug: true };
  const { spacing, radius, rows, columns } = PIPE;
  const bragg = ACOUSTICS.soundSpeed / (2 * spacing * ACOUSTICS.cellSize);
  const frequencies = [bragg * 0.6, ...(sweep ?? [12, 12.5, 12.75, 13, 13.25, 13.5, 14, 15, 16, 17, 18, 19, 20])];
  const ids = enclosure === 'corridor' ? pipeCorridorMaterials(true) : pipeMaterials();
  const curve = [];
  for (const frequency of frequencies) {
    const powers = [];
    const warmup = Math.ceil(18 * ACOUSTICS.sampleRate / frequency), measure = Math.ceil(10 * ACOUSTICS.sampleRate / frequency);
    for (const lattice of [false, true]) {
      const solver = new CpuAcoustics(config, lattice ? ids : enclosure === 'corridor' ? pipeCorridorMaterials(false) : new Uint8Array(ids.length));
      const sources = planeDrive(config.width, config.height, 48).filter((source) => enclosure === 'open'
        || (Math.floor(source.cell / config.width) > PIPE_CORRIDOR.top && Math.floor(source.cell / config.width) < PIPE_CORRIDOR.bottom));
      const sensorX = 192, firstY = 66, lastY = 126, old = new Float32Array(lastY - firstY);
      let flux = 0;
      for (let step = 0; step < warmup + measure; step++) {
        if (step >= warmup) for (let y = firstY; y < lastY; y++) old[y - firstY] = (solver.state.p[y * config.width + sensorX]! + solver.state.p[y * config.width + sensorX + 1]!) / 2;
        drive(sources, step, frequency, Math.ceil(6 * ACOUSTICS.sampleRate / frequency)); solver.advance(sources);
        if (step >= warmup) for (let y = firstY; y < lastY; y++) {
          const i = y * config.width + sensorX;
          const pNow = (solver.state.p[i]! + solver.state.p[i + 1]!) / 2;
          flux += (old[y - firstY]! + pNow) / 2 * solver.state.vx[i]! * ACOUSTICS.cellSize;
        }
      }
      powers.push(flux / measure); progress(`P3: ${frequency.toFixed(2)} Hz ${lattice ? 'lattice' : 'empty'} measured`);
    }
    if (!(powers[0]! > 0 && powers[1]! > 0)) throw new Error('Nonpositive aperture transmission flux.');
    curve.push({ frequency, referencePower: powers[0]!, transmittedPower: powers[1]!, ratio: powers[1]! / powers[0]!, warmup, measure });
  }
  const dip = curve.slice(1).reduce((a, b) => b.ratio < a.ratio ? b : a);
  return { id: 'P3', measured: { squareLattice: true, rigidPipes: true, rows,
    dipCenterRelativeError: Math.abs(dip.frequency / bragg - 1), referenceFrequencyRatio: 0.6,
    dipDepthDb: 10 * Math.log10(curve[0]!.ratio / dip.ratio) },
  details: { config, enclosure, spacingCells: spacing, radiusCells: radius, columns, rows, braggFrequency: bragg,
    firstCenter: [72, 42], sourceX: 48, sensorX: 192, apertureY: [66, 126], curve, dip,
    method: 'time/space-integrated time-aligned signed p*vx flux; independent empty normalization at every frequency' } };
}
