// Illuminate a single set of opaque moving surfaces. In the colour phase
// the current garden can supply pigment for its own vertices. The moving
// phase is a separate program with no input for a rendered garden.
uniform sampler2D uSurface;
uniform sampler2D uRelief;
uniform bool uGrid;
#ifndef PIGMENT
  uniform vec2 uTexel;
  uniform bool uLow;
#else
  uniform float uTrace;
#endif
varying vec2 coord;

float rangeAt(vec2 uv) {
  float z=texture2D(uRelief,uv).r;
  return .005/(1.-z+.00003125*z);
}
void main(){
  vec2 uv=coord;
  vec4 form=texture2D(uSurface,uv);
  float z=rangeAt(uv);
  float dust=.0;
  float light=.0;
  float ridge=.0;
  float twig=1.-smoothstep(.12,.18,form.a);
  float paper=smoothstep(.7,.8,form.a);
  float wood=smoothstep(.5,.6,form.a)-paper;
  float blade=smoothstep(.3,.39,form.a)-wood-paper;
  // Rotated radial taps pick up contacts around joinery and veins without
  // blurring thin branches into the distant hillside.
  vec2 v=vec2(.967,.256);
  mat2 turn=mat2(-.73737,.67549,-.67549,-.73737);
  for(int i=0;i<12;i++){
    if(uLow&&i>=6)break;
    float r=float(i)/(uLow?5.:11.);
    float px=.92+8.7*r*r;
    vec2 delta=v*px*uTexel;
    float q=rangeAt(uv+delta)/z;
    float d=(q-1.)/px;
    dust+=smoothstep(.013,.16,-d);
    light+=smoothstep(.02,.26,d);
    ridge=max(ridge,smoothstep(.023,.22,d)*max(0.,1.-r*1.5));
    v=turn*v;
  }
  light/=uLow?6.:12.;
  dust/=uLow?6.:12.;
  float edge=pow(form.b,2.);
  float depth=1.-smoothstep(1.5,6.,z);
  float ink=.018+.293*form.r+.082*edge;
  // Light falls across the surfaces, leaving unlit planes in graphite.
  float zenith=length((uv-vec2(.414,.77))*vec2(1.52,1.08));
  float beam=exp(-6.8*zenith*zenith);
  ink+=.023*beam+.21*beam*form.r;
  ink+=blade*(.256*form.r-.052);
  ink+=paper*(.125+.244*form.r);
  if(uGrid)ink+=pow(form.g,1.20)*(.372+.072*paper-.15*wood);
  else ink+=.21*form.r+.041*edge;
  ink*=1.-.87*dust;
  ink+=(.172*light+.285*ridge+.13*pow(light,2.))*(1.-blade*(.47-.36*beam)-twig*.82);
  float fog=.038+.05*uv.y+.164*beam;
  ink=mix(fog,ink,depth);
  ink*=1.-.48*smoothstep(.28,.72,length(uv-.5));
  #ifdef PIGMENT
    // At rest both the albedo and the surface refer to this same camera.
    vec3 paint=develop(uMaterial,uv,uIris);
    float albedo=dot(paint,vec3(.298,.58,.122));
    float chroma=1.-smoothstep(.0,.77,uTrace);
    float value=albedo+(ink-albedo)*smoothstep(.13,1.,uTrace);
    gl_FragColor=vec4(vec3(value)+chroma*(paint-vec3(albedo)),1.);
  #else
    gl_FragColor=vec4(vec3(ink),1.);
  #endif
}
