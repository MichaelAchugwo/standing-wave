import type { AcousticConfig } from '../config';

export const acousticVertex = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.0-1.0,0.0,1.0);}`;

/** The second level substitutes the first exact update into the stencil. No
 * timestep is skipped: sources and sensor samples exist at both intermediate times. */
export function acousticFragment(config: AcousticConfig, steps: 1 | 2) {
  const { width, height, components } = config;
  const level = (n: number) => `
float vx${n}(int i,int c){vec4 k=coefficient(i,0);if(k.y==0.0)return 0.0;
 Cell a=cell${n - 1}(i,c); Cell b=cell${n - 1}(right(i),c);return k.x*a.vx-k.y*(b.p-a.p);}
float vy${n}(int i,int c){vec4 k=coefficient(i,0);if(k.w==0.0)return 0.0;
 Cell a=cell${n - 1}(i,c); Cell b=cell${n - 1}(down(i),c);return k.z*a.vy-k.w*(b.p-a.p);}
Cell cell${n}(int i,int c){
 vec4 kp=coefficient(i,1),kt=coefficient(i,2);
 Cell result=Cell(0.0,vx${n}(i,c),vy${n}(i,c),0.0,0.0); if(kt.w!=0.0)return result;
 Cell old=cell${n - 1}(i,c);float left=0.0,up=0.0;
 if(i%W>0)left=vx${n}(i-1,c);${config.boundary === 'periodic' ? `else left=vx${n}(i+W-1,c);` : ''}
 if(i>=W)up=vy${n}(i-W,c);${config.boundary === 'periodic' ? `else up=vy${n}(i+N-W,c);` : ''}
 float dx=result.vx-left,dy=result.vy-up;
 if(kt.z!=0.0){result.px=kp.z*old.px-kp.w*dx;result.py=kt.x*old.py-kt.y*dy;result.p=result.px+result.py;}
 else {result.p=kp.x*old.p-kp.y*(dx+dy);result.px=old.px;result.py=old.py;}
 uint s=texelFetch(heads,ivec2(i%W,i/W),0).r;
 while(s!=0u){uvec4 source=texelFetch(sources,ivec2(int(s)%256,int(s)/256),0);
  if(source.y==uint(step+${n - 1}) && source.z==uint(c)){float value=uintBitsToFloat(source.w);
   if(kt.z!=0.0){float halfValue=value*0.5;result.px+=halfValue;result.py+=halfValue;result.p=result.px+result.py;}else result.p+=value;
  }s=source.x;
 }return result;
}
float total${n}(int i){float p=0.0;for(int c=0;c<C;c++)p+=cell${n}(i,c).p;return p;}
float sample${n}(vec2 p){int x=int(p.x),y=int(p.y),xx=min(x+1,W-1),yy=min(y+1,H-1);
 float a=total${n}(y*W+x),b=total${n}(y*W+xx),d=total${n}(yy*W+x),e=total${n}(yy*W+xx);
 float top=a+(p.x-float(x))*(b-a),bottom=d+(p.x-float(x))*(e-d);return top+(p.y-float(y))*(bottom-top);
}
`;
  return `#version 300 es
precision highp float;precision highp int;precision highp usampler2D;
const int W=${width},H=${height},C=${components},N=${width * height},TW=${width * components};
uniform sampler2D state,splitY,coefficients;
uniform usampler2D indices,heads,sources;
uniform int step,sensorCount;uniform vec2 sensors[16];
layout(location=0)out vec4 nextState;layout(location=1)out float nextY;
struct Cell{float p;float vx;float vy;float px;float py;};
vec4 coefficient(int i,int lane){int index=int(texelFetch(indices,ivec2(i%W,i/W),0).r)*3+lane;return texelFetch(coefficients,ivec2(index%256,index/256),0);}
int right(int i){return ${config.boundary === 'periodic' ? 'i%W==W-1?i+1-W:i+1' : 'min(i+1,N-1)'};}
int down(int i){return ${config.boundary === 'periodic' ? '(i+W)%N' : 'min(i+W,N-1)'};}
Cell cell0(int i,int c){ivec2 xy=ivec2(c*W+i%W,i/W);vec4 value=texelFetch(state,xy,0);return Cell(value.x,value.y,value.z,value.w,texelFetch(splitY,xy,0).r);}
${level(1)}
${steps === 2 ? level(2) : ''}
void main(){ivec2 xy=ivec2(gl_FragCoord.xy);
 if(xy.y>=H){
  int slot=(xy.y-H)*TW+xy.x;int time=slot/max(1,sensorCount),sensor=slot%max(1,sensorCount);
  nextState=texelFetch(state,xy,0);nextY=0.0;
  if(sensorCount>0 && time==step)nextState=vec4(sample1(sensors[sensor]),0.0,0.0,0.0);
  ${steps === 2 ? 'if(sensorCount>0 && time==step+1)nextState=vec4(sample2(sensors[sensor]),0.0,0.0,0.0);' : ''}
  return;
 }
 int c=xy.x/W,i=xy.y*W+xy.x%W;Cell result=cell${steps}(i,c);
 nextState=vec4(result.p,result.vx,result.vy,result.px);nextY=result.py;
}`;
}
