// Integrate scattering only up to the first surface hit by this camera ray.
// The same light-space depth map that shades the geometry carves the shafts.
uniform mat4 uRay;
uniform mat4 uGardenInverse;
uniform mat4 uShadowMatrix;
uniform sampler2D uShadow;
uniform sampler2D uDepth;
uniform vec3 uOrigin;
uniform vec3 uMoon;
uniform vec3 uWarm;
uniform float uTime;
uniform float uLight;
uniform vec4 uMotion;
uniform vec4 uEvening;
varying vec2 coord;
float hash(vec2 p) {
  vec3 q=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
  q+=dot(q,q.yzx+19.19);
  return fract((q.x+q.y)*q.z);
}
float mistNoise(vec3 p) {
  vec3 a=floor(p);
  vec3 b=fract(p);
  b=b*b*(3.-2.*b);
  vec2 xy=a.xy+vec2(5.,17.)*a.z;
  vec2 zw=xy+vec2(5.,17.);
  float x=mix(mix(hash(xy),hash(xy+vec2(1,0)),b.x),mix(hash(xy+vec2(0,1)),hash(xy+1.),b.x),b.y);
  float y=mix(mix(hash(zw),hash(zw+vec2(1,0)),b.x),mix(hash(zw+vec2(0,1)),hash(zw+1.),b.x),b.y);
  return mix(x,y,b.z);
}
float lit(vec3 x) {
  vec3 p=(uShadowMatrix*vec4(x,1.)).xyz*.5+.5;
  if(min(p.x,p.y)<0.||max(p.x,p.y)>1.)return .32;
  return smoothstep(-.002,.0,texture2D(uShadow,p.xy).x-p.z+.001);
}
void main() {
  float z=texture2D(uDepth,coord).x;
  float reach=13.2/(110.-109.88*z);
  vec3 ray=(uRay*vec4(coord*2.-1.,0.,1.)).xyz-uOrigin*(uRay*vec4(coord*2.-1.,0.,1.)).w;
  vec3 view=normalize(ray);
  float towardMoon=max(.0,dot(normalize(uMoon-uOrigin),view));
  float garden=uEvening.x;
  float valley=uMotion.x*(1.-uMotion.y);
  float night=uEvening.y;
  float jit=hash(gl_FragCoord.xy);
  float sun=pow(towardMoon,62.);
  vec3 cool=vec3(.32,.469,.68)+.22*sun;
  vec3 amber=vec3(1.,.486,.181);
  float bright=(1.-uMotion.x)*(1.-garden);
  float moving=uTime*.062;
  float through=1.;
  vec3 radiance=vec3(0.);
  const int N=34;
  float stride=min(24.,reach)/float(N);
  for(int i=0;i<N;i++) {
    float t=stride*(float(i)+jit);
    vec3 p=uOrigin+ray*t;
    vec3 turbulent=p*vec3(.36,1.62,.41)+vec3(moving,.0,.0);
    float f=mistNoise(turbulent);
    f=.57*f+.29*mistNoise(turbulent*2.56+vec3(-2.*moving,12.,18.))+.14*mistNoise(turbulent*5.16);
    float band=exp(-.74*abs(p.y+1.28+.048*(t-8.)));
    float thickness=smoothstep(.28,.76,f)*band;
    float dist=smoothstep(4.,11.,t);
    float shaft=lit(p);
    float halo=length(p-uWarm);
    float nearSource=exp(-halo*2.8)*bright+exp(-halo*4.77)*garden;
    float beam=exp(-.76*abs(p.x+.66*p.y+.97))*exp(-.82*abs(p.z+.48*p.y+.44));
    float q=.006+(.019+.145*valley+.061*garden)*dist*thickness;
    float smoke=q*stride;
    vec3 albedo=cool*(.4+.48*shaft+.34*sun);
    albedo*=1.-.39*garden-.27*night;
    vec3 shafts=cool*beam*shaft*(.043+.046*garden)*(.46+f)*(1.-.36*night);
    vec3 fire=amber*nearSource*(.168+.19*garden+.15*night);
    if(garden>.0){
      vec3 v=(uGardenInverse*vec4(p,1.)).xyz;
      vec2 uv=v.xz+vec2(.615,.435)*(v.y-1.15)+vec2(.29,-.11);
      float a=dot(uv,uv);
      float mainBeam=exp(-3.7*a)*.324+exp(-25.*a)*.635;
      mainBeam+=exp(-242.*(uv.x+.206)*(uv.x+.206)-9.*uv.y*uv.y)*.211;
      float traces=exp(-2.3*dot(uv+vec2(2.1,1.95),uv+vec2(2.1,1.95)));
      float litMist=(mainBeam+traces*.153)*(.52+.48*shaft)*(.725+.52*f);
      shafts+=garden*vec3(.397,.592,.814)*litMist*smoothstep(.16,1.46,v.y);
      vec3 farLight=(v-vec3(-2.65,1.14,-3.61))*vec3(.71,1.,.48);
      vec3 splash=(v-vec3(-2.24,-.92,-.38))*vec3(.84,1.16,.967);
      fire+=garden*amber*(exp(-dot(farLight,farLight))*.049+exp(-dot(splash,splash))*.037)*(.56+.9*f);
    }
    if(garden<1.) {
      vec2 uv=p.xz+vec2(.66,.365)*p.y;
      vec2 shaftUV=uv+vec2(1.77,3.25);
      vec2 narrow=shaftUV*vec2(1.46,.84);
      float side=exp(-.86*dot(narrow,narrow));
      float rifts=exp(-6.23*dot(shaftUV-.22,shaftUV-.22));
      shafts+=(1.-garden)*vec3(.364,.568,.874)*(.002+.111*side+.116*rifts)*(.13+.87*shaft)*smoothstep(-2.2,1.96,p.y)*(.42+.97*f);
    }
    radiance+=through*(albedo*smoke+stride*(shafts+fire));
    through*=exp(-smoke);
  }
  vec3 mono=vec3(.96,.985,1.)*dot(radiance,vec3(.3,.56,.14))*.56;
  gl_FragColor=vec4(mix(mono,radiance,uLight),1.-through);
}
