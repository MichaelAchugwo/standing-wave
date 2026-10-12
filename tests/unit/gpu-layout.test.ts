import { describe, expect, it } from 'vitest';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { coefficients } from '../../src/acoustics/materials';
import { compactHaloLayout, gatherSensorCorners, gpuCoefficients, gpuLayout, gpuPackedLayout, gpuSources, vectorTextureLayout } from '../../src/acoustics/gpu/layout';
import { COURANT } from '../../src/acoustics/config';
import { coefficientRegions, splitSourceRegions } from '../../src/acoustics/gpu/regions';

describe('production GPU data contract', () => {
  it('preserves all attribution fields in vector lanes and excludes sensor padding', () => {
    for (const haloLoss of [0, 120]) {
      const cpu = new CpuAcoustics({ width: 19, height: 13, halo: 4, haloLoss, components: 3 });
      for (const [k, field] of Object.values(cpu.state).entries()) for (let i = 0; i < field.length; i++) field[i] = (k + 1) * 10000 + i;
      const layout = vectorTextureLayout(cpu.config, 18), planes = layout.pack(cpu.state);
      expect(layout.unpack(planes, cpu.state)).toEqual(cpu.state);
      for (const plane of planes) plane.fill(NaN, 19 * 13 * 4);
      expect(layout.unpack(planes, cpu.state)).toEqual(cpu.state);
      expect(() => layout.unpack(planes.slice(0, 3), cpu.state)).toThrow();
    }
  });
  it('restores inactive halo auxiliaries when packed shaders omit damping updates', () => {
    const solver = new CpuAcoustics({ width: 19, height: 13, halo: 4, components: 3, haloLoss: 0 });
    solver.state.px.fill(0.25); solver.state.py.fill(-0.5);
    const layout = gpuPackedLayout(solver.config), packed = layout.pack(solver.state);
    // Packed output writes zero into unused px lanes; inactive py is unchanged.
    for (let i = 0; i < layout.values; i++) packed[4 * i + 3] = 0;
    expect(layout.unpack(packed, solver.state)).toEqual(solver.state);
  });
  it('isolates the entire temporal source dependency without gaps or duplicate writes', () => {
    const width = 12, height = 9, components = 3;
    const rectangles = new Float32Array([0, 0, width * components, height]);
    for (const cells of [[], [0, 13, 14, 106], [55], Array.from({ length: 65 }, (_, i) => i)]) {
      const split = splitSourceRegions(rectangles, width, components, cells, 1), visits = new Uint8Array(width * height * components);
      for (const [name, rects] of Object.entries(split)) for (let k = 0; k < rects.length; k += 4) {
        for (let y = rects[k + 1]!; y < rects[k + 3]!; y++) for (let x = rects[k]!; x < rects[k + 2]!; x++) {
          visits[y * width * components + x]!++;
          if (name === 'untouched') for (const cell of cells) expect(Math.abs(x % width - cell % width) > 1 || Math.abs(y - Math.floor(cell / width)) > 1).toBe(true);
        }
      }
      expect(visits.every((value) => value === 1)).toBe(true);
    }
  });
  it('covers every classified cell exactly once, including fragmented and empty classes', () => {
    for (const pattern of [0, 1, 2, 3]) {
      const width = 19, height = 13;
      const indices = Uint32Array.from({ length: width * height }, (_, i) => (pattern === 1 || (pattern === 2 && i % 2 === 0) || (pattern === 3 && Math.sin(i * 1.23) > 0)) ? 0xc0000000 : 0);
      const cover = coefficientRegions(width, height, indices, 0x40000000), visits = new Uint8Array(indices.length);
      for (const [name, rectangles] of Object.entries(cover)) for (let k = 0; k < rectangles.length; k += 4) {
        const [x0, y0, x1, y1] = Array.from(rectangles.subarray(k, k + 4)) as [number, number, number, number];
        expect(x0).toBeLessThan(x1); expect(y0).toBeLessThan(y1);
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
          const i = y * width + x; visits[i] = visits[i]! + 1;
          expect((indices[i]! & 0x40000000) !== 0).toBe(name === 'air');
        }
      }
      expect(visits.every((value) => value === 1)).toBe(true);
    }
  });
  it('packs compact halo corners without overlaps and preserves all five fields', () => {
    for (const halo of [0, 1, 4]) for (const components of [1, 3] as const) {
      const config = { width: 19, height: 13, halo, components };
      const solver = new CpuAcoustics(config), layout = gpuLayout(config);
      for (const [k, field] of Object.values(solver.state).entries()) for (let i = 0; i < field.length; i++) field[i] = (k + 1) * 10000 + i;
      const indices = Array.from({ length: layout.cells }, (_, i) => layout.haloIndex(i)).filter((i) => i >= 0).sort((a, b) => a - b);
      expect(indices).toEqual(Array.from({ length: layout.haloCells }, (_, i) => i));
      expect(layout.unpack(layout.pack(solver.state), solver.state)).toEqual(solver.state);
      const vector = gpuPackedLayout(config); expect(vector.unpack(vector.pack(solver.state), solver.state)).toEqual(solver.state);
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
  it('specializes only cells whose complete incoming stencil is exactly lossless air', () => {
    const config = { width: 32, height: 24, halo: 4, components: 3 as const };
    const ids = new Uint8Array(32 * 24); ids[12 * 32 + 16] = 1; ids[12 * 32 + 18] = 3;
    const cpu = coefficients(config, ids), gpu = gpuCoefficients(config, ids);
    expect(gpu.fastIndices.some((value) => value >= 0x80000000)).toBe(true);
    expect(gpu.fastIndices.some((value) => value < 0x80000000)).toBe(true);
    for (let i = 0; i < ids.length; i++) {
      expect(gpu.fastIndices[i]! & 0x7fffffff).toBe(gpu.indices[i]);
      if ((gpu.temporalIndices[i]! & 0x40000000) !== 0) {
        for (const j of [i, i - 1, i + 1, i - 32, i + 32]) expect(gpu.fastIndices[j]! >= 0x80000000).toBe(true);
      }
      if (gpu.fastIndices[i]! < 0x80000000) continue;
      expect(cpu.split[i]).toBe(0); expect(cpu.solid[i]).toBe(0); expect(cpu.ap[i]).toBe(1); expect(cpu.bp[i]).toBe(COURANT);
      for (const j of [i, i - 1]) { expect(cpu.ax[j]).toBe(1); expect(cpu.bx[j]).toBe(COURANT); }
      for (const j of [i, i - 32]) { expect(cpu.ay[j]).toBe(1); expect(cpu.by[j]).toBe(COURANT); }
    }
  });
  it('maps each compact split to a distinct unused interior lane and falls back when it cannot fit', () => {
    for (const config of [{ width: 704, height: 576, halo: 32 }, { width: 40, height: 32, halo: 4 }, { width: 9, height: 7, halo: 0 }]) {
      const layout = compactHaloLayout({ ...config, components: 3 });
      expect(layout.enabled).toBe(true);
      const used = new Set<number>();
      for (let h = 0; h < layout.haloCells; h++) {
        expect(layout.haloIndex(layout.cell(h))).toBe(h);
        expect(layout.haloIndex(layout.proxy(h))).toBe(-1);
        used.add(layout.proxy(h));
      }
      expect(used.size).toBe(layout.haloCells);
    }
    expect(compactHaloLayout({ width: 12, height: 12, halo: 5, components: 3 }).enabled).toBe(false);
  });
  it('updates only changed sparse heads and clears moved or removed sources', () => {
    const config = { width: 8, height: 8, components: 3 as const }, ids = new Uint8Array(64);
    const first = gpuSources(config, ids, [[{ cell: 10, component: 0, value: 1 }]]);
    expect(first.updates).toEqual([{ cell: 10, head: 1 }]);
    const same = gpuSources(config, ids, [[{ cell: 10, component: 1, value: 2 }]], first.workspace);
    expect(same.updates).toEqual([]); expect(same.heads).toBe(first.heads);
    const moved = gpuSources(config, ids, [[{ cell: 20, component: 1, value: 2 }]], same.workspace);
    expect(moved.updates).toEqual([{ cell: 10, head: 0 }, { cell: 20, head: 1 }]);
    const stopped = gpuSources(config, ids, [[]], moved.workspace);
    expect(stopped.updates).toEqual([{ cell: 20, head: 0 }]); expect(stopped.heads.some(Boolean)).toBe(false);
  });
  it('reconstructs actual substep corner data with the CPU sum and rounding order', () => {
    const cpu = new CpuAcoustics({ width: 8, height: 8, components: 3 });
    const sensors = [{ x: 3.375, y: 2.625 }, { x: 7, y: 7 }];
    const history = new Float32Array(2 * sensors.length * 3 * 4 * 4), expected: number[] = [];
    for (let step = 0; step < 2; step++) {
      for (let i = 0; i < cpu.state.p.length; i++) cpu.state.p[i] = Math.sin(i * 0.4 + step) * 100;
      sensors.forEach((point, s) => {
        expected.push(cpu.sample(point.x, point.y));
        for (let c = 0; c < 3; c++) for (let k = 0; k < 4; k++) {
          const x = Math.min(7, Math.floor(point.x) + k % 2), y = Math.min(7, Math.floor(point.y) + Math.floor(k / 2));
          history[(((step * sensors.length + s) * 3 + c) * 4 + k) * 4] = cpu.state.p[c * 64 + y * 8 + x]!;
        }
      });
    }
    expect(Array.from(gatherSensorCorners(history, 2, 3, sensors))).toEqual(expected);
    expect(Array.from(gatherSensorCorners(history.filter((_, i) => i % 4 === 0), 2, 3, sensors, 1))).toEqual(expected);
    expect(() => gatherSensorCorners(history.subarray(0, 2), 2, 3, sensors)).toThrow();
    history[0] = NaN; expect(() => gatherSensorCorners(history, 2, 3, sensors)).toThrow();
  });
});
