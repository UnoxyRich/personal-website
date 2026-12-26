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
varying float dist;
#ifdef CANOPY
attribute vec3 sprig;
vec3 blade(vec3 root,vec3 along,vec3 across,float kind){
  vec3 up=normalize(cross(along,across)+vec3(.000000001));
  vec3 leaf=kind>.5?position:sprig;
  float stem=length(leaf.xy);
  float phase=uClock*1.313+dot(root,vec3(3.13,-1.77,1.36));
  float gust=.073*sin(phase)+.037*sin(phase*2.424);
  leaf.z+=stem*stem*gust+leaf.y*gust;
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
    bary=vec3(1.);
  #else
    vec3 va=corner(baseA,oneA,twoA);
    vec3 vb=corner(baseB,oneB,twoB);
    bary=position;
  #endif
  vec3 a=registerVertex(uStart,va,uRange.x,0.);
  vec3 b=registerVertex(uEnd,vb,uRange.y,uTurn);
  float t=uStep;
  vec3 world=mix(a,b,t);
  if(kindA>3.){
    // Parameterise the two camera cones in polar coordinates so that
    // foreground edges cannot pull the entire facade closer to the eye.
    float ra=length(a),rb=length(b);
    float radius=exp(mix(log(ra),log(rb),t));
    world=normalize(mix(a/ra,b/rb,t))*radius;
  }
  if(kindB<0.)world=a;
  if(kindA<0.)world=b;
  if(kindB< -1.5 || kindA< -1.5){
    float swing=uTurn*(kindB< -1.5?-.69*t:.67*(1.-t));
    world.xz=mat2(cos(swing),sin(swing),-sin(swing),cos(swing))*world.xz;
  }
  vec4 projected=viewMatrix*vec4(world,1.);
  site=projected.xyz;
  dist=-projected.z;
  shade=mix(kindA<0.?kindB:kindA,kindB<0.?kindA:kindB,t);
  gl_Position=projectionMatrix*projected;
}
