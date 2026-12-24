attribute vec3 destination;
uniform mat4 uLeft;
uniform mat4 uRight;
uniform vec2 uScale;
uniform float uStep;
varying vec2 sourceUv;
varying vec2 targetUv;
varying vec2 grid;
varying float blend;
varying vec3 positionEye;
void main(){
  vec4 start=uLeft*vec4(position,1.);
  vec4 end=uRight*vec4(destination,1.);
  vec3 a=start.xyw*uScale.x;
  vec3 b=end.xyw*uScale.y;
  sourceUv=.5+.5*a.xy/a.z;
  targetUv=.5+.5*b.xy/b.z;
  grid=uv;
  // Each ring reaches the new surface a little later than the ring above.
  float s=smoothstep(.13,.85,uStep+.105*(uv.y-.5));
  blend=s;
  vec3 p=mix(a,b,s);
  float turn=sin(s*3.14159265)*.057;
  p.y+=turn*.51;
  p.z-=turn*.67;
  positionEye=p;
  gl_Position=vec4(p.xy,p.z*1.0002-.020002,p.z);
}
