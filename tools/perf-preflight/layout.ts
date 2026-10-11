import type { FieldConfig, FieldState } from './types';

/** Three horizontal scalar planes; only storage changes, never physical coordinates. */
export function packScalarPlanes(config: FieldConfig, state: FieldState): FieldState {
  const { width, height, components } = config;
  const lanes = components === 1 ? 1 : 4;
  const pack = (input: Float32Array) => {
    if (input.length !== width * height * lanes) throw new Error('Invalid source layout length.');
    const output = new Float32Array(width * height * components);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) for (let k = 0; k < components; k++) {
      output[y * width * components + k * width + x] = input[(y * width + x) * lanes + k]!;
    }
    return output;
  };
  return { p: pack(state.p), vx: pack(state.vx), vy: pack(state.vy) };
}

export function unpackScalarPlanes(config: FieldConfig, state: FieldState): FieldState {
  const { width, height, components } = config;
  const lanes = components === 1 ? 1 : 4;
  const unpack = (input: Float32Array) => {
    if (input.length !== width * height * components) throw new Error('Invalid packed layout length.');
    const output = new Float32Array(width * height * lanes);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) for (let k = 0; k < components; k++) {
      output[(y * width + x) * lanes + k] = input[y * width * components + k * width + x]!;
    }
    return output;
  };
  return { p: unpack(state.p), vx: unpack(state.vx), vy: unpack(state.vy) };
}
