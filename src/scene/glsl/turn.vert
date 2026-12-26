// All coordinates are Blender vertices. Transform both ends into the same
// right handed space. A single perspective camera looks around this world.
uniform mat4 uStart;
uniform mat4 uEnd;
uniform vec2 uRange;
uniform float uTurn;
uniform float uStep;
uniform vec2 uGate;
uniform float uClock;
attribute vec3 baseA;
attribute vec3 oneA;
attribute vec3 twoA;
attribute float kindA;
attribute vec3 baseB;
attribute vec3 oneB;
attribute vec3 twoB;
attribute float kindB;
varying vec3 bary;
varying vec3 site;
varying float shade;
#ifdef CANOPY
attribute vec3 sprig;
attribute vec2 rib;
vec3 blade(vec3 root,vec3 along,vec3 across,float kind){
  vec3 up=cross(along,across);
  up*=inversesqrt(max(1.e-15,dot(up,up)));
  float uid=fract(sin(dot(root.xy,vec2(42.67,149.136)))*1752.328);
  vec3 leaf=kind>.5?position:sprig;
  float stem=length(leaf.xy);
  float phase=uClock*1.313+dot(root,vec3(3.13,-1.77,1.36));
  float gust=.073*sin(phase)+.037*sin(phase*2.424+uid*6.28);
  leaf.z+=stem*stem*(gust+(uid-.5)*.259)+leaf.y*gust;
  leaf.x+=.09*leaf.y*(uid-.5);
  return root+along*leaf.x+across*leaf.y+length(along)*up*leaf.z;
}
#else
vec3 corner(vec3 a,vec3 b,vec3 c){
  return position.x*a+position.y*b+position.z*c;
}
#endif

vec3 registerVertex(mat4 chart,vec3 vertex,float range,float angle){
  vec4 p=chart*vec4(vertex,1.);
  vec3 eye=vec3(p.xy*uGate,-p.w)/range;
  float c=cos(angle),s=sin(angle);
  return vec3(eye.x*c-eye.z*s,eye.y,eye.x*s+eye.z*c);
}
void main(){
  #ifdef CANOPY
    vec3 va=blade(baseA,oneA,twoA,kindA);
    vec3 vb=blade(baseB,oneB,twoB,kindB);
    vec2 uvA=kindA>.5?rib:sprig.xy;
    vec2 uvB=kindB>.5?rib:sprig.xy;
    bary=vec3(mix(uvA,uvB,uStep),1.);
    shade=mix(fract(kindA),fract(kindB),uStep)*5.4;
  #else
    vec3 va=corner(baseA,oneA,twoA);
    vec3 vb=corner(baseB,oneB,twoB);
    bary=position;
    shade=mix(kindA,kindB,uStep);
  #endif
  vec3 a=registerVertex(uStart,va,uRange.x,0.);
  vec3 b=registerVertex(uEnd,vb,uRange.y,uTurn);
  float t=uStep;
  vec3 world=mix(a,b,t);
  if(kindA>3.&&kindA<5.5){
    // Parameterise the two camera cones in polar coordinates so that
    // foreground edges cannot pull the entire facade closer to the eye.
    float ra=length(a),rb=length(b);
    float radius=exp(mix(log(ra),log(rb),t));
    world=normalize(mix(a/ra,b/rb,t))*radius;
  }
  if(kindA==7.){
    float side=sign(va.x+.794);
    float close=1.-pow(1.-t,side>0.?2.47:1.45);
    world=mix(a,b,close);
    world.x+=side*.135*t*(1.-t);
  }
  if(kindA==6.){
    float h=sin(va.x*27.+va.z*5.8+uClock*.86)+.58*sin(va.x*10.-va.z*13.-uClock*.8);
    world.y+=length(a)*.00145*(1.-t)*h;
  }
  vec4 projected=viewMatrix*vec4(world,1.);
  site=projected.xyz;
  gl_Position=projectionMatrix*projected;
}
