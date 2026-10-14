import { coefficients } from '../materials';
import type { AcousticConfig } from '../config';
import { COURANT } from '../config';
import type { AcousticState, SourceIncrement } from '../cpu/solver';
import type { SensorPoint } from '../sensors';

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

/** Vector pressure/velocity loads for WebGPU; py remains a scalar halo tail so
 * different invocations never update different lanes of one shared vector. */
export function gpuPackedLayout(config: AcousticConfig) {
  const base = gpuLayout(config), { cells, values, haloCells } = base;
  const size = 4 * values + Math.max(4, haloCells * config.components);
  return { ...base, size,
    pack(state: AcousticState) {
      const data = new Float32Array(size);
      for (let j = 0; j < values; j++) data.set([state.p[j]!, state.vx[j]!, state.vy[j]!, state.px[j]!], 4 * j);
      for (let c = 0; c < config.components; c++) for (let i = 0; i < cells; i++) {
        const h = base.haloIndex(i); if (h >= 0) data[4 * values + c * haloCells + h] = state.py[c * cells + i]!;
      }
      return data;
    },
    unpack(data: Float32Array, initial: AcousticState): AcousticState {
      if (data.length !== size) throw new Error('Invalid packed GPU state size.');
      const state = { p: new Float32Array(values), vx: new Float32Array(values), vy: new Float32Array(values), px: initial.px.slice(), py: initial.py.slice() };
      for (let j = 0; j < values; j++) { state.p[j] = data[j * 4]!; state.vx[j] = data[j * 4 + 1]!; state.vy[j] = data[j * 4 + 2]!; }
      for (let c = 0; c < config.components; c++) for (let i = 0; i < cells; i++) {
        const h = base.haloIndex(i); if (h < 0 || (config.haloLoss ?? 120) === 0) continue;
        state.px[c * cells + i] = data[(c * cells + i) * 4 + 3]!; state.py[c * cells + i] = data[4 * values + c * haloCells + h]!;
      }
      return state;
    } };
}

/** Four RGBA targets carry all fifteen floats at one spatial pixel. RGB lanes
 * hold independent source classes; pressure/velocity alpha carries halo px. */
export function vectorTextureLayout(config: AcousticConfig, textureHeight = config.height) {
  if (config.components !== 3 || textureHeight < config.height) throw new Error('Invalid vector texture layout.');
  const cells = config.width * config.height, planeSize = config.width * textureHeight * 4, base = gpuLayout(config);
  return {
    pack(state: AcousticState) {
      const planes = Array.from({ length: 4 }, () => new Float32Array(planeSize));
      for (let i = 0; i < cells; i++) for (let c = 0; c < 3; c++) {
        const j = c * cells + i;
        planes[0]![i * 4 + c] = state.p[j]!; planes[1]![i * 4 + c] = state.vx[j]!; planes[2]![i * 4 + c] = state.vy[j]!;
        planes[c]![i * 4 + 3] = state.px[j]!; planes[3]![i * 4 + c] = state.py[j]!;
      }
      return planes;
    },
    unpack(planes: Float32Array[], initial: AcousticState): AcousticState {
      if (planes.length !== 4 || planes.some((plane) => plane.length < cells * 4)) throw new Error('Truncated vector texture state.');
      const state = { p: new Float32Array(cells * 3), vx: new Float32Array(cells * 3), vy: new Float32Array(cells * 3), px: initial.px.slice(), py: initial.py.slice() };
      for (let i = 0; i < cells; i++) for (let c = 0; c < 3; c++) {
        const j = c * cells + i;
        state.p[j] = planes[0]![i * 4 + c]!; state.vx[j] = planes[1]![i * 4 + c]!; state.vy[j] = planes[2]![i * 4 + c]!;
        if (base.haloIndex(i) >= 0 && (config.haloLoss ?? 120) > 0) { state.px[j] = planes[c]![i * 4 + 3]!; state.py[j] = planes[3]![i * 4 + c]!; }
      }
      return state;
    },
  };
}

/** Unused fourth lanes in interior p/v texels hold the halo's second split.
 * No physical cell or pressure component is removed. */
export function compactHaloLayout(config: AcousticConfig) {
  const { width: w, height: h, halo = 0 } = config, layout = gpuLayout(config);
  const interiorWidth = w - 2 * halo, interiorCells = interiorWidth * (h - 2 * halo);
  const enabled = layout.haloCells <= interiorCells && (config.haloLoss ?? 120) > 0;
  const proxy = (haloIndex: number) => (halo + Math.floor(haloIndex / interiorWidth)) * w + halo + haloIndex % interiorWidth;
  const cell = (index: number) => {
    if (index < halo * w) return index;
    const middle = (h - 2 * halo) * 2 * halo, offset = index - halo * w;
    if (offset >= middle) return (h - halo) * w + offset - middle;
    const side = offset % (2 * halo);
    return (halo + Math.floor(offset / (2 * halo))) * w + (side < halo ? side : w - 2 * halo + side);
  };
  return { enabled, haloCells: layout.haloCells, haloIndex: layout.haloIndex, proxy, cell };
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
  const fastIndices = indices.slice();
  for (let y = 1; y < config.height - 1; y++) for (let x = 1; x < config.width - 1; x++) {
    const i = y * config.width + x;
    if (!table.split[i] && !table.solid[i] && table.ap[i] === 1 && table.bp[i] === COURANT
      && table.ax[i] === 1 && table.bx[i] === COURANT && table.ay[i] === 1 && table.by[i] === COURANT
      && table.ax[i - 1] === 1 && table.bx[i - 1] === COURANT && table.ay[i - config.width] === 1 && table.by[i - config.width] === COURANT) fastIndices[i] = indices[i]! | 0x80000000;
  }
  const temporalIndices = fastIndices.slice();
  for (let y = 2; y < config.height - 2; y++) for (let x = 2; x < config.width - 2; x++) {
    const i = y * config.width + x;
    if ([i, i - 1, i + 1, i - config.width, i + config.width].every((j) => fastIndices[j]! >= 0x80000000)) temporalIndices[i] = temporalIndices[i]! | 0x40000000;
  }
  return { indices, fastIndices, temporalIndices, data: new Float32Array(rows) };
}

/** Per-cell ordered chains preserve separately rounded additions, even for coincident sources. */
export interface SourceWorkspace { heads: Uint32Array<ArrayBuffer>; tails: Uint32Array<ArrayBuffer>; active: number[] }
export function gpuSources(config: AcousticConfig, materials: Uint8Array, steps: readonly (readonly SourceIncrement[])[], reuse?: SourceWorkspace) {
  const count = steps.reduce((sum, s) => sum + s.length, 0);
  if (count > 2048 || steps.length < 1 || steps.length > 14) throw new Error('Invalid GPU source batch size.');
  for (const sources of steps) for (const source of sources) if (!Number.isInteger(source.cell) || source.cell < 0 || source.cell >= materials.length || materials[source.cell] === 1
    || !Number.isInteger(source.component) || source.component < 0 || source.component >= config.components || !Number.isFinite(Math.fround(source.value))) throw new Error('Invalid GPU pressure source.');
  const workspace = reuse ?? { heads: new Uint32Array(materials.length), tails: new Uint32Array(materials.length), active: [] };
  if (workspace.heads.length !== materials.length || workspace.tails.length !== materials.length) throw new Error('Invalid source workspace.');
  const { heads, tails } = workspace, previous = new Map(workspace.active.map((cell) => [cell, heads[cell]!]));
  for (const cell of workspace.active) { heads[cell] = 0; tails[cell] = 0; }
  workspace.active = [];
  const words = new Uint32Array((count + 1) * 4), floats = new Float32Array(words.buffer);
  let entry = 1;
  steps.forEach((sources, step) => { for (const source of sources) {
    const cell = source.cell;
    if (tails[cell]) words[tails[cell]! * 4] = entry; else { heads[cell] = entry; workspace.active.push(cell); }
    tails[cell] = entry;
    words[entry * 4 + 1] = step; words[entry * 4 + 2] = source.component; floats[entry * 4 + 3] = source.value;
    entry++;
  } });
  const updates = [...new Set([...previous.keys(), ...workspace.active])].filter((cell) => (previous.get(cell) ?? 0) !== heads[cell]).map((cell) => ({ cell, head: heads[cell]! }));
  return { heads, words, updates, workspace };
}

/** Reconstruct the reference's Float32 sum-then-bilinear sample from actual
 * GPU-recorded corner pressures at every substep; never interpolate in time. */
export function gatherSensorCorners(rgba: Float32Array, steps: number, components: 1 | 3, sensors: readonly SensorPoint[], lanes: 1 | 4 = 4, timeline?: readonly (readonly SensorPoint[])[], component?: number) {
  if (rgba.length < steps * sensors.length * components * 4 * lanes) throw new Error('Truncated GPU sensor corner history.');
  if (component !== undefined && (!Number.isInteger(component) || component < 0 || component >= components)) throw new Error('Invalid sensor component.');
  const f = Math.fround, pressure = new Float32Array(steps * sensors.length);
  for (let step = 0; step < steps; step++) for (let s = 0; s < sensors.length; s++) {
    const point = timeline?.[step]?.[s] ?? sensors[s]!, corner = new Float32Array(4);
    for (let c = component ?? 0; c < (component === undefined ? components : component + 1); c++) for (let k = 0; k < 4; k++) {
      const value = rgba[(((step * sensors.length + s) * components + c) * 4 + k) * lanes]!;
      if (!Number.isFinite(value)) throw new Error('Nonfinite GPU sensor corner.'); corner[k] = f(corner[k]! + value);
    }
    const x = f(point.x - Math.floor(point.x)), y = f(point.y - Math.floor(point.y));
    const top = f(corner[0]! + f(x * f(corner[1]! - corner[0]!))), bottom = f(corner[2]! + f(x * f(corner[3]! - corner[2]!)));
    pressure[step * sensors.length + s] = f(top + f(y * f(bottom - top)));
  }
  return pressure;
}

/** Decode already-read GPU history; no extra stencil, pass or readback. */
export function gatherSensorAttribution(data: Float32Array, steps: number, components: 1 | 3, sensors: readonly SensorPoint[], lanes: 1 | 4, timeline?: readonly (readonly SensorPoint[])[]) {
  const pressure = new Float32Array(steps * sensors.length * components);
  for (let c = 0; c < components; c++) {
    const values = gatherSensorCorners(data, steps, components, sensors, lanes, timeline, c);
    values.forEach((value, index) => { pressure[index * components + c] = value; });
  }
  return { components, pressure };
}
