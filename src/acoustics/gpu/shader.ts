import { COURANT } from '../config';
import type { AcousticConfig } from '../config';
import { gpuLayout } from './layout';

/** One dispatch evaluates the original two-pass dependency stencil, including
 * every source and every substep sensor; halo memory is stored only in the halo. */
export function acousticShader(config: AcousticConfig, workgroupRows: 1 | 2 | 4 = 4, packed = false) {
  const { width: w, height: h, components: c, halo = 0 } = config;
  const layout = gpuLayout(config);
  let code = `
const W:u32=${w}u; const H:u32=${h}u; const C:u32=${c}u;
const L:f32=${COURANT.toExponential(9)};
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
 let k=coeff[indices[i]&0x7fffffffu].face; if(k.y==0.0){return 0.0;}
 let difference=old[c*N+right(i)]-old[c*N+i];
 let damped=k.x*old[V+c*N+i]; let gradient=k.y*difference; return damped-gradient;
}
fn vy(i:u32,c:u32)->f32 {
 let k=coeff[indices[i]&0x7fffffffu].face; if(k.w==0.0){return 0.0;}
 let difference=old[c*N+down(i)]-old[c*N+i];
 let damped=k.z*old[2u*V+c*N+i]; let gradient=k.w*difference; return damped-gradient;
}
fn update(i:u32,c:u32)->Cell {
 if((indices[i]&0x80000000u)!=0u){
  let j=c*N+i;let p=old[j];
  let x=old[V+j]-L*(old[j+1u]-p);let y=old[2u*V+j]-L*(old[j+W]-p);
  let left=old[V+j-1u]-L*(p-old[j-1u]);let up=old[2u*V+j-W]-L*(p-old[j-W]);
  return inject(Cell(p-L*((x-left)+(y-up)),x,y,0.0,0.0),i,c,false);
 }
 let k=coeff[indices[i]&0x7fffffffu]; var result=Cell(0.0,vx(i,c),vy(i,c),0.0,0.0);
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
 return inject(result,i,c,k.tail.z!=0.0);
}
fn inject(value:Cell,i:u32,c:u32,split:bool)->Cell {
 var result=value;var s=heads[i];
 loop { if(s==0u){break;} let source=sources[s];
  if(source.y==params.step && source.z==c){let value=bitcast<f32>(source.w);
   if(split){let half=value*0.5; result.px+=half;result.py+=half;result.p=result.px+result.py;}
   else{result.p+=value;}
  } s=source.x;
 }
 return result;
}
@compute @workgroup_size(64,${workgroupRows})
fn main(@builtin(global_invocation_id) id:vec3u){
 if(id.x>=W*C){return;}
 if(id.y<H){
 let c=id.x/W;let i=id.y*W+id.x%W;let j=c*N+i;
 let result=update(i,c);next[j]=result.p;next[V+j]=result.vx;next[2u*V+j]=result.vy;
 if((indices[i]&0x80000000u)==0u && coeff[indices[i]&0x7fffffffu].tail.z!=0.0){let a=3u*V+c*HC+haloIndex(i);next[a]=result.px;next[a+C*HC]=result.py;}
 }
 let slot=id.y*W*C+id.x;
 if(slot<params.sensors*C*4u){
  let sensor=slot/(C*4u);let c=(slot/4u)%C;let corner=slot%4u;
  let position=min(vec2u(sensors[params.step*params.sensors+sensor])+vec2u(corner%2u,corner/2u),vec2u(W-1u,H-1u));
  history[params.step*params.sensors*C*4u+slot]=update(position.y*W+position.x,c).p;
 }
}
`;
  if (packed) {
    code = code.replace('struct Coeff {', `struct PackedState { pv:array<vec4f,${layout.values}>, py:array<f32> }\nstruct Coeff {`)
      .replace('old:array<f32>', 'old:PackedState').replace('next:array<f32>', 'next:PackedState');
    code = code.replace(/old\[([^\]]+)\]/g, (_, address: string) => {
      if (address === 'a') return 'old.pv[c*N+i].w';
      if (address === 'a+C*HC') return 'old.py[c*HC+haloIndex(i)]';
      if (address.startsWith('2u*V+')) return `old.pv[${address.slice(5)}].z`;
      if (address.startsWith('V+')) return `old.pv[${address.slice(2)}].y`;
      return `old.pv[${address}].x`;
    });
    code = code.replace('next[j]=result.p;next[V+j]=result.vx;next[2u*V+j]=result.vy;', 'next.pv[j]=vec4f(result.p,result.vx,result.vy,result.px);');
    code = code.replace('next[a]=result.px;next[a+C*HC]=result.py;', 'next.py[c*HC+haloIndex(i)]=result.py;');
  }
  return code;
}
