import type { AcousticConfig } from '../config';
import { COURANT } from '../config';
import { compactHaloLayout } from './layout';

export const acousticVertex = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.0-1.0,0.0,1.0);}`;

/** The second level substitutes the first exact update into the stencil. No
 * timestep is skipped: sources and sensor samples exist at both intermediate times. */
export function acousticFragment(config: AcousticConfig, steps: 1 | 2, compactRequested = false, skipAir = false, scalar = false, separateProxy = false, proxyOnly = false, lean = false) {
  const { width, height, components } = config;
  const compact = compactHaloLayout(config), halo = config.halo ?? 0;
  compact.enabled &&= compactRequested;
  const level = (n: number) => n === 2 ? `
Cell cell2(int i,int c){
 vec4 k=coefficient(i,0),kp=coefficient(i,1),kt=coefficient(i,2);
 Cell a=cell1(i,c),r=cell1(right(i),c),d=cell1(down(i),c);
 Cell result=Cell(0.0,k.y==0.0?0.0:k.x*a.vx-k.y*(r.p-a.p),k.w==0.0?0.0:k.z*a.vy-k.w*(d.p-a.p),a.px,a.py);
 if(kt.w!=0.0)return Cell(0.0,0.0,0.0,0.0,0.0);
 float left=0.0,up=0.0;
 int li=${config.boundary === 'periodic' ? 'i%W>0?i-1:i+W-1' : 'max(0,i-1)'},ui=${config.boundary === 'periodic' ? 'i>=W?i-W:i+N-W' : 'max(0,i-W)'};
 if(${config.boundary === 'periodic' ? 'true' : 'i%W>0'}){vec4 kl=coefficient(li,0);Cell l=cell1(li,c);if(kl.y!=0.0)left=kl.x*l.vx-kl.y*(a.p-l.p);}
 if(${config.boundary === 'periodic' ? 'true' : 'i>=W'}){vec4 ku=coefficient(ui,0);Cell u=cell1(ui,c);if(ku.w!=0.0)up=ku.z*u.vy-ku.w*(a.p-u.p);}
 float dx=result.vx-left,dy=result.vy-up;
 if(kt.z!=0.0){result.px=kp.z*a.px-kp.w*dx;result.py=kt.x*a.py-kt.y*dy;result.p=result.px+result.py;}
 else result.p=kp.x*a.p-kp.y*(dx+dy);
 return inject(result,i,c,kt.z!=0.0,step+1);
}
` : `
float vx${n}(int i,int c){vec4 k=coefficient(i,0);if(k.y==0.0)return 0.0;
 Cell a=cell${n - 1}(i,c); Cell b=cell${n - 1}(right(i),c);return k.x*a.vx-k.y*(b.p-a.p);}
float vy${n}(int i,int c){vec4 k=coefficient(i,0);if(k.w==0.0)return 0.0;
 Cell a=cell${n - 1}(i,c); Cell b=cell${n - 1}(down(i),c);return k.z*a.vy-k.w*(b.p-a.p);}
Cell cell${n}(int i,int c){
 ${n === 1 ? `if((texelFetch(indices,ivec2(i%W,i/W),0).r&0x80000000u)!=0u){
 ${lean ? `ivec2 q=ivec2(c*W+i%W,i/W);vec4 a=texelFetch(state,q,0),l=texelFetch(state,q-ivec2(1,0),0),u=texelFetch(state,q-ivec2(0,1),0);
 float x=a.y-L*(texelFetch(state,q+ivec2(1,0),0).x-a.x),y=a.z-L*(texelFetch(state,q+ivec2(0,1),0).x-a.x);
 float left=l.y-L*(a.x-l.x),up=u.z-L*(a.x-u.x);
 return inject(Cell(a.x-L*((x-left)+(y-up)),x,y,0.0,0.0),i,c,false,step);` : `Cell a=cell0(i,c);float x=a.vx-L*(cell0(i+1,c).p-a.p),y=a.vy-L*(cell0(i+W,c).p-a.p);
 float left=cell0(i-1,c).vx-L*(a.p-cell0(i-1,c).p),up=cell0(i-W,c).vy-L*(a.p-cell0(i-W,c).p);
 return inject(Cell(a.p-L*((x-left)+(y-up)),x,y,a.px,a.py),i,c,false,step);`}
 }` : ''}
 vec4 kp=coefficient(i,1),kt=coefficient(i,2);
 Cell result=Cell(0.0,vx${n}(i,c),vy${n}(i,c),0.0,0.0); if(kt.w!=0.0)return result;
 Cell old=cell${n - 1}(i,c);float left=0.0,up=0.0;
 if(i%W>0)left=vx${n}(i-1,c);${config.boundary === 'periodic' ? `else left=vx${n}(i+W-1,c);` : ''}
 if(i>=W)up=vy${n}(i-W,c);${config.boundary === 'periodic' ? `else up=vy${n}(i+N-W,c);` : ''}
 float dx=result.vx-left,dy=result.vy-up;
 if(kt.z!=0.0){result.px=kp.z*old.px-kp.w*dx;result.py=kt.x*old.py-kt.y*dy;result.p=result.px+result.py;}
 else {result.p=kp.x*old.p-kp.y*(dx+dy);result.px=old.px;result.py=old.py;}
 return inject(result,i,c,kt.z!=0.0,step+${n - 1});
}
`;
  let code = `#version 300 es
precision highp float;precision highp int;precision highp usampler2D;
const int W=${width},H=${height},C=${components},N=${width * height},TW=${width * components};
const float L=${COURANT.toExponential(9)};
const int HALO=${halo},HC=${compact.haloCells},IW=${width - 2 * halo};
uniform sampler2D state,splitY,coefficients;
uniform usampler2D indices,heads,sources;
uniform int step,sensorCount;uniform vec2 sensors[32];
layout(location=0)out vec4 nextState;layout(location=1)out float nextY;
struct Cell{float p;float vx;float vy;float px;float py;};
vec4 coefficient(int i,int lane){int index=int(texelFetch(indices,ivec2(i%W,i/W),0).r&0x3fffffffu)*3+lane;return texelFetch(coefficients,ivec2(index%256,index/256),0);}
Cell inject(Cell result,int i,int c,bool split,int time){uint s=texelFetch(heads,ivec2(i%W,i/W),0).r;
 while(s!=0u){uvec4 source=texelFetch(sources,ivec2(int(s)%256,int(s)/256),0);
  if(source.y==uint(time) && source.z==uint(c)){float value=uintBitsToFloat(source.w);
   if(split){float halfValue=value*0.5;result.px+=halfValue;result.py+=halfValue;result.p=result.px+result.py;}else result.p+=value;
  }s=source.x;
 }return result;
}
int right(int i){return ${config.boundary === 'periodic' ? 'i%W==W-1?i+1-W:i+1' : 'min(i+1,N-1)'};}
int down(int i){return ${config.boundary === 'periodic' ? '(i+W)%N' : 'min(i+W,N-1)'};}
int haloIndex(int i){int x=i%W,y=i/W;if(y<HALO)return y*W+x;if(y>=H-HALO)return HALO*W+(H-2*HALO)*2*HALO+(y-H+HALO)*W+x;
 if(x<HALO)return HALO*W+(y-HALO)*2*HALO+x;if(x>=W-HALO)return HALO*W+(y-HALO)*2*HALO+HALO+x-W+HALO;return -1;}
int haloCell(int index){if(index<HALO*W)return index;int middle=(H-2*HALO)*2*HALO,offset=index-HALO*W;
 if(offset>=middle)return (H-HALO)*W+offset-middle;int side=offset%max(1,2*HALO);return (HALO+offset/max(1,2*HALO))*W+(side<HALO?side:W-2*HALO+side);}
Cell cell0(int i,int c){ivec2 xy=ivec2(c*W+i%W,i/W);vec4 value=texelFetch(state,xy,0);
 ${compact.enabled ? `int h=haloIndex(i);float py=0.0;if(h>=0)py=texelFetch(state,ivec2(c*W+HALO+h%IW,HALO+h/IW),0).w;
 return Cell(value.x,value.y,value.z,h>=0?value.w:0.0,py);` : `bool split=${(config.haloLoss ?? 120) > 0 ? 'haloIndex(i)>=0' : 'false'};
 return Cell(value.x,value.y,value.z,split?value.w:0.0,split?texelFetch(splitY,xy,0).r:0.0);`}
}
${level(1)}
${steps === 2 ? level(2) : ''}
void main(){ivec2 xy=ivec2(gl_FragCoord.xy);
 if(xy.y>=H){
  int slot=(xy.y-H)*TW+xy.x;int time=slot/max(1,sensorCount*C*4),sensor=(slot/max(1,C*4))%max(1,sensorCount);
  int component=(slot/4)%C,corner=slot%4;
  ivec2 point=clamp(ivec2(sensors[sensor+16*clamp(time-step,0,1)])+ivec2(corner%2,corner/2),ivec2(0),ivec2(W-1,H-1));int i=point.y*W+point.x;
  nextState=texelFetch(state,xy,0);nextY=0.0;
  if(sensorCount>0 && time==step)nextState=vec4(cell1(i,component).p,0.0,0.0,0.0);
  ${steps === 2 ? 'if(sensorCount>0 && time==step+1)nextState=vec4(cell2(i,component).p,0.0,0.0,0.0);' : ''}
  return;
 }
 int c=xy.x/W,i=xy.y*W+xy.x%W;
 ${skipAir ? `if((texelFetch(indices,ivec2(i%W,i/W),0).r&${steps === 1 ? '0x80000000u' : '0x40000000u'})!=0u)discard;` : ''}
 Cell result=cell${steps}(i,c);
 nextState=vec4(result.p,result.vx,result.vy,result.px);nextY=result.py;
 ${compact.enabled && !separateProxy ? `if(haloIndex(i)<0){int proxy=(xy.y-HALO)*IW+xy.x%W-HALO;nextState.w=0.0;if(proxy>=0 && proxy<HC)nextState.w=cell${steps}(haloCell(proxy),c).py;}` : ''}
}`;
  if (proxyOnly) {
    code = code.slice(0, code.indexOf('void main(){')) + `void main(){ivec2 xy=ivec2(gl_FragCoord.xy);int c=xy.x/W,index=(xy.y-HALO)*IW+xy.x%W-HALO;
    nextState=vec4(0.0,0.0,0.0,cell${steps}(haloCell(index),c).py);nextY=0.0;}`;
  }
  if (scalar) {
    code = code.replace('uniform sampler2D state,splitY,coefficients;', 'uniform sampler2D state,velocityX,velocityY,splitY,coefficients;');
    code = code.replace('layout(location=0)out vec4 nextState;layout(location=1)out float nextY;', 'vec4 nextState;float nextY;layout(location=0)out float outP;layout(location=1)out float outX;layout(location=2)out float outY;layout(location=3)out vec2 outSplit;');
    code = code.replace('vec4 value=texelFetch(state,xy,0);', 'vec4 value=vec4(texelFetch(state,xy,0).r,texelFetch(velocityX,xy,0).r,texelFetch(velocityY,xy,0).r,0.0);');
    code = code.replace('return Cell(value.x,value.y,value.z,split?value.w:0.0,split?texelFetch(splitY,xy,0).r:0.0);', 'vec2 aux=split?texelFetch(splitY,xy,0).rg:vec2(0.0);return Cell(value.x,value.y,value.z,aux.x,aux.y);');
    code = code.replace('void main(){', 'void evaluate(){');
    code += '\nvoid main(){evaluate();outP=nextState.x;outX=nextState.y;outY=nextState.z;outSplit=vec2(nextState.w,nextY);}';
  }
  return code;
}
