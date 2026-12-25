#include <develop>
uniform float uTrace;
uniform float uStep;
varying vec4 charts;
varying vec3 bary;
varying vec3 site;
varying vec3 joinData;
void main(){
  vec4 uv=charts/joinData.z;
  float h=clamp(joinData.x/joinData.z,0.,1.);
  float distanceGap=joinData.y/joinData.z;
  // A nearer surface should remain solid as the rooms meet. Reserve
  // equal weights for the shared geometry, without a moving screen mask.
  float joint=4.*h*(1.-h);
  h=clamp(h+.18*joint*clamp(distanceGap,-1.,1.),0.,1.);
  vec3 a=vec3(0.),b=vec3(0.);
  if(h<1.)a=develop(uA,uv.xy,uIris.x);
  if(h>0.)b=develop(uB,uv.zw,uIris.y);
  vec3 color=mix(a,b,h);
  float grey=dot(color,vec3(.29,.59,.12));
  vec3 n=normalize(cross(dFdx(site),dFdy(site)));
  float ridge=1.-abs(dot(n,normalize(-site)));
  float sun=abs(dot(n,normalize(vec3(-.41,.87,.32))));
  vec3 dist=bary/max(fwidth(bary),vec3(.000001));
  float line=1.-smoothstep(.05,1.07,min(dist.x,min(dist.y,dist.z)));
  float weight=smoothstep(.17,.47,uStep)*smoothstep(.83,.53,uStep);
  float ink=.012+.89*grey+.016*sun+.014*ridge;
  ink+=line*(.011+.047*ridge+.027*sun)*(.61+joint);
  vec3 chalk=vec3(ink);
  gl_FragColor=vec4(mix(color,mix(vec3(grey),chalk,weight),uTrace),1.);
}
