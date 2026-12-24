attribute vec3 root;
attribute vec3 midrib;
attribute vec3 widthAxis;
attribute vec3 albedo;
attribute vec2 rib;
uniform float uScale;
#ifdef OPENING
  uniform sampler2D uCanopy;
#else
  uniform sampler2D uIllumination;
  uniform vec4 uBounds;
#endif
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
  // Sample incident light at the unbent tip, in the source object's
  // coordinate frame. The displaced leaf carries its own light with it.
  vec3 rest=root+along*position.x+across*position.y+length(along)*up*position.z;
  #ifdef OPENING
    vec3 originalRay=rest-vec3(-.798,-.288,4.78);
    vec2 uv=.5+originalRay.xy/max(.01,-originalRay.z)*vec2(.8,1.28);
    vec3 hue=textureLod(uCanopy,uv,.66).rgb;
  #else
    vec2 uv=(rest.xy/max(.01,-rest.z)-uBounds.xz)/(uBounds.yw-uBounds.xz);
    vec3 hue=textureLod(uIllumination,uv,.84).rgb;
  #endif
  float valid=1.-smoothstep(.477,.499,max(abs(uv.x-.5),abs(uv.y-.5)));
  #ifdef MAPLE
    float red=smoothstep(.003,.096,hue.r-.36*hue.g-.64*hue.b);
    lit=mix(lit,hue*vec3(1.08,.99,1.)*canopy,valid*(.055+.56*red));
    lit*=vec3(1.083,1.035,1.);
  #else
    lit=mix(lit,hue*canopy,valid*.44*smoothstep(-.085,.028,hue.g-hue.r));
    #ifdef NIGHTFALL
      lit=mix(lit,hue*vec3(.94,1.1,1.13),valid*.72);
      lit=mix(lit,vec3(.053,.119,.181),.56*smoothstep(7.,13.,-rest.z));
    #endif
  #endif
  lit+=vec3(.034,.048,.068)*pow(1.-abs(scatter),3.)*(.34+.66*uid);
  vein=rib;
  local=position;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(world,1.);
}
