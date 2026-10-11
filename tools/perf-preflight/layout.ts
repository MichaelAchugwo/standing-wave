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

/** One p/vx/vy/zero vector per physical component cell, in horizontal component planes. */
export function packStateVectors(config: FieldConfig, state: FieldState): Float32Array {
  const planes = packScalarPlanes(config, state);
  const output = new Float32Array(planes.p.length * 4);
  for (let i = 0; i < planes.p.length; i++) {
    output[i * 4] = planes.p[i]!; output[i * 4 + 1] = planes.vx[i]!; output[i * 4 + 2] = planes.vy[i]!;
  }
  return output;
}

export function unpackStateVectors(config: FieldConfig, packed: Float32Array): FieldState {
  const count = config.width * config.height * config.components;
  if (packed.length !== count * 4) throw new Error('Invalid vector-state layout length.');
  const planes = { p: new Float32Array(count), vx: new Float32Array(count), vy: new Float32Array(count) };
  for (let i = 0; i < count; i++) {
    planes.p[i] = packed[i * 4]!; planes.vx[i] = packed[i * 4 + 1]!; planes.vy[i] = packed[i * 4 + 2]!;
  }
  return unpackScalarPlanes(config, planes);
}
