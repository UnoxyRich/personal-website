uniform sampler2D uVeins;
uniform vec4 uScan;
uniform float uLight;
uniform bool uDirect;
uniform bool uLow;
varying vec2 venation;
varying vec3 site;
varying vec3 surface;
varying vec3 irradiance;
varying float seed;
varying float stem;
#include <trace>
void main(){
  vec3 ink=texture2D(uVeins,venation,-.43).rgb;
  vec3 eye=normalize(cameraPosition-site);
  vec3 N=normalize(surface);
  vec3 L=normalize(vec3(-.56,.53,-.48));
  float lit=dot(N,L);
  float facing=abs(dot(N,eye));
  float through=abs(lit)*(.68+.32*step(dot(N,eye)*lit,0.));
  float rim=pow(1.-facing,3.);
  // The original packed R/G are absorption and pigment. B is the height
  // of each ridge, used both in the glint and the diagnostic tracing.
  vec3 pigment=irradiance*vec3(.59+.53*ink.r,.53+.96*ink.g,.67+.36*ink.r);
  pigment*=vec3(1.06,.96,.96)*(.842+.166*seed+.322*through);
  pigment+=vec3(.23,.043,.012)*through*(.27+.73*stem)*irradiance.r;
  pigment+=vec3(.15,.068,.024)*ink.b*(.28+.72*irradiance.r);
  if(!uLow){
    float spec=pow(abs(dot(N,normalize(eye+vec3(-.305,.772,.28)))),24.);
    pigment+=vec3(.125,.152,.195)*(.65*spec+.34*rim)*(.73+ink.b);
  }
  float light=dot(pigment,vec3(.34,.53,.13));
  vec3 printColor=vec3(.694,.795,.921)*(.035+light*.74+.52*ink.b+.105*rim);
  gl_FragColor=vec4(mix(printColor,pigment,uLight),uDirect?1.:nearness(uScan.w));
}
