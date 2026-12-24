uniform float uLight;
#ifdef NIGHTFALL
#include <nightfall>
#endif
uniform bool uDirect;
uniform bool uLow;
#ifndef OPENING
  uniform vec4 uScan;
  #include <trace>
#endif
varying vec3 lit;
varying vec3 local;
varying vec2 vein;
varying vec3 world;
varying float uid;
void main(){
  #ifdef OPENING
    if(cameraPosition.y<-.453 && world.y<-.453)discard;
  #endif
  float extent=length(fwidth(local.xy));
  float edge=1.-smoothstep(.014,.16,extent);
  float shaft=abs(vein.y);
  float lengthwise=length(local.xy);
  float center=1.-smoothstep(.003,.012+extent*.32,shaft);
  vec3 paper=lit;
  #ifdef MAPLE
    paper*=.87+.2*lengthwise;
    paper+=vec3(.041,.002,.001)*lengthwise;
  #else
    paper*=.76+.35*abs(local.y);
  #endif
  if(!uLow && edge>.02){
    float ridges=abs(fract(11.8*lengthwise-7.5*shaft+.08*sin(43.*shaft+uid))-.5);
    float veins=(1.-smoothstep(.015,.066+extent,ridges))*(1.-smoothstep(.02,.126,shaft));
    vec3 N=normalize(cross(dFdx(world),dFdy(world)));
    vec3 E=normalize(cameraPosition-world);
    float glint=pow(abs(dot(N,normalize(E+vec3(-.375,.872,.355)))),22.);
    float rim=pow(1.-abs(dot(N,E)),3.);
    paper+=edge*(vec3(.154,.088,.032)*(center+.44*veins)+vec3(.23,.27,.32)*glint+vec3(.09,.077,.044)*rim);
  }
  #ifdef NIGHTFALL
    paper+=moonbeam(world);
  #endif
  float value=dot(paper,vec3(.31,.59,.1));
  vec3 traced=vec3(.72,.806,.9)*(value*.46+.11*center*edge);
  #ifndef OPENING
    traced+=vec3(.073,.104,.128)*smoothstep(.62,.95,lengthwise);
  #endif
  float depth=0.;
  #ifndef OPENING
    depth=nearness(uScan.w);
  #endif
  gl_FragColor=vec4(mix(traced,paper,uLight),uDirect?1.:depth);
}
