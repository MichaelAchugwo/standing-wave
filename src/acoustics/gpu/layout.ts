import { coefficients } from '../materials';
import type { AcousticConfig } from '../config';
import type { AcousticState, SourceIncrement } from '../cpu/solver';

export function gpuLayout(config: AcousticConfig) {
  const { width, height, components, halo = 0 } = config;
  const cells = width * height, values = cells * components;
  const haloCells = cells - (width - 2 * halo) * (height - 2 * halo);
  const haloIndex = (i: number) => {
    const x = i % width, y = Math.floor(i / width);
    if (y < halo) return y * width + x;
    if (y >= height - halo) return halo * width + (height - 2 * halo) * 2 * halo + (y - height + halo) * width + x;
    if (x < halo) return halo * width + (y - halo) * 2 * halo + x;
    if (x >= width - halo) return halo * width + (y - halo) * 2 * halo + halo + x - width + halo;
    return -1;
  };
  const size = 3 * values + 2 * haloCells * components;
  return { cells, values, haloCells, size, haloIndex,
    pack(state: AcousticState) {
      const data = new Float32Array(size);
      for (const [k, name] of (['p', 'vx', 'vy'] as const).entries()) data.set(state[name], k * values);
      for (let c = 0; c < components; c++) for (let i = 0; i < cells; i++) {
        const h = haloIndex(i); if (h < 0) continue;
        data[3 * values + c * haloCells + h] = state.px[c * cells + i]!;
        data[3 * values + haloCells * components + c * haloCells + h] = state.py[c * cells + i]!;
      }
      return data;
    },
    unpack(data: Float32Array, initial: AcousticState): AcousticState {
      if (data.length !== size) throw new Error('Invalid GPU state size.');
      const state = { p: data.slice(0, values), vx: data.slice(values, 2 * values), vy: data.slice(2 * values, 3 * values), px: initial.px.slice(), py: initial.py.slice() };
      for (let c = 0; c < components; c++) for (let i = 0; i < cells; i++) {
        const h = haloIndex(i); if (h < 0) continue;
        state.px[c * cells + i] = data[3 * values + c * haloCells + h]!;
        state.py[c * cells + i] = data[3 * values + haloCells * components + c * haloCells + h]!;
      }
      return state;
    } };
}

/** Intern identical already-rounded coefficients; never recompute them in shaders. */
export function gpuCoefficients(config: AcousticConfig, materials: Uint8Array) {
  const table = coefficients(config, materials), indices = new Uint32Array(materials.length);
  const unique = new Map<string, number>(), rows: number[] = [];
  for (let i = 0; i < materials.length; i++) {
    const row = [table.ax[i]!, table.bx[i]!, table.ay[i]!, table.by[i]!, table.ap[i]!, table.bp[i]!,
      table.apx[i]!, table.bpx[i]!, table.apy[i]!, table.bpy[i]!, table.split[i]!, table.solid[i]!];
    const key = row.join(',');
    let index = unique.get(key);
    if (index === undefined) { index = rows.length / 12; unique.set(key, index); rows.push(...row); }
    indices[i] = index;
  }
  return { indices, data: new Float32Array(rows) };
}

/** Per-cell ordered chains preserve separately rounded additions, even for coincident sources. */
export function gpuSources(config: AcousticConfig, materials: Uint8Array, steps: readonly (readonly SourceIncrement[])[]) {
  const heads = new Uint32Array(materials.length), tails = new Uint32Array(materials.length);
  const count = steps.reduce((sum, s) => sum + s.length, 0);
  if (count > 2048 || steps.length < 1 || steps.length > 14) throw new Error('Invalid GPU source batch size.');
  const words = new Uint32Array((count + 1) * 4), floats = new Float32Array(words.buffer);
  let entry = 1;
  steps.forEach((sources, step) => { for (const source of sources) {
    if (!Number.isInteger(source.cell) || source.cell < 0 || source.cell >= materials.length || materials[source.cell] === 1
      || !Number.isInteger(source.component) || source.component < 0 || source.component >= config.components
      || !Number.isFinite(Math.fround(source.value))) throw new Error('Invalid GPU pressure source.');
    const cell = source.cell;
    if (tails[cell]) words[tails[cell]! * 4] = entry; else heads[cell] = entry;
    tails[cell] = entry;
    words[entry * 4 + 1] = step; words[entry * 4 + 2] = source.component; floats[entry * 4 + 3] = source.value;
    entry++;
  } });
  return { heads, words };
}
