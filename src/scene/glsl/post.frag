uniform sampler2D uSource;
uniform sampler2D uGlow;
uniform sampler2D uDepth;
uniform vec2 uSize;
uniform float uRatio;
uniform float uLight;
uniform float uTime;
uniform float uText;
uniform float uPortrait;
uniform float uArrival;
uniform float uMacro;
uniform bool uLow;
uniform bool uIsolate;
varying vec2 coord;
#include <waterline>
float grain(vec2 uv){
  vec3 q=fract(vec3(uv.xyx)*.1031);
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float depth(vec2 uv){
  return 1.6/(80.-79.98*texture2D(uDepth,uv).x);
}
void main(){
  vec2 uv=coord;
  vec2 texel=uRatio/uSize;
  vec4 c=texture2D(uSource,uv);
  if(uIsolate && c.a<.001){
    gl_FragColor=vec4(0.);
    return;
  }
  float seed=grain(gl_FragCoord.xy);
  float z=depth(uv);
  float occ=.0;
  vec3 rgb=c.rgb;
  float blur=mix(.22,2.05+5.*uMacro,uArrival)*(.65+.35*uLight);
  float sum=1.;
  float silhouette=.0;
  vec2 axis=vec2(cos(seed*6.283),sin(seed*6.283));
  mat2 turn=mat2(-.73737,.67549,-.67549,-.73737);
  int n=uLow?6:16;
  for(int i=0;i<16;i++){
    if(i>=n)break;
    float r=sqrt((float(i)+.5)/float(n));
    axis=turn*axis;
    if(c.a<.12){
      vec2 st=uv+texel*blur*r*axis;
      vec4 q=texture2D(uSource,st);
      float amount=1.-smoothstep(.08,.22,q.a);
      rgb+=q.rgb*amount;
      sum+=amount;
    } else if(i<8){
      float hit=depth(uv+texel*axis*(1.8+r*9.8));
      float delta=z-hit;
      occ+=smoothstep(.002,.015,delta)*(1.-smoothstep(.015,.06,delta));
      float edge=depth(uv+texel*axis*.93)-z;
      silhouette=max(silhouette,smoothstep(.004,.018,edge));
    }
  }
  rgb/=sum;
  rgb*=1.-.044*occ;
  rgb+=vec3(.71,.833,.916)*silhouette*(1.-uLight);
  rgb+=texture2D(uGlow,uv).rgb*.36;
  float edge=length((uv-vec2(mix(.536,.5,uPortrait),mix(.5,.61,uPortrait)))*vec2(1.,1.14));
  rgb*=1.-mix(.06,.52,uArrival)*smoothstep(.257,.808,edge);
  float shadow=max(1.-smoothstep(.244,.448,uv.x),smoothstep(.638,.819,uv.x));
  if(uPortrait>.5)shadow=max(1.-smoothstep(.424,.576,uv.y),.66*smoothstep(.195,.442,abs(uv.x-.5)));
  rgb=mix(rgb,vec3(.022,.024,.034),shadow*(.12*uArrival+.75*uText)*(1.-smoothstep(.075,.25,c.a)));
  // Keep the light visible through the washi but shade behind navigation.
  rgb*=1.-.69*uMacro*(1.-uPortrait)*(1.-smoothstep(.074,.213,uv.y));
  rgb*=1.-mix(.05,.61,uArrival)*smoothstep(.704,1.,abs(uv.y-.5)*2.);
  vec3 hot=max(rgb-.824,vec3(.0));
  rgb=min(rgb,vec3(.824))+.186*(1.-exp(-hot*5.376));
  rgb+=(grain(gl_FragCoord.xy+floor(uTime*12.)*.13)-.5)*.019;
  if(uName>0.)rgb=lettering(rgb,uv);
  gl_FragColor=vec4(rgb,uIsolate?smoothstep(.003,.299,c.a):1.);
}
