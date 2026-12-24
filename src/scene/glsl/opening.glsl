// All coordinates in this pass refer to the original Blue Hour lens.
uniform sampler2D uPlate;
uniform sampler2D uType;
uniform vec4 uCrop;
uniform vec4 uTitle;
uniform vec2 uInk;
uniform float uOpening;
uniform float uName;
uniform vec2 uPointer;

float titleAt(vec2 p){
  vec2 t=(p-vec2(uTitle.x,uTitle.y+uTitle.w+uTitle.z*.5*uInk.y))/vec2(uTitle.z,uTitle.z*uInk.y);
  vec2 uv=.5+vec2(t.x*uInk.x,t.y*uInk.x*uInk.y/(1.48333333*.3125));
  return texture2D(uType,clamp(uv,.001,.999)).a;
}
vec2 waves(vec2 uv,float depth){
  // Constrain all disturbance to the lower side of the reflecting surface.
  vec2 st=vec2(uv.x*51.,log(1.+depth*7.)*29.);
  float time=uTime*.83;
  float longWave=sin(st.x*.67+st.y*1.73+time)*sin(st.y*.77-.51*time);
  float ripple=sin(st.x*.91-st.y*2.66+2.05*time+longWave);
  float shortWave=sin(st.y*6.27+st.x*.32+.8*ripple+time*1.44);
  vec2 rel=(uv-uPointer)*vec2(1.483,1.);
  float d=length(rel);
  float local=sin(134.*d-3.2*time)*exp(-d*11.);
  float fall=smoothstep(0.,.031,depth)*(.32+.68*smoothstep(.0,.136,depth));
  return fall*vec2(.0021*ripple+.0018*longWave+.0011*shortWave+.004*local,
                    .0036*longWave+.0026*ripple+.0019*shortWave+.006*local);
}
vec3 opening(vec3 world,vec2 screen){
  vec2 uv=uCrop.xy+uCrop.zw*screen;
  float depth=uTitle.y-uv.y;
  vec2 shift=waves(uv,max(0.,depth));
  // The actual lantern takes over while the two silhouettes still coincide.
  // Keep the courtyard sharp until the lens starts pulling focus to the lamp.
  float lamp=1.-smoothstep(.048,.087,length((uv-vec2(.68446,.633))*vec2(1.54,.81)));
  float bias=2.45*(1.-lamp)*smoothstep(.012,.29,uArrival);
  vec3 original=texture2D(uPlate,uv+shift,bias).rgb;
  float blink=.023*sin(uTime*2.132)+.014*sin(uTime*3.845);
  vec2 nearLamp=vec2(uv.x-.68445,(depth>0.?.8-uv.y:uv.y)-.6301);
  original+=vec3(1.,.475,.209)*blink*exp(-dot(nearLamp,nearLamp)*119.);
  vec3 col=mix(world,original,uOpening*(1.-lamp*smoothstep(0.,.077,uArrival)));
  vec3 parchment=vec3(1.,.963,.865);
  if(depth>0.){
    vec2 back=uv+shift;
    back.y=uTitle.y+(depth-shift.y)*1.07;
    float dist=depth/max(.001,uTitle.z*uInk.y);
    float blur=.00042+.00194*dist;
    float text=.48*titleAt(back);
    text+=.26*titleAt(back+vec2(0.,blur))+.26*titleAt(back-vec2(0.,blur));
    float strength=.59*exp(-dist*1.13)*(.94+.095*sin(uv.y*1411.+shift.y*371.));
    col=mix(col,parchment,text*uName*strength);
  }else{
    float halo=exp(-pow(abs((uv.x-uTitle.x)/uTitle.z)*1.75,4.)-pow(abs(depth/uTitle.z+.145)*5.1,2.));
    float shade=titleAt(uv+vec2(.00062,.00136));
    col*=1.-uName*(.32*halo+.23*shade);
    col=mix(col,parchment,titleAt(uv)*uName);
  }
  return col;
}
