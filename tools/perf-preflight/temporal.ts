import type { FieldConfig } from './types';

/** Two exact staggered updates; shared halos never cross source-component planes. */
export function temporalWebGPU(config: FieldConfig): string {
  const tile = config.kernel === 'temporal-packed' ? 16 : 8;
  const stride = tile + 4;
  const inner = tile + 2;
  const threads = tile * tile;
  return `
const WIDTH: i32 = ${config.width};
const HEIGHT: i32 = ${config.height};
const STRIDE: u32 = ${config.width * config.components}u;
const LAMBDA: f32 = ${Math.fround(config.lambda).toExponential(9)};
@group(0) @binding(0) var<storage, read> p: array<f32>;
@group(0) @binding(1) var<storage, read> vx: array<f32>;
@group(0) @binding(2) var<storage, read> vy: array<f32>;
@group(0) @binding(3) var<storage, read_write> nextVx: array<f32>;
@group(0) @binding(4) var<storage, read_write> nextVy: array<f32>;
@group(0) @binding(5) var<storage, read_write> nextP: array<f32>;
var<workgroup> old: array<vec3f, ${stride * stride}>;
var<workgroup> first: array<vec3f, ${stride * stride}>;
fn valid(at: vec2i) -> bool { return at.x >= 0 && at.x < WIDTH && at.y >= 0 && at.y < HEIGHT; }
fn advance(c: vec3f, l: vec3f, r: vec3f, u: vec3f, d: vec3f, at: vec2i) -> vec3f {
  var right = 0.0; var down = 0.0; var left = 0.0; var up = 0.0;
  if (at.x + 1 < WIDTH) { right = c.y - LAMBDA * (r.x - c.x); }
  if (at.y + 1 < HEIGHT) { down = c.z - LAMBDA * (d.x - c.x); }
  if (at.x > 0) { left = l.y - LAMBDA * (c.x - l.x); }
  if (at.y > 0) { up = u.z - LAMBDA * (c.x - u.x); }
  return vec3f(c.x - LAMBDA * ((right - left) + (down - up)), right, down);
}
@compute @workgroup_size(${tile}, ${tile})
fn main(@builtin(workgroup_id) group: vec3u, @builtin(local_invocation_id) local: vec3u) {
  let lane = local.y * ${tile}u + local.x;
  let base = vec2i(group.xy * ${tile}u);
  for (var j = lane; j < ${stride * stride}u; j += ${threads}u) {
    let at = base + vec2i(i32(j % ${stride}u), i32(j / ${stride}u)) - vec2i(2);
    var value = vec3f(0.0);
    if (valid(at)) {
      let i = u32(at.y) * STRIDE + group.z * u32(WIDTH) + u32(at.x);
      value = vec3f(p[i], vx[i], vy[i]);
    }
    old[j] = value;
  }
  workgroupBarrier();
  for (var j = lane; j < ${inner * inner}u; j += ${threads}u) {
    let tile = vec2u(j % ${inner}u + 1u, j / ${inner}u + 1u);
    let i = tile.y * ${stride}u + tile.x;
    let at = base + vec2i(tile) - vec2i(2);
    var value = vec3f(0.0);
    if (valid(at)) { value = advance(old[i], old[i - 1u], old[i + 1u], old[i - ${stride}u], old[i + ${stride}u], at); }
    first[i] = value;
  }
  workgroupBarrier();
  let at = base + vec2i(local.xy);
  if (valid(at)) {
    let i = (local.y + 2u) * ${stride}u + local.x + 2u;
    let value = advance(first[i], first[i - 1u], first[i + 1u], first[i - ${stride}u], first[i + ${stride}u], at);
    let destination = u32(at.y) * STRIDE + group.z * u32(WIDTH) + u32(at.x);
    nextP[destination] = value.x; nextVx[destination] = value.y; nextVy[destination] = value.z;
  }
}`;
}

/** WebGL has no workgroup storage: recompute the first-step halo from cached texture reads. */
export const temporalWebGL = `
vec3 firstStep(ivec2 at) {
  int x = at.x % gridSize.x;
  float center = texelFetch(pressure, at, 0).r;
  float right = x + 1 < gridSize.x
    ? texelFetch(velocityX, at, 0).r - lambda * (texelFetch(pressure, at + ivec2(1, 0), 0).r - center) : 0.0;
  float down = at.y + 1 < gridSize.y
    ? texelFetch(velocityY, at, 0).r - lambda * (texelFetch(pressure, at + ivec2(0, 1), 0).r - center) : 0.0;
  float left = x > 0
    ? texelFetch(velocityX, at - ivec2(1, 0), 0).r - lambda * (center - texelFetch(pressure, at - ivec2(1, 0), 0).r) : 0.0;
  float up = at.y > 0
    ? texelFetch(velocityY, at - ivec2(0, 1), 0).r - lambda * (center - texelFetch(pressure, at - ivec2(0, 1), 0).r) : 0.0;
  return vec3(center - lambda * ((right - left) + (down - up)), right, down);
}
layout(location=0) out float nextX;
layout(location=1) out float nextY;
layout(location=2) out float nextPressure;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  int x = at.x % gridSize.x;
  vec3 center = firstStep(at);
  float right = x + 1 < gridSize.x ? center.y - lambda * (firstStep(at + ivec2(1, 0)).x - center.x) : 0.0;
  float down = at.y + 1 < gridSize.y ? center.z - lambda * (firstStep(at + ivec2(0, 1)).x - center.x) : 0.0;
  vec3 leftState = x > 0 ? firstStep(at - ivec2(1, 0)) : vec3(0.0);
  vec3 upState = at.y > 0 ? firstStep(at - ivec2(0, 1)) : vec3(0.0);
  float left = x > 0 ? leftState.y - lambda * (center.x - leftState.x) : 0.0;
  float up = at.y > 0 ? upState.z - lambda * (center.x - upState.x) : 0.0;
  nextX = right; nextY = down;
  nextPressure = center.x - lambda * ((right - left) + (down - up));
}`;

export const temporalPackedWebGL = `
vec3 firstStep(ivec2 at) {
  int x = at.x % gridSize.x;
  vec3 center = texelFetch(pressure, at, 0).xyz;
  float right = x + 1 < gridSize.x
    ? center.y - lambda * (texelFetch(pressure, at + ivec2(1, 0), 0).x - center.x) : 0.0;
  float down = at.y + 1 < gridSize.y
    ? center.z - lambda * (texelFetch(pressure, at + ivec2(0, 1), 0).x - center.x) : 0.0;
  vec3 leftState = x > 0 ? texelFetch(pressure, at - ivec2(1, 0), 0).xyz : vec3(0.0);
  vec3 upState = at.y > 0 ? texelFetch(pressure, at - ivec2(0, 1), 0).xyz : vec3(0.0);
  float left = x > 0 ? leftState.y - lambda * (center.x - leftState.x) : 0.0;
  float up = at.y > 0 ? upState.z - lambda * (center.x - upState.x) : 0.0;
  return vec3(center.x - lambda * ((right - left) + (down - up)), right, down);
}
layout(location=0) out vec4 nextState;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  int x = at.x % gridSize.x;
  vec3 center = firstStep(at);
  float right = x + 1 < gridSize.x ? center.y - lambda * (firstStep(at + ivec2(1, 0)).x - center.x) : 0.0;
  float down = at.y + 1 < gridSize.y ? center.z - lambda * (firstStep(at + ivec2(0, 1)).x - center.x) : 0.0;
  vec3 leftState = x > 0 ? firstStep(at - ivec2(1, 0)) : vec3(0.0);
  vec3 upState = at.y > 0 ? firstStep(at - ivec2(0, 1)) : vec3(0.0);
  float left = x > 0 ? leftState.y - lambda * (center.x - leftState.x) : 0.0;
  float up = at.y > 0 ? upState.z - lambda * (center.x - upState.x) : 0.0;
  nextState = vec4(center.x - lambda * ((right - left) + (down - up)), right, down, 0.0);
}`;

export const packedWebGL = temporalPackedWebGL.slice(0, temporalPackedWebGL.indexOf('layout(location=0)')) + `
layout(location=0) out vec4 nextState;
void main() { nextState = vec4(firstStep(ivec2(gl_FragCoord.xy)), 0.0); }
`;
