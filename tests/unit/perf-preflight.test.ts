import { describe, expect, test } from 'vitest';
import { compareState, cpuSteps, initialState, percentiles } from '../../tools/perf-preflight/model';
import { packScalarPlanes, unpackScalarPlanes, packStateVectors, unpackStateVectors } from '../../tools/perf-preflight/layout';

describe('exploratory GPU preflight oracle', () => {
  test('scalar-plane storage preserves every field and source component exactly across rows and edges', () => {
    for (const components of [1, 3] as const) {
      const config = { width: 19, height: 13, components, lambda: 0.25 };
      const original = initialState(config);
      const packed = packScalarPlanes(config, original);
      expect(packed.p.length).toBe(19 * 13 * components);
      expect(unpackScalarPlanes(config, packed)).toEqual(original);
      const vectors = packStateVectors(config, original);
      expect(unpackStateVectors(config, vectors)).toEqual(original);
      for (let i = 3; i < vectors.length; i += 4) expect(vectors[i]).toBe(0);
      const lanes = components === 1 ? 1 : 4;
      // Opposite corners and adjacent colour-plane edges cannot alias.
      for (let k = 0; k < components; k++) {
        expect(packed.p[k * 19]).toBe(original.p[k]);
        expect(packed.p[12 * 19 * components + k * 19 + 18]).toBe(original.p[(12 * 19 + 18) * lanes + k]);
      }
    }
  });
  test('a pressure impulse creates four outward fluxes and conserves its pressure sum for one step', () => {
    const config = { width: 3, height: 3, components: 1 as const, lambda: 0.25 };
    const state = { p: new Float32Array(9), vx: new Float32Array(9), vy: new Float32Array(9) };
    state.p[4] = 1;
    const next = cpuSteps(config, state, 1);
    expect(Array.from(next.p)).toEqual([0, 0.0625, 0, 0.0625, 0.75, 0.0625, 0, 0.0625, 0]);
    expect(next.vx[3]).toBe(-0.25); expect(next.vx[4]).toBe(0.25);
    expect(next.vy[1]).toBe(-0.25); expect(next.vy[4]).toBe(0.25);
    for (let i = 0; i < 3; i++) { expect(next.vx[i * 3 + 2]).toBe(0); expect(next.vy[6 + i]).toBe(0); }
    expect(state.p[4]).toBe(1);
  });
  test('constant pressure and zero velocity remain fixed, including rigid edges and packed padding', () => {
    const config = { width: 7, height: 5, components: 3 as const, lambda: Math.fround(30 / 840 / 0.078125) };
    const state = initialState(config);
    state.vx.fill(0); state.vy.fill(0);
    for (let i = 0; i < state.p.length; i += 4) state.p.set([1, -2, 0.5, 0], i);
    expect(compareState(state, cpuSteps(config, state, 28)).maximumError).toBe(0);
  });
  test('parity rejects non-finite state and timing statistics reject invalid samples', () => {
    const state = initialState({ width: 8, height: 8, components: 1, lambda: 0.25 });
    const corrupt = { p: state.p.slice(), vx: state.vx.slice(), vy: state.vy.slice() };
    corrupt.p[3] = NaN;
    expect(compareState(state, corrupt).passed).toBe(false);
    expect(() => percentiles([])).toThrow(); expect(() => percentiles([NaN])).toThrow();
    expect(percentiles(Array.from({ length: 100 }, (_, i) => i + 1))).toEqual({ p50: 50, p95: 95, p99: 99, max: 100, samples: 100 });
  });
});
