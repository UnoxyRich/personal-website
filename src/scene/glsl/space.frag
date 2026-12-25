uniform bool uDirect;
uniform sampler2D uPlate;
uniform sampler2D uHall;
uniform sampler2D uCanopy;
uniform sampler2D uProbe;
uniform float uLight;
uniform float uArrival;
varying vec3 site;
void main(){
  if(cameraPosition.y<-.453 && site.y<-.453)discard;
  // The projectors are fixed in *world* space. They supply radiance to
  // the original visible surfaces. Neither moves with the viewer.
  vec3 ray=site-vec3(-.798,-.288,4.78);
  vec2 plane=ray.xy/max(.01,-ray.z);
#ifdef HALL
  vec3 shade=texture2D(uHall,vec2(.5)+plane*vec2(.64,1.024)).rgb;
#elif defined(PLANT)
  vec2 uv=vec2(.5)+plane*vec2(.8,1.28);
  vec3 shade=texture2D(uCanopy,uv,-.42).rgb;
#ifdef MAPLE
  // A leaf on the back of a branch catches a little transmitted red.
  float scatter=clamp(.15+uArrival*.33,0.,1.);
  shade+=vec3(.058,.003,.001)*scatter;
#endif
#else
  vec2 uv=vec2(.5,.5312983)+plane*vec2(1.1048689,1.6388889);
  vec2 d=abs(uv-.5);
  vec3 local=texture2D(uPlate,uv,-.35).rgb;
  vec3 r=normalize(site);
  vec2 env=vec2(atan(r.x,-r.z)*.159154943,asin(clamp(r.y,-1.,1.))*.318309886)+.5;
  vec3 bounce=textureLod(uProbe,env,1.8).rgb;
  float face=smoothstep(-.035,.025,cameraPosition.z-site.z);
  float valid=1.-smoothstep(.482,.501,max(d.x,d.y));
  #ifdef DOOR
    vec3 shade=mix(bounce*.42,local,face*valid);
  #elif defined(FERN)
    vec3 shade=mix(bounce*.24,vec3(.022,.012,.011),face);
  #else
    // Timber beyond the field of the capture uses the lantern's probe.
    vec3 shade=bounce*.51+vec3(.012,.005,.004);
    if(site.y>.685 && site.z>.95)shade=mix(shade,local,valid*face);
    if(site.z<.97 && site.y>.62)shade*=.53;
  #endif
#endif
  vec3 n=normalize(cross(dFdx(site),dFdy(site)));
  float key=abs(dot(n,normalize(vec3(-.55,.61,.56))));
  float facing=abs(dot(n,normalize(cameraPosition-site)));
  vec3 grey=vec3(.96,.98,1.)*(.078+.54*dot(shade,vec3(.297,.567,.136))+.062*key+.046*(1.-facing));
  gl_FragColor=vec4(mix(grey,shade,uLight),uDirect?1.:0.);
}
