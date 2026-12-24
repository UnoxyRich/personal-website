uniform sampler2D uSource;
uniform vec2 uStep;
varying vec2 coord;
void main(){
  vec3 glow=vec3(0.);
  for(int i=-6;i<=6;i++) {
    float t=float(i);
    vec4 s=texture2D(uSource,coord+uStep*t);
    float w=exp(-t*t*.084);
    glow+=s.rgb*w*s.a;
  }
  gl_FragColor=vec4(glow*.166,1.);
}
