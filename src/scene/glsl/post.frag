uniform sampler2D uSource;
uniform sampler2D uDepth;
uniform sampler2D uMist;
uniform sampler2D uGlow;
uniform vec2 uSize;
uniform vec2 uFocus;
uniform float uTime;
uniform float uLight;
uniform float uRatio;
uniform float uPortrait;
uniform float uText;
uniform vec4 uMotion;
uniform vec4 uEvening;
varying vec2 coord;
float grain(vec2 uv) {
  vec3 h=fract(vec3(uv.xyx)*.1031);
  h+=dot(h,h.yzx+33.33);
  return fract((h.x+h.y)*h.z);
}
float depth(vec2 uv) {
  const float near=.12, far=110.;
  float d=texture2D(uDepth,uv).x;
  return near*far/(far+(near-far)*d);
}
void main(){
  vec2 texel=1./uSize;
  vec2 uv=coord;
  vec4 c=texture2D(uSource,uv);
  float z=depth(uv);
  float leaf=uMotion.z*(1.-uEvening.x);
  float coc=clamp((abs(1.-uFocus.x/max(z,.1))-.087)*uFocus.y,0.,18.);
  coc*=.24+.76*uLight;
  // Depth-aware gathering keeps foreground details sharp against the hills.
  vec3 film=c.rgb;
  float occ=0.,silhouette=0.;
  float sum=1.;
  vec2 stepSize=uRatio*texel;
  float seed=grain(gl_FragCoord.xy);
  vec2 dir=vec2(cos(seed*6.28),sin(seed*6.28));
  mat2 turn=mat2(-.73737,.67549,-.67549,-.73737);
  for(int i=0;i<20;i++) {
    dir=turn*dir;
    float frac=(float(i)+.5)/20.;
    if(coc>.5) {
      vec2 sampleUV=uv+stepSize*dir*sqrt(frac)*coc;
      float d=depth(sampleUV);
      vec4 other=texture2D(uSource,sampleUV);
      float w=smoothstep(-1.,.0,d-z+.34)*(1.+other.a*other.a*3.8);
      film+=other.rgb*w;
      sum+=w;
    }
    if(i<8) {
      float d=depth(uv+stepSize*dir*(1.3+frac*27.));
      float delta=z-d;
      occ+=smoothstep(.018,.12,delta)*(1.-smoothstep(.17,.61,delta));
    }
  }
  if(uLight<1.) {
    vec2 off=stepSize*.88;
    float right=depth(uv+vec2(off.x,0.));
    float left=depth(uv-vec2(off.x,0.));
    float up=depth(uv+vec2(0.,off.y));
    float down=depth(uv-vec2(0.,off.y));
    float contrast=max(max(up,down),max(right,left))-z;
    silhouette=smoothstep(.0014,.016,contrast/max(.1,z));
  }
  film/=sum;
  film*=1.-occ*.053;
  float outline=min(c.a*3.,1.)*(.97-.86*smoothstep(7.8,14.,z));
  film+=vec3(.782,.822,.846)*silhouette*(1.-uLight)*outline;
  vec2 mistSpan=texel*3.15;
  vec4 mist=.36*texture2D(uMist,uv);
  mist+=.16*(texture2D(uMist,uv+mistSpan)+texture2D(uMist,uv-mistSpan));
  mistSpan.x*=-1.;
  mist+=.16*(texture2D(uMist,uv+mistSpan)+texture2D(uMist,uv-mistSpan));
  film=film*(1.-mist.a*.87)+mist.rgb;
  film+=texture2D(uGlow,uv).rgb*(.36+.26*leaf);
  float shadow=1.-smoothstep(.221,.639,uv.x);
  if(uPortrait>.5) shadow=1.-smoothstep(.20,.482,uv.y);
  float falloff=length((uv-vec2(mix(.615,.5,uPortrait),mix(.51,.61,uPortrait)))*vec2(1.02,1.12));
  float vignette=smoothstep(.25,.865,falloff);
  film*=1.-.48*vignette;
  film=mix(film,vec3(.038,.043,.05),shadow*mix(.169,.772,uText));
  float shade=smoothstep(.7,1.03,abs(uv.y-.5)*2.);
  film*=1.-shade*.47;
  float corner=smoothstep(.264,.5,abs(uv.x-.5))*smoothstep(.32,.5,abs(uv.y-.5));
  film*=1.-corner*.48;
  if(uPortrait>.5)film*=1.-(.12+.34*uText)*(1.-smoothstep(.214,.476,uv.y));
  film=pow(max(film,vec3(.0)),vec3(.955))*1.055-.014;
  // A soft shoulder preserves the colour of the brightest fibres and moss.
  vec3 hot=max(film-.815,vec3(.0));
  film=min(film,vec3(.815))+.205*(1.-exp(-hot*4.878));
  float grit=grain(gl_FragCoord.xy+.127*floor(uTime*9.));
  film+=(grit-.5)*.023;
  gl_FragColor=vec4(film,1.);
}
