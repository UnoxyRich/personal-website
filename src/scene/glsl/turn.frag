// Geometry buffer. The four channels contain light response, edge coverage,
// grazing angle and material class. No scene texture is involved.
varying vec3 bary;
varying vec3 site;
varying float shade;
void main(){
  vec3 n=normalize(cross(dFdx(site),dFdy(site)));
  vec3 eye=normalize(-site);
  if(dot(n,eye)<0.)n=-n;
  float rim=1.-clamp(dot(n,eye),0.,1.);
  vec3 key=normalize(vec3(-.58,.88,.46));
  float lambert=clamp(.72*dot(n,key)+.22,0.,1.);
  float glint=pow(max(.0,dot(n,normalize(eye+key))),22.);
  float light=.018+.62*lambert+.26*glint;
  #ifdef CANOPY
    gl_FragColor=vec4(.28+.47*abs(dot(n,key)),0.,rim,.4);
  #else
    vec3 delta=max(fwidth(bary),vec3(.000001));
    vec3 d=bary/delta;
    float width=1./(delta.x+delta.y+delta.z);
    float edge=1.-smoothstep(.01,1.,min(d.x,min(d.y,d.z)));
    float coverage=smoothstep(.035,1.66,width);
    float model=smoothstep(1.3,2.,shade)*(1.-smoothstep(2.,2.5,shade));
    float masonry=step(3.5,shade);
    float wire=edge*(.14+.86*coverage);
    gl_FragColor=vec4(light,wire,rim,.2+.4*masonry+.65*model);
  #endif
}
