// The single glyph mask is shared by the title and the moving reflection.
uniform sampler2D uType;
uniform vec2 uInk;
uniform float uName;
#include <waves>

float titleAt(vec2 p){
  vec2 t=(p-vec2(uTitle.x,uTitle.y+uTitle.w+uTitle.z*.5*uInk.y))/vec2(uTitle.z,uTitle.z*uInk.y);
  vec2 uv=.5+vec2(t.x*uInk.x,t.y*uInk.x*uInk.y/(1.48333333*.3125));
  return texture2D(uType,clamp(uv,.001,.999)).a;
}
vec3 lettering(vec3 col,vec2 screen){
  vec2 uv=uFrame.xy+uFrame.zw*screen;
  float depth=uTitle.y-uv.y;
  vec2 shift=waves(uv,max(0.,depth));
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
