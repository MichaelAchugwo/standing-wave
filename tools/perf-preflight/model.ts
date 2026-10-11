import type { FieldConfig, FieldState } from './types';

/** Normalized velocity q = rho*c*v; rigid outer faces. Exploratory interior only. */
export function initialState(config: FieldConfig): FieldState {
  const { width, height, components } = config;
  const lanes = components === 1 ? 1 : 4;
  const state = { p: new Float32Array(width * height * lanes), vx: new Float32Array(width * height * lanes), vy: new Float32Array(width * height * lanes) };
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) for (let k = 0; k < components; k++) {
    const i = (y * width + x) * lanes + k;
    const phaseX = 2 * Math.PI * (k + 1) * (x + 0.5) / width;
    const phaseY = 2 * Math.PI * (k + 2) * (y + 0.5) / height;
    state.p[i] = 0.3 * Math.cos(phaseX) * Math.cos(phaseY) + 0.07 * Math.sin(phaseX + phaseY);
    state.vx[i] = x === width - 1 ? 0 : 0.03 * Math.sin(phaseX);
    state.vy[i] = y === height - 1 ? 0 : 0.02 * Math.sin(phaseY);
  }
  return state;
}

/** Fixed broadband input catches component mixing and high-frequency/edge errors. */
export function validationState(config: FieldConfig): FieldState {
  const state = initialState(config);
  const lanes = config.components === 1 ? 1 : 4;
  let seed = 0x4a73bc91;
  const sample = () => {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    return ((seed >>> 0) / 0x1_0000_0000 - 0.5) * 0.4;
  };
  for (let y = 0; y < config.height; y++) for (let x = 0; x < config.width; x++) for (let k = 0; k < config.components; k++) {
    const i = (y * config.width + x) * lanes + k;
    state.p[i] = sample();
    state.vx[i] = x + 1 < config.width ? sample() : 0;
    state.vy[i] = y + 1 < config.height ? sample() : 0;
  }
  return state;
}

export function cpuSteps(config: FieldConfig, input: FieldState, steps: number): FieldState {
  const { width, height, components } = config;
  const lanes = components === 1 ? 1 : 4;
  const f = Math.fround;
  const lambda = f(config.lambda);
  let state = { p: input.p.slice(), vx: input.vx.slice(), vy: input.vy.slice() };
  for (let step = 0; step < steps; step++) {
    const next = { p: new Float32Array(state.p.length), vx: new Float32Array(state.p.length), vy: new Float32Array(state.p.length) };
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) for (let k = 0; k < components; k++) {
      const i = (y * width + x) * lanes + k;
      next.vx[i] = x === width - 1 ? 0 : f(state.vx[i]! - f(lambda * f(state.p[i + lanes]! - state.p[i]!)));
      next.vy[i] = y === height - 1 ? 0 : f(state.vy[i]! - f(lambda * f(state.p[i + width * lanes]! - state.p[i]!)));
    }
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) for (let k = 0; k < components; k++) {
      const i = (y * width + x) * lanes + k;
      const dx = f(next.vx[i]! - (x === 0 ? 0 : next.vx[i - lanes]!));
      const dy = f(next.vy[i]! - (y === 0 ? 0 : next.vy[i - width * lanes]!));
      next.p[i] = f(state.p[i]! - f(lambda * f(dx + dy)));
    }
    state = next;
  }
  return state;
}

export function stateStats(state: FieldState) {
  let peak = 0;
  let squares = 0;
  let finite = true;
  for (const field of [state.p, state.vx, state.vy]) for (const value of field) {
    finite &&= Number.isFinite(value);
    peak = Math.max(peak, Math.abs(value));
    squares += value * value;
  }
  return { finite, peak, rms: Math.sqrt(squares / (state.p.length * 3)) };
}

export function compareState(expected: FieldState, actual: FieldState) {
  let maximumError = 0;
  for (const key of ['p', 'vx', 'vy'] as const) {
    if (expected[key].length !== actual[key].length) throw new Error('State readback length mismatch.');
    for (let i = 0; i < expected[key].length; i++) maximumError = Math.max(maximumError, Math.abs(expected[key][i]! - actual[key][i]!));
  }
  const expectedStats = stateStats(expected);
  const actualStats = stateStats(actual);
  const relativeError = maximumError / Math.max(expectedStats.peak, 1e-8);
  return { passed: actualStats.finite && expectedStats.peak > 0 && relativeError <= 1e-4, maximumError, relativeError, relativeTolerance: 1e-4, expectedStats, actualStats };
}

export function percentiles(values: number[]) {
  if (values.length === 0 || values.some((x) => !Number.isFinite(x) || x < 0)) throw new Error('Invalid timing samples.');
  const sorted = [...values].sort((a, b) => a - b);
  const q = (fraction: number) => sorted[Math.max(0, Math.ceil(sorted.length * fraction) - 1)]!;
  return { p50: q(0.5), p95: q(0.95), p99: q(0.99), max: sorted.at(-1)!, samples: sorted.length };
}
