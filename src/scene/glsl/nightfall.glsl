// Integrate a narrow shaft through the mist at the stone lantern. Evaluate
// the closest approach of the eye ray and the tilted beam. Solid surfaces
// in front terminate the ray, so moving a branch can occlude the light.
vec3 moonbeam(vec3 point){
  vec3 eye=point-cameraPosition;
  float end=length(eye);
  vec3 ray=eye/max(end,.001);
  vec3 axis=normalize(vec3(-.392,1.,.12));
  vec3 offset=cameraPosition-vec3(.623,.489,-6.59);
  vec3 lateral=ray-axis*dot(ray,axis);
  float hit=-dot(offset,lateral)/max(dot(lateral,lateral),.001);
  vec3 q=offset+hit*ray;
  float h=dot(q,axis);
  q-=h*axis;
  float spread=clamp(.175-.059*h,.055,.3);
  float d=dot(q,q)/(spread*spread);
  float stop=smoothstep(hit-spread,hit+spread,end)*smoothstep(-.087,.365,h);
  float rayLight=exp(-d*1.36)+.31*exp(-d*.095);
  vec3 pole=offset+vec3(-.019,.269,.02);
  float t=clamp(-dot(pole,ray),0.,end);
  vec3 glow=pole+t*ray;
  return vec3(.085,.161,.238)*stop*rayLight+
    vec3(.165,.069,.021)*exp(-dot(glow,glow)*22.);
}
