import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { ACOUSTICS, COURANT, dispersion } from '../../src/acoustics/config';
import { ACOUSTIC_MATERIALS } from '../../src/acoustics/materials';
import type { PhysicsMeasurement } from './fixtures';

/** A right-travelling narrow Gaussian packet; face/time staggering is explicit. */
function packet(solver: CpuAcoustics, angle: number, wavelength: number, centerX: number, centerY: number, along: number, across: number) {
  const nx = Math.cos(angle), ny = Math.sin(angle), phase = dispersion(wavelength, angle).phaseRatio * COURANT / 2;
  const value = (x: number, y: number, shift = 0) => {
    const u = (x - centerX) * nx + (y - centerY) * ny + shift;
    const v = -(x - centerX) * ny + (y - centerY) * nx;
    return Math.exp(-0.5 * ((u / along) ** 2 + (v / across) ** 2)) * Math.cos(2 * Math.PI * u / wavelength);
  };
  const p = new Float32Array(solver.cellCount);
  for (let y = 0; y < solver.config.height; y++) for (let x = 0; x < solver.config.width; x++) {
    const i = y * solver.config.width + x;
    p[i] = value(x, y);
    solver.state.vx[i] = x + 1 < solver.config.width ? nx * value(x + 0.5, y, phase) : 0;
    solver.state.vy[i] = y + 1 < solver.config.height ? ny * value(x, y + 0.5, phase) : 0;
  }
  solver.initializePressure(p);
}

export function speedFixture(progress: (message: string) => void = () => {}): PhysicsMeasurement {
  const cases = [];
  // Plane packets on a periodic square avoid wall echoes; no altered solver stencil is used.
  for (const wavelength of [20, 40]) for (const diagonal of [false, true]) {
    const size = 1024, scale = diagonal ? Math.SQRT2 : 1;
    const solver = new CpuAcoustics({ width: size, height: diagonal ? size : 1, components: 1, boundary: 'periodic', debug: true });
    const angle = diagonal ? Math.PI / 4 : 0;
    const phaseShift = dispersion(wavelength, angle).phaseRatio * COURANT / 2;
    const profile = (r: number, timeShift = 0) => {
      const u = (r - size / 2) / scale + timeShift;
      return Math.exp(-0.5 * (u / 96) ** 2) * Math.cos(2 * Math.PI * u / wavelength);
    };
    for (let y = 0; y < solver.config.height; y++) for (let x = 0; x < size; x++) {
      const i = y * size + x, r = (x + y) % size;
      solver.state.p[i] = profile(r);
      solver.state.vx[i] = profile(r + 0.5, phaseShift) / scale;
      solver.state.vy[i] = diagonal ? solver.state.vx[i]! : 0;
    }
    const cosine = Float64Array.from({ length: size }, (_, r) => Math.cos(2 * Math.PI * r / size));
    const sine = Float64Array.from({ length: size }, (_, r) => Math.sin(2 * Math.PI * r / size));
    const centroid = () => {
      let re = 0, im = 0;
      // Translation symmetry means every row is a cyclic shift. Measure one complete
      // row of the actual 2D field; propagation still updates all 1024 x 1024 cells.
      for (let x = 0; x < size; x++) {
        const energy = solver.state.p[x]! ** 2;
        re += energy * cosine[x]!; im += energy * sine[x]!;
      }
      return Math.atan2(im, re);
    };
    const first = centroid(); const trace = [{ step: 0, displacementCells: 0 }];
    for (let step = 1; step <= 240; step++) {
      solver.advance();
      if (step % 20 === 0) {
        let delta = centroid() - first; if (delta < -Math.PI) delta += 2 * Math.PI; if (delta > Math.PI) delta -= 2 * Math.PI;
        trace.push({ step, displacementCells: delta * size / (2 * Math.PI * scale) });
      }
      if (step % 80 === 0) progress(`P1: ${wavelength} cells, ${diagonal ? 'diagonal' : 'axis'}, ${step}/240 steps`);
    }
    const meanX = trace.reduce((a, p) => a + p.step, 0) / trace.length;
    const meanY = trace.reduce((a, p) => a + p.displacementCells, 0) / trace.length;
    const slope = trace.reduce((a, p) => a + (p.step - meanX) * (p.displacementCells - meanY), 0)
      / trace.reduce((a, p) => a + (p.step - meanX) ** 2, 0);
    const residual = Math.sqrt(trace.reduce((a, p) => a + (p.displacementCells - meanY - slope * (p.step - meanX)) ** 2, 0) / trace.length);
    const measuredSpeed = slope * ACOUSTICS.cellSize * ACOUSTICS.sampleRate;
    cases.push({ wavelengthCells: wavelength, angleDegrees: diagonal ? 45 : 0, config: solver.config,
      envelopeSigmaCells: 96, method: 'least-squares displacement of circular pressure-energy centroid',
      measuredSpeed, relativeError: Math.abs(measuredSpeed / ACOUSTICS.soundSpeed - 1), residualCells: residual, trace });
  }
  return { id: 'P1', measured: { minPeakWavelengthCells: 20, includesTwentyCellPulse: true,
    axisRelativeError: Math.max(...cases.filter((x) => x.angleDegrees === 0).map((x) => x.relativeError)),
    diagonalRelativeError: Math.max(...cases.filter((x) => x.angleDegrees === 45).map((x) => x.relativeError)) }, details: { cases } };
}

export function materialFixture(progress: (message: string) => void = () => {}): PhysicsMeasurement {
  const config = { width: 1536, height: 1, components: 1 as const, debug: true };
  const traces: number[][] = [];
  for (let material = 0; material < ACOUSTIC_MATERIALS.length; material++) {
    const ids = new Uint8Array(config.width); ids.fill(material, 768);
    const solver = new CpuAcoustics(config, ids);
    packet(solver, 0, 24, 256, 0, 24, 1);
    const trace: number[] = [];
    for (let step = 0; step < 2200; step++) { solver.advance(); trace.push(solver.sample(512, 0)); }
    traces.push(trace); progress(`P6: measured ${ACOUSTIC_MATERIALS[material]!.name}`);
  }
  const incident = Math.max(...traces[0]!.slice(200, 900).map(Math.abs));
  const materials = traces.map((trace, id) => ({ ...ACOUSTIC_MATERIALS[id],
    amplitudeReflection: Math.max(...trace.slice(1100, 2100).map((p, j) => Math.abs(p - traces[0]![j + 1100]!))) / incident, trace }));
  return { id: 'P6', measured: { stoneAmplitudeReflection: materials[1]!.amplitudeReflection,
    mossAmplitudeReflection: materials[3]!.amplitudeReflection, allMeasuredValuesDocumented: true },
  details: { config, wavelengthCells: 24, envelopeSigmaCells: 24, sourceCenter: 256, materialInterface: 768, sensor: 512,
    incidentWindow: [200, 900], reflectedWindow: [1100, 2100], incidentAmplitude: incident,
    method: 'peak of reflected pressure after subtracting identical empty-domain trace, normalized by incident peak', materials } };
}

export function absorptionFixture(progress: (message: string) => void = () => {}): PhysicsMeasurement {
  const cases = [];
  for (const angle of [0, Math.PI / 4]) {
    const config = { width: 256, height: 256, components: 1 as const, halo: 32, haloLoss: 120, debug: true };
    const solver = new CpuAcoustics(config), reference = new CpuAcoustics({ ...config, width: 512, height: 512 });
    for (const s of [solver, reference]) packet(s, angle, 24, 96, 96, 16, 24);
    let incidentEnergy = 0;
    for (let y = 32; y < 224; y++) for (let x = 32; x < 224; x++) {
      const i = y * 256 + x;
      incidentEnergy += solver.state.p[i]! ** 2 + solver.state.vx[i]! ** 2 + solver.state.vy[i]! ** 2;
    }
    const trace = [];
    for (let step = 1; step <= 900; step++) {
      solver.advance(); reference.advance();
      if (step % 10 === 0) {
        let errorEnergy = 0;
        for (let y = 32; y < 224; y++) for (let x = 32; x < 224; x++) for (const field of ['p', 'vx', 'vy'] as const) {
          errorEnergy += (solver.state[field][y * 256 + x]! - reference.state[field][y * 512 + x]!) ** 2;
        }
        trace.push({ step, reflectedEnergyFraction: errorEnergy / incidentEnergy });
      }
      if (step % 300 === 0) progress(`P4: ${angle === 0 ? 0 : 45} degrees, ${step}/900 steps`);
    }
    cases.push({ angleDegrees: angle === 0 ? 0 : 45, config, referenceConfig: reference.config, wavelengthCells: 24,
      center: [96, 96], envelopeSigma: [16, 24], incidentEnergy,
      reflectedEnergyFraction: Math.max(...trace.map((p) => p.reflectedEnergyFraction)), trace });
  }
  return { id: 'P4', measured: { normalReflectedEnergyFraction: cases[0]!.reflectedEnergyFraction,
    diagonalIncidenceDegrees: 45, diagonalReflectedEnergyFraction: cases[1]!.reflectedEnergyFraction },
  details: { method: 'maximum interior p/v difference energy against a larger-domain reference, sampled every ten steps; includes corner return', cases } };
}
