import type { AcousticConfig } from '../config';
import { COURANT } from '../config';

/** Each vec3 lane is one complete attribution field. Coefficients and ordered
 * source chains are shared across lanes; no fields, substeps or terms vanish. */
export function vectorAcousticFragment(config: AcousticConfig, steps: 1 | 2) {
  const { width: w, height: h, halo = 0 } = config;
  if (config.components !== 3) throw new Error('Vector acoustic layout requires three components.');
  const periodic = config.boundary === 'periodic';
  return `#version 300 es
precision highp float;precision highp int;precision highp usampler2D;
const int W=${w},H=${h},N=${w * h},HALO=${halo};const float L=${COURANT.toExponential(9)};
uniform sampler2D state,velocityX,velocityY,splitY,coefficients;
uniform usampler2D indices,heads,sources;uniform int step,sensorCount;uniform vec2 sensors[32];
layout(location=0)out vec4 outP;layout(location=1)out vec4 outX;layout(location=2)out vec4 outY;layout(location=3)out vec4 outAux;
struct Cell{vec3 p;vec3 vx;vec3 vy;vec3 px;vec3 py;};
vec4 coefficient(int i,int lane){int index=int(texelFetch(indices,ivec2(i%W,i/W),0).r&0x3fffffffu)*3+lane;return texelFetch(coefficients,ivec2(index%256,index/256),0);}
int right(int i){return ${periodic ? 'i%W==W-1?i+1-W:i+1' : 'min(i+1,N-1)'};}
int down(int i){return ${periodic ? '(i+W)%N' : 'min(i+W,N-1)'};}
vec3 pressure(int i){return texelFetch(state,ivec2(i%W,i/W),0).xyz;}
Cell cell0(int i){ivec2 xy=ivec2(i%W,i/W);vec4 p=texelFetch(state,xy,0),x=texelFetch(velocityX,xy,0),y=texelFetch(velocityY,xy,0);
 bool split=${(config.haloLoss ?? 120) > 0 ? '(xy.x<HALO || xy.x>=W-HALO || xy.y<HALO || xy.y>=H-HALO)' : 'false'};
 return Cell(p.xyz,x.xyz,y.xyz,split?vec3(p.w,x.w,y.w):vec3(0.0),split?texelFetch(splitY,xy,0).xyz:vec3(0.0));}
Cell inject(Cell result,int i,bool split,int time){uint s=texelFetch(heads,ivec2(i%W,i/W),0).r;
 while(s!=0u){uvec4 source=texelFetch(sources,ivec2(int(s)%256,int(s)/256),0);
  if(source.y==uint(time)){int c=int(source.z);float value=uintBitsToFloat(source.w);
   if(split){float halfValue=value*0.5;result.px[c]+=halfValue;result.py[c]+=halfValue;result.p[c]=result.px[c]+result.py[c];}else result.p[c]+=value;
  }s=source.x;
 }return result;}
vec3 vx1(int i){vec4 k=coefficient(i,0);if(k.y==0.0)return vec3(0.0);
 return k.x*texelFetch(velocityX,ivec2(i%W,i/W),0).xyz-k.y*(pressure(right(i))-pressure(i));}
vec3 vy1(int i){vec4 k=coefficient(i,0);if(k.w==0.0)return vec3(0.0);
 return k.z*texelFetch(velocityY,ivec2(i%W,i/W),0).xyz-k.w*(pressure(down(i))-pressure(i));}
Cell air1(int i){
  ivec2 xy=ivec2(i%W,i/W);vec3 p=pressure(i),x=texelFetch(velocityX,xy,0).xyz-L*(pressure(i+1)-p),y=texelFetch(velocityY,xy,0).xyz-L*(pressure(i+W)-p);
  vec3 left=texelFetch(velocityX,xy-ivec2(1,0),0).xyz-L*(p-pressure(i-1)),up=texelFetch(velocityY,xy-ivec2(0,1),0).xyz-L*(p-pressure(i-W));
  return inject(Cell(p-L*((x-left)+(y-up)),x,y,vec3(0.0),vec3(0.0)),i,false,step);
}
Cell cell1(int i){
 if((texelFetch(indices,ivec2(i%W,i/W),0).r&0x80000000u)!=0u)return air1(i);
 vec4 kp=coefficient(i,1),kt=coefficient(i,2);
 Cell result=Cell(vec3(0.0),vx1(i),vy1(i),vec3(0.0),vec3(0.0));if(kt.w!=0.0)return result;
 Cell old=cell0(i);vec3 left=vec3(0.0),up=vec3(0.0);
 if(i%W>0)left=vx1(i-1);${periodic ? 'else left=vx1(i+W-1);' : ''}
 if(i>=W)up=vy1(i-W);${periodic ? 'else up=vy1(i+N-W);' : ''}
 vec3 dx=result.vx-left,dy=result.vy-up;
 if(kt.z!=0.0){result.px=kp.z*old.px-kp.w*dx;result.py=kt.x*old.py-kt.y*dy;result.p=result.px+result.py;}
 else{result.p=kp.x*old.p-kp.y*(dx+dy);result.px=old.px;result.py=old.py;}
 return inject(result,i,kt.z!=0.0,step);
}
${steps === 2 ? `Cell cell2(int i){
 if((texelFetch(indices,ivec2(i%W,i/W),0).r&0x40000000u)!=0u){
  Cell a=air1(i),r=air1(i+1),d=air1(i+W),l=air1(i-1),u=air1(i-W);
  vec3 x=a.vx-L*(r.p-a.p),y=a.vy-L*(d.p-a.p),left=l.vx-L*(a.p-l.p),up=u.vy-L*(a.p-u.p);
  return inject(Cell(a.p-L*((x-left)+(y-up)),x,y,vec3(0.0),vec3(0.0)),i,false,step+1);
 }
 vec4 k=coefficient(i,0),kp=coefficient(i,1),kt=coefficient(i,2);
 Cell a=cell1(i),r=cell1(right(i)),d=cell1(down(i));
 Cell result=Cell(vec3(0.0),k.y==0.0?vec3(0.0):k.x*a.vx-k.y*(r.p-a.p),k.w==0.0?vec3(0.0):k.z*a.vy-k.w*(d.p-a.p),a.px,a.py);
 if(kt.w!=0.0)return Cell(vec3(0.0),vec3(0.0),vec3(0.0),vec3(0.0),vec3(0.0));
 vec3 left=vec3(0.0),up=vec3(0.0);
 int li=${periodic ? 'i%W>0?i-1:i+W-1' : 'max(0,i-1)'},ui=${periodic ? 'i>=W?i-W:i+N-W' : 'max(0,i-W)'};
 if(${periodic ? 'true' : 'i%W>0'}){vec4 kl=coefficient(li,0);Cell l=cell1(li);if(kl.y!=0.0)left=kl.x*l.vx-kl.y*(a.p-l.p);}
 if(${periodic ? 'true' : 'i>=W'}){vec4 ku=coefficient(ui,0);Cell u=cell1(ui);if(ku.w!=0.0)up=ku.z*u.vy-ku.w*(a.p-u.p);}
 vec3 dx=result.vx-left,dy=result.vy-up;
 if(kt.z!=0.0){result.px=kp.z*a.px-kp.w*dx;result.py=kt.x*a.py-kt.y*dy;result.p=result.px+result.py;}
 else result.p=kp.x*a.p-kp.y*(dx+dy);
 return inject(result,i,kt.z!=0.0,step+1);
}` : ''}
void main(){ivec2 xy=ivec2(gl_FragCoord.xy);
 if(xy.y>=H){int slot=(xy.y-H)*W+xy.x,time=slot/max(1,sensorCount*12),sensor=(slot/12)%max(1,sensorCount),component=(slot/4)%3,corner=slot%4;
  outP=texelFetch(state,xy,0);outX=vec4(0.0);outY=vec4(0.0);outAux=vec4(0.0);
  if(sensorCount==0)return;
  ivec2 point=clamp(ivec2(sensors[sensor+16*clamp(time-step,0,1)])+ivec2(corner%2,corner/2),ivec2(0),ivec2(W-1,H-1));int i=point.y*W+point.x;
  if(time==step)outP=vec4(cell1(i).p[component],0.0,0.0,0.0);
  ${steps === 2 ? 'if(time==step+1)outP=vec4(cell2(i).p[component],0.0,0.0,0.0);' : ''}
  return;
 }
 Cell result=cell${steps}(xy.y*W+xy.x);
 outP=vec4(result.p,result.px.x);outX=vec4(result.vx,result.px.y);outY=vec4(result.vy,result.px.z);outAux=vec4(result.py,0.0);
}`;
}
