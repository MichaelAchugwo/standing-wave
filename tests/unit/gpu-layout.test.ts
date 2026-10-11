import { describe, expect, it } from 'vitest';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { coefficients } from '../../src/acoustics/materials';
import { gpuCoefficients, gpuLayout, gpuSources } from '../../src/acoustics/gpu/layout';

describe('production GPU data contract', () => {
  it('packs compact halo corners without overlaps and preserves all five fields', () => {
    for (const halo of [0, 1, 4]) for (const components of [1, 3] as const) {
      const config = { width: 19, height: 13, halo, components };
      const solver = new CpuAcoustics(config), layout = gpuLayout(config);
      for (const [k, field] of Object.values(solver.state).entries()) for (let i = 0; i < field.length; i++) field[i] = (k + 1) * 10000 + i;
      const indices = Array.from({ length: layout.cells }, (_, i) => layout.haloIndex(i)).filter((i) => i >= 0).sort((a, b) => a - b);
      expect(indices).toEqual(Array.from({ length: layout.haloCells }, (_, i) => i));
      expect(layout.unpack(layout.pack(solver.state), solver.state)).toEqual(solver.state);
    }
  });
  it('interns every pre-rounded coefficient without changing any bits', () => {
    const config = { width: 19, height: 13, halo: 4, components: 3 as const };
    const ids = Uint8Array.from({ length: 247 }, (_, i) => i % 7);
    const cpu = coefficients(config, ids), gpu = gpuCoefficients(config, ids);
    const names = ['ax', 'bx', 'ay', 'by', 'ap', 'bp', 'apx', 'bpx', 'apy', 'bpy', 'split', 'solid'] as const;
    for (let i = 0; i < ids.length; i++) names.forEach((name, lane) => expect(gpu.data[gpu.indices[i]! * 12 + lane]).toBe(cpu[name][i]));
  });
  it('preserves coincident source order, substep and attribution in sparse chains', () => {
    const config = { width: 4, height: 3, components: 3 as const }, ids = new Uint8Array(12);
    const steps = [[{ cell: 5, component: 2, value: 1 }, { cell: 5, component: 0, value: 2 }], [{ cell: 7, component: 1, value: 3 }, { cell: 5, component: 2, value: 4 }]];
    const packed = gpuSources(config, ids, steps), chain = [];
    const values = new Float32Array(packed.words.buffer);
    for (let i = packed.heads[5]!; i; i = packed.words[4 * i]!) chain.push([packed.words[i * 4 + 1], packed.words[i * 4 + 2], values[i * 4 + 3]]);
    expect(chain).toEqual([[0, 2, 1], [0, 0, 2], [1, 2, 4]]);
    ids[5] = 1; expect(() => gpuSources(config, ids, steps)).toThrow();
    expect(() => gpuSources(config, ids, [])).toThrow();
  });
});
