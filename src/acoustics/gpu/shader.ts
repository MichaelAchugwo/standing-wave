import type { AcousticConfig } from '../config';
import { gpuLayout } from './layout';

/** One dispatch evaluates the original two-pass dependency stencil, including
 * every source and every substep sensor; halo memory is stored only in the halo. */
export function acousticShader(config: AcousticConfig) {
  const { width: w, height: h, components: c, halo = 0 } = config;
  const layout = gpuLayout(config);
  return `
const W:u32=${w}u; const H:u32=${h}u; const C:u32=${c}u;
const N:u32=${layout.cells}u; const V:u32=${layout.values}u; const HC:u32=${layout.haloCells}u; const HALO:u32=${halo}u;
struct Coeff { face:vec4f, pressure:vec4f, tail:vec4f }
struct Params { step:u32, sensors:u32 }
struct Cell { p:f32, vx:f32, vy:f32, px:f32, py:f32 }
@group(0) @binding(0) var<storage,read> old:array<f32>;
@group(0) @binding(1) var<storage,read_write> next:array<f32>;
@group(0) @binding(2) var<storage,read> coeff:array<Coeff>;
@group(0) @binding(3) var<storage,read> indices:array<u32>;
@group(0) @binding(4) var<storage,read> heads:array<u32>;
@group(0) @binding(5) var<storage,read> sources:array<vec4u>;
@group(0) @binding(6) var<storage,read> sensors:array<vec2f>;
@group(0) @binding(7) var<storage,read_write> history:array<f32>;
@group(0) @binding(8) var<uniform> params:Params;
fn haloIndex(i:u32)->u32 {
 let x=i%W; let y=i/W;
 if(y<HALO){return y*W+x;}
 if(y>=H-HALO){return HALO*W+(H-2u*HALO)*2u*HALO+(y-H+HALO)*W+x;}
 if(x<HALO){return HALO*W+(y-HALO)*2u*HALO+x;}
 return HALO*W+(y-HALO)*2u*HALO+HALO+x-W+HALO;
}
fn right(i:u32)->u32 { ${config.boundary === 'periodic' ? 'return select(i+1u,i+1u-W,i%W==W-1u);' : 'return min(i+1u,N-1u);'} }
fn down(i:u32)->u32 { ${config.boundary === 'periodic' ? 'return (i+W)%N;' : 'return min(i+W,N-1u);'} }
fn vx(i:u32,c:u32)->f32 {
 let k=coeff[indices[i]].face; if(k.y==0.0){return 0.0;}
 let difference=old[c*N+right(i)]-old[c*N+i];
 let damped=k.x*old[V+c*N+i]; let gradient=k.y*difference; return damped-gradient;
}
fn vy(i:u32,c:u32)->f32 {
 let k=coeff[indices[i]].face; if(k.w==0.0){return 0.0;}
 let difference=old[c*N+down(i)]-old[c*N+i];
 let damped=k.z*old[2u*V+c*N+i]; let gradient=k.w*difference; return damped-gradient;
}
fn update(i:u32,c:u32)->Cell {
 let k=coeff[indices[i]]; var result=Cell(0.0,vx(i,c),vy(i,c),0.0,0.0);
 if(k.tail.w!=0.0){return result;}
 var left=0.0; var up=0.0;
 if(i%W>0u){left=vx(i-1u,c);} ${config.boundary === 'periodic' ? 'else{left=vx(i+W-1u,c);}' : ''}
 if(i>=W){up=vy(i-W,c);} ${config.boundary === 'periodic' ? 'else{up=vy(i+N-W,c);}' : ''}
 let dx=result.vx-left; let dy=result.vy-up;
 if(k.tail.z!=0.0){
  let a=3u*V+c*HC+haloIndex(i);
  result.px=k.pressure.z*old[a]-k.pressure.w*dx;
  result.py=k.tail.x*old[a+C*HC]-k.tail.y*dy;
  result.p=result.px+result.py;
 }else{result.p=k.pressure.x*old[c*N+i]-k.pressure.y*(dx+dy);}
 var s=heads[i];
 loop { if(s==0u){break;} let source=sources[s];
  if(source.y==params.step && source.z==c){let value=bitcast<f32>(source.w);
   if(k.tail.z!=0.0){let half=value*0.5; result.px+=half;result.py+=half;result.p=result.px+result.py;}
   else{result.p+=value;}
  } s=source.x;
 }
 return result;
}
fn total(i:u32)->f32 { var p=0.0;for(var c=0u;c<C;c++){p+=update(i,c).p;}return p; }
fn sample(position:vec2f)->f32 {
 let x=u32(position.x);let y=u32(position.y);let xx=min(x+1u,W-1u);let yy=min(y+1u,H-1u);
 let a=total(y*W+x);let b=total(y*W+xx);let d=total(yy*W+x);let e=total(yy*W+xx);
 let top=a+(position.x-f32(x))*(b-a);let bottom=d+(position.x-f32(x))*(e-d);
 return top+(position.y-f32(y))*(bottom-top);
}
@compute @workgroup_size(64,4)
fn main(@builtin(global_invocation_id) id:vec3u){
 if(id.x>=W*C || id.y>=H){return;}
 let c=id.x/W;let i=id.y*W+id.x%W;let j=c*N+i;
 let result=update(i,c);next[j]=result.p;next[V+j]=result.vx;next[2u*V+j]=result.vy;
 if(coeff[indices[i]].tail.z!=0.0){let a=3u*V+c*HC+haloIndex(i);next[a]=result.px;next[a+C*HC]=result.py;}
 if(id.y==0u && id.x<params.sensors){history[params.step*params.sensors+id.x]=sample(sensors[id.x]);}
}
`;
}
