// Geometry buffer. The four channels contain light response, edge coverage,
// grazing angle and material class. No scene texture is involved.
varying vec3 bary;
varying vec3 site;
uniform vec4 uLamp;
varying float shade;
void main(){
  vec3 n=normalize(cross(dFdx(site),dFdy(site)));
  vec3 eye=normalize(-site);
  if(dot(n,eye)<0.)n=-n;
  float rim=1.-clamp(dot(n,eye),0.,1.);
  vec3 key=normalize(vec3(-.58,.88,.46));
  float lambert=clamp(.72*dot(n,key)+.22,0.,1.);
  float glint=pow(max(.0,dot(n,normalize(eye+key))),22.);
  vec3 lantern=uLamp.xyz-site;
  float distance2=dot(lantern,lantern);
  float reach=.17*max(.65,-uLamp.z);
  float glow=uLamp.w/(1.+distance2/(reach*reach));
  float incidence=max(0.,dot(n,lantern)*inversesqrt(.0001+distance2));
  float light=.012+.59*lambert+.244*glint;
  light+=glow*(.22+.97*incidence);
  #ifdef CANOPY
    float gradient=max(fwidth(bary.y),.0001);
    float vein=(1.-smoothstep(.0,1.23,abs(bary.y)/gradient))*(1.-smoothstep(.012,.126,gradient));
    float back=.17*abs(dot(n,key))+.14*glint;
    // Luminance measured in each original grove carries into the grey
    // material. The leaf normal changes with both wind and camera.
    float sheen=.049+back+min(.78,shade*.86)+glow*(.115+.67*incidence);
    gl_FragColor=shade<0.?vec4(.088+.51*light,.0,rim,.105):vec4(sheen,.58*vein,rim,.4);
  #else
    vec3 delta=max(fwidth(bary),vec3(.000001));
    vec3 d=bary/delta;
    float width=1./(delta.x+delta.y+delta.z);
    float edge=1.-smoothstep(.01,1.,min(d.x,min(d.y,d.z)));
    float coverage=smoothstep(.035,1.66,width);
    float model=smoothstep(1.3,2.,shade)*(1.-smoothstep(2.,2.5,shade));
    float masonry=step(3.5,shade);
    float wire=edge*(.14+.86*coverage);
    light-=model*glow*(.22+.97*incidence);
    gl_FragColor=shade>8.5?vec4(.073+.64*light,.0,rim,.105):vec4(light,wire,rim,.2+.4*masonry+.65*model);
  #endif
}
