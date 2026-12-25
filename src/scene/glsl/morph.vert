attribute vec3 destination;
uniform mat4 uLeft;
uniform mat4 uRight;
uniform vec2 uScale;
uniform vec4 uLensA;
uniform vec4 uLensB;
uniform float uStep;
uniform float uPair;
varying vec2 sourceUv;
varying vec2 targetUv;
varying vec2 grid;
varying float blend;
varying vec3 positionEye;

void main(){
  // Both cameras frame their respective pivots at the same point. Divide
  // by focus distance, not by vertex depth. This keeps the 3D relief until
  // after the vertices move and lets the GPU perform one perspective divide.
  vec3 a=(uLeft*vec4(position,1.)).xyw*uScale.x;
  vec3 b=(uRight*vec4(destination,1.)).xyw*uScale.y;
  // The other camera need not be rendered until its surface contributes.
  if(uStep<=.18)b=a;
  if(uStep>=.82)a=b;
  sourceUv=.5+.5*a.xy/a.z;
  targetUv=.5+.5*b.xy/b.z;
  grid=uv;
  float local=uv.y>1.5?uv.y-2.:uv.y;
  float s=clamp((uStep-.189)/.622,0.,1.);
  float bell=s*(1.-s)*4.;
  s+=bell*(.073*(local-.5)+.019*sin(uv.x*6.2831853+uPair));
  s=s*s*(3.-2.*s);
  blend=s;
  vec3 p=mix(a,b,s);
  // Keep the silhouette full as a tall frame opens into a broad one.
  float reach=4.*s*(1.-s);
  p.z*=1.-.083*reach;
  p.y+=reach*.032;
  // Reconstruct eye-space lengths. Clip-space normals would give flat
  // facets and stretch the reflections with the window aspect ratio.
  vec4 lens=mix(uLensA,uLensB,s);
  positionEye=vec3(p.xy*lens.xy+p.z*lens.zw,-p.z);
  gl_Position=vec4(p.xy,p.z*1.0002-.020002,p.z);
}
