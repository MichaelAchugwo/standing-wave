/** Rendering-only energy persistence. Never feeds back into acoustic state. */
export const revealDecay = Math.exp(-1 / (60 * 0.4));
export const revealGl = (w: number, h: number, c: number, vector: boolean) => `#version 300 es
precision highp float;precision highp int;
uniform sampler2D field,previous;out vec4 color;
float pressure(ivec2 p,int c){p=clamp(p,ivec2(0),ivec2(${w - 1},${h - 1}));return abs(${vector ? 'texelFetch(field,p,0)[c]' : `texelFetch(field,p+ivec2(c*${w},0),0).r`});}
void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec3 energy=vec3(0.0);
for(int c=0;c<${c};c++){float v=pressure(p,c);v=max(v,pressure(p+ivec2(1,0),c));v=max(v,pressure(p-ivec2(1,0),c));v=max(v,pressure(p+ivec2(0,1),c));v=max(v,pressure(p-ivec2(0,1),c));energy[c]=min(1.0,v*45.0);}
color=vec4(max(energy,texelFetch(previous,p,0).rgb*${revealDecay}),1.0);}`;
export const revealPresentGl = (w: number, h: number) => `#version 300 es
precision highp float;precision highp int;
uniform sampler2D field;uniform vec2 size;out vec4 color;
void main(){ivec2 p=ivec2(min(gl_FragCoord.xy/size*vec2(${w}.0,${h}.0),vec2(${w - 1}.0,${h - 1}.0)));
p.y=${h - 1}-p.y;
vec3 e=texelFetch(field,p,0).rgb;vec3 light=e.x*vec3(0.4,0.9,1.0)+e.y*vec3(1.0,0.3,0.2)+e.z*vec3(1.0,0.7,0.3);color=vec4(light,1.0);}`;

export function createGpuReveal(device: GPUDevice, states: readonly GPUBuffer[], w: number, h: number, components: number, packed: boolean, format: GPUTextureFormat) {
  const vertex = `@vertex fn vertex(@builtin(vertex_index) i:u32)->@builtin(position) vec4f {let p=vec2f(f32((i<<1u)&2u),f32(i&2u));return vec4f(p*2.0-1.0,0.0,1.0);}`;
  const textures = [0, 1].map(() => device.createTexture({ size: [w, h], format: 'rgba16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT }));
  const glow = device.createShaderModule({ code: `${vertex}
@group(0) @binding(0) var<storage,read> field:array<f32>;
@group(0) @binding(1) var previous:texture_2d<f32>;
fn pressure(point:vec2i,c:u32)->f32 {let p=vec2u(clamp(point,vec2i(0),vec2i(${w - 1},${h - 1})));return abs(field[${packed ? '4u*' : ''}(c*${w * h}u+p.y*${w}u+p.x)]);}
@fragment fn fragment(@builtin(position) position:vec4f)->@location(0) vec4f {
let p=vec2i(position.xy);var energy=vec3f(0.0);
for(var c=0u;c<${components}u;c++){var v=pressure(p,c);v=max(v,pressure(p+vec2i(1,0),c));v=max(v,pressure(p-vec2i(1,0),c));v=max(v,pressure(p+vec2i(0,1),c));v=max(v,pressure(p-vec2i(0,1),c));energy[c]=min(1.0,v*45.0);}
return vec4f(max(energy,textureLoad(previous,p,0).rgb*${revealDecay}),1.0);}` });
  const pipeline = device.createRenderPipeline({ layout: 'auto', vertex: { module: glow, entryPoint: 'vertex' }, fragment: { module: glow, entryPoint: 'fragment', targets: [{ format: 'rgba16float' }] } });
  const groups = states.flatMap((buffer) => textures.map((texture) => device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer } }, { binding: 1, resource: texture.createView() }] })));
  const display = device.createShaderModule({ code: `struct V{@builtin(position) p:vec4f,@location(0) uv:vec2f}
@vertex fn vertex(@builtin(vertex_index) i:u32)->V{let p=vec2f(f32((i<<1u)&2u),f32(i&2u));return V(vec4f(p*2.0-1.0,0.0,1.0),vec2f(p.x,1.0-p.y));}
@group(0) @binding(0) var light:texture_2d<f32>;
@fragment fn fragment(v:V)->@location(0) vec4f{let p=vec2i(clamp(v.uv*vec2f(${w}.0,${h}.0),vec2f(0.0),vec2f(${w - 1}.0,${h - 1}.0)));let e=textureLoad(light,p,0).rgb;return vec4f(e.x*vec3f(0.4,0.9,1.0)+e.y*vec3f(1.0,0.3,0.2)+e.z*vec3f(1.0,0.7,0.3),1.0);}` });
  const displayPipeline = device.createRenderPipeline({ layout: 'auto', vertex: { module: display, entryPoint: 'vertex' }, fragment: { module: display, entryPoint: 'fragment', targets: [{ format }] } });
  const displayGroups = textures.map((texture) => device.createBindGroup({ layout: displayPipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: texture.createView() }] }));
  return { textures, pipeline, groups, side: 0, displayPipeline, displayGroups };
}
