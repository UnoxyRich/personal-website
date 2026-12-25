uniform sampler2D uBackgroundA;
uniform sampler2D uBackgroundB;
uniform sampler2D uFrom;
uniform sampler2D uTo;
uniform float uStep;
uniform float uRack;
uniform float uBackgroundScale;
uniform bool uSingle;
uniform bool uLow;
uniform vec2 uIris;
uniform vec2 uTexel;
varying vec2 coord;

// A shallow depth of field for the standing compositions. Closer leaves
// can hide distant ones without the background bleeding into the edges.
vec3 develop(sampler2D map,float stop){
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

// Open the lens around the solid model. All pixels in the two background
// exposures use exactly the same time. No moving boundary crosses the frame.
vec3 defocus(sampler2D map,float stop,float amount){
  float radius=amount*.042/uTexel.y;
  if(radius<.35)return develop(map,stop);
  float level=max(0.,log2(radius*.89*uBackgroundScale));
  vec2 r=uTexel*radius;
  vec3 sum=textureLod(map,coord,level).rgb;
  float total=1.;
  vec2 axis=vec2(.92,.19);
  mat2 turn=mat2(.5,.8660254,-.8660254,.5);
  for(int i=0;i<6;i++){
    vec3 c=textureLod(map,coord+r*axis,level).rgb;
    float w=1.+smoothstep(.18,.78,max(c.r,c.b))*2.;
    sum+=c*w;
    total+=w;
    axis=turn*axis;
  }
  vec3 color=sum/total;
  if(radius<4.)color=mix(develop(map,stop),color,smoothstep(.35,4.,radius));
  return color;
}

void main(){
  if(uSingle){
    gl_FragColor=vec4(develop(uBackgroundA,uIris.x),1.);
    return;
  }
  float t=smoothstep(.356,.644,uStep);
  float pull=uRack;
  vec3 color=vec3(0.);
  if(t<1.)color+=defocus(uBackgroundA,uIris.x,pull)*(1.-t);
  if(t>0.)color+=defocus(uBackgroundB,uIris.y,pull)*t;
  color=mix(color,color*vec3(.41,.45,.54)+vec3(.008,.018,.03),pull);
  if(uStep<.213){
    vec4 source=texture2D(uFrom,coord);
    color=mix(color,source.rgb,source.a*(1.-smoothstep(.113,.213,uStep)));
  }else if(uStep>.787){
    vec4 target=texture2D(uTo,coord);
    color=mix(color,target.rgb,target.a*smoothstep(.787,.887,uStep));
  }
  gl_FragColor=vec4(color,1.);
}
