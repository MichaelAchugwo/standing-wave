import { COURANT } from '../config';
import type { AcousticConfig } from '../config';

/** Used only where the complete one/two-step dependency stencil has the exact
 * air coefficients. Sources still execute at both original substeps. */
export function airFragment(config: AcousticConfig, steps: 1 | 2, regions = false, scalar = false, sourceFree = false) {
  let code = `#version 300 es
precision highp float;precision highp int;precision highp usampler2D;
const int W=${config.width},H=${config.height},C=${config.components};const float L=${COURANT.toExponential(9)};
uniform sampler2D state;uniform usampler2D indices,heads,sources;uniform int step;
layout(location=0)out vec4 nextState;
vec3 old(int i,int c){return texelFetch(state,ivec2(c*W+i%W,i/W),0).xyz;}
float inject(float p,int i,int c,int time){uint s=texelFetch(heads,ivec2(i%W,i/W),0).r;
 while(s!=0u){uvec4 source=texelFetch(sources,ivec2(int(s)%256,int(s)/256),0);
 if(source.y==uint(time) && source.z==uint(c))p+=uintBitsToFloat(source.w);s=source.x;}return p;}
vec3 first(int i,int c){vec3 a=old(i,c),r=old(i+1,c),d=old(i+W,c),l=old(i-1,c),u=old(i-W,c);
 float x=a.y-L*(r.x-a.x),y=a.z-L*(d.x-a.x),left=l.y-L*(a.x-l.x),up=u.z-L*(a.x-u.x);
 return vec3(inject(a.x-L*((x-left)+(y-up)),i,c,step),x,y);}
${steps === 2 ? `vec3 second(int i,int c){vec3 a=first(i,c),r=first(i+1,c),d=first(i+W,c),l=first(i-1,c),u=first(i-W,c);
float x=a.y-L*(r.x-a.x),y=a.z-L*(d.x-a.x),left=l.y-L*(a.x-l.x),up=u.z-L*(a.x-u.x);
return vec3(inject(a.x-L*((x-left)+(y-up)),i,c,step+1),x,y);}` : ''}
void main(){ivec2 xy=ivec2(gl_FragCoord.xy);if(xy.y>=H)discard;int c=xy.x/W,i=xy.y*W+xy.x%W;
 ${regions ? '' : `if((texelFetch(indices,ivec2(i%W,i/W),0).r&${steps === 1 ? '0x80000000u' : '0x40000000u'})==0u)discard;`}
 nextState=vec4(${steps === 1 ? 'first' : 'second'}(i,c),0.0);
}`;
  if (scalar) {
    code = code.replace('uniform sampler2D state;', 'uniform sampler2D state,velocityX,velocityY;');
    code = code.replace('layout(location=0)out vec4 nextState;', 'vec4 nextState;layout(location=0)out float outP;layout(location=1)out float outX;layout(location=2)out float outY;');
    code = code.replace('return texelFetch(state,ivec2(c*W+i%W,i/W),0).xyz;', 'ivec2 xy=ivec2(c*W+i%W,i/W);return vec3(texelFetch(state,xy,0).r,texelFetch(velocityX,xy,0).r,texelFetch(velocityY,xy,0).r);');
    code = code.replace('void main(){', 'void evaluate(){');
    code += '\nvoid main(){evaluate();outP=nextState.x;outX=nextState.y;outY=nextState.z;}';
  }
  if (sourceFree) code = code.replace(/float inject\([\s\S]*?\}return p;\}/, 'float inject(float p,int i,int c,int time){return p;}');
  return code;
}
