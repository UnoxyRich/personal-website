uniform float uAmount;
uniform vec4 uScan;
uniform vec2 uPixel;
#include <trace>
void main() {
  vec3 ink=vec3(.795,.878,.961);
  float weight=uAmount*.45;
  if(uScan.w>0.){
    float gap=progress(uPixel*gl_FragCoord.xy,uScan.xy,nearness(uScan.w),uScan.z);
    float line=1.-smoothstep(.025,.151,abs(gap));
    float peak=1.-smoothstep(0.,.029,abs(gap));
    ink=mix(ink,vec3(1.,.725,.482),smoothstep(-.1,.1,gap));
    weight=max(weight,.255*line+.178*peak);
  }
  gl_FragColor=vec4(ink,weight);
}
