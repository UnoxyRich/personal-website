uniform sampler2D uA;
uniform sampler2D uB;
uniform bool uLow;
uniform vec2 uIris;
uniform vec2 uTexel;
// A shallow depth of field for the standing compositions. Closer leaves
// can hide distant ones without the background bleeding into the edges.
vec3 develop(sampler2D map,vec2 coord,float stop){
  vec4 center=textureLod(map,coord,0.);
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
    vec4 q=textureLod(map,coord+disc*axis*sqrt((float(i)+.47)/float(n)),0.);
    float gate=1.-smoothstep(.013,.083,q.a-center.a);
    float weight=gate*(1.+smoothstep(.49,.96,max(q.r,q.b))*1.85);
    rgb+=q.rgb*weight;
    total+=weight;
  }
  return mix(center.rgb,rgb/total,smoothstep(.38,1.62,r));
}
