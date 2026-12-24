uniform sampler2D uBackgroundA;
uniform sampler2D uBackgroundB;
uniform sampler2D uFrom;
uniform sampler2D uTo;
uniform float uStep;
uniform vec2 uSweep;
uniform bool uLamp;
uniform bool uSingle;
uniform bool uLow;
uniform vec2 uIris;
uniform vec2 uTexel;
varying vec2 coord;
#include <trace>
// CoC is evaluated in view depth relative to the point on the camera rail.
// Keep the in-focus silhouettes sharp when foliage in front goes soft.
vec3 develop(sampler2D map,vec4 center,float stop){
  float gap=max(0.,abs(center.a-.5)-.011);
  float radius=min(stop*gap,stop>.04?.015:.0028);
  float r=radius/uTexel.y;
  if(r<.38)return center.rgb;
  vec2 disc=uTexel*min(r,uLow?5.:14.);
  float phi=6.283*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  vec2 axis=vec2(sin(phi),cos(phi));
  mat2 turn=mat2(-.73737,.67549,-.67549,-.73737);
  int n=uLow?5:(r>3.?16:8);
  vec3 rgb=center.rgb;
  float total=1.;
  for(int i=0;i<16;i++){
    if(i>=n)break;
    axis=turn*axis;
    vec4 q=texture2D(map,coord+disc*axis*sqrt((float(i)+.47)/float(n)));
    float gate=1.-smoothstep(.013,.083,q.a-center.a);
    float weight=gate*(1.+smoothstep(.49,.96,max(q.r,q.b))*1.85);
    rgb+=q.rgb*weight;
    total+=weight;
  }
  return mix(center.rgb,rgb/total,smoothstep(.38,1.62,r));
}
void main(){
  vec4 a=texture2D(uBackgroundA,coord);
  if(uSingle){
    gl_FragColor=vec4(develop(uBackgroundA,a,uIris.x),1.);
    return;
  }
  vec4 b=texture2D(uBackgroundB,coord);
  vec3 color;
  if(uLamp){
    float gap=progress(coord,vec2(-.349,.128),mix(.5,b.a,.53),uStep);
    float t=smoothstep(-.137,.137,gap);
    b.rgb=develop(uBackgroundB,b,uIris.y);
    float turn=sin(3.14159265*uStep);
    color=mix(a.rgb,b.rgb,t)*(1.-.38*turn*turn);
    // The two opaque lamp objects never coexist. Between them, only
    // the connected radial mesh can light a fragment of the garden.
    vec4 old=texture2D(uFrom,coord);
    vec4 next=texture2D(uTo,coord);
    color=mix(color,old.rgb,old.a*(1.-smoothstep(.014,.208,uStep)));
    color=mix(color,next.rgb,next.a*smoothstep(.789,.985,uStep));
  }else{
    // Closer objects occlude the far bank. Move the hand-off through
    // the volumes, using the eye depth from both live cameras.
    float gap=progress(coord,uSweep,.5*(a.a+b.a),uStep);
    float trace=1.-smoothstep(.026,.164,abs(gap));
    float t=smoothstep(-.045,.045,gap);
    // Load the second circle of confusion only within the narrow join.
    if(t<1.)a.rgb=develop(uBackgroundA,a,uIris.x);
    if(t>0.)b.rgb=develop(uBackgroundB,b,uIris.y);
    color=mix(a.rgb,b.rgb,t);
    float y=dot(color,vec3(.265,.647,.088));
    vec3 graphite=y*vec3(.673,.82,.99)+vec3(.014,.022,.036);
    color=mix(color,graphite,.8*trace);
  }
  gl_FragColor=vec4(color,1.);
}
