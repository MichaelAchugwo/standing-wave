import { describe, expect, test } from 'vitest';
import { compareState, cpuSteps, initialState, percentiles } from '../../tools/perf-preflight/model';

describe('exploratory GPU preflight oracle', () => {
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

