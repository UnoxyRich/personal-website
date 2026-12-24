attribute vec3 root;
attribute vec3 midrib;
attribute vec3 widthAxis;
attribute vec3 albedo;
attribute vec2 rib;
uniform float uScale;
uniform float uTime;
varying vec3 lit;
varying vec3 local;
varying vec2 vein;
varying vec3 world;
varying float uid;
void main(){
  uid=fract(sin(dot(root.xy,vec2(42.67,149.136)))*1752.328);
  vec3 across=widthAxis*uScale;
  vec3 along=midrib*uScale;
  vec3 up=cross(along,across);
  up*=inversesqrt(max(1.e-15,dot(up,up)));
  vec3 blade=position;
  float stem=length(blade.xy);
  float phase=uTime*1.313+dot(root,vec3(3.13,-1.77,1.36));
  float gust=.073*sin(phase)+.037*sin(phase*2.424+uid*6.28);
  // The petiole is fixed. Flex and torsion increase toward each tip.
  blade.z+=stem*stem*(gust+(uid-.5)*.259)+blade.y*gust;
  blade.x+=.09*blade.y*(uid-.5);
  vec3 offset=along*blade.x+across*blade.y+length(along)*up*blade.z;
  world=root+offset;
  vec3 eye=normalize(cameraPosition-world);
  float scatter=dot(up,eye);
  float canopy=.86+.16*uid+.105*abs(dot(up,vec3(-.46,.86,-.21)));
  lit=albedo*canopy;
  lit+=vec3(.034,.048,.068)*pow(1.-abs(scatter),3.)*(.34+.66*uid);
  vein=rib;
  local=position;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(world,1.);
}
