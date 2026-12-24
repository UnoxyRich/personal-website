uniform bool uDirect;
uniform sampler2D uReflection;
varying vec4 clip;
uniform float uTime;
#include <waves>
void main(){
  vec2 screen=clip.xy/clip.w*.5+.5;
  vec2 uv=uFrame.xy+uFrame.zw*screen;
  float depth=max(0.,uTitle.y-uv.y);
  vec2 wave=waves(uv,depth);
  vec2 st=screen+wave/uFrame.zw;
  vec2 radius=vec2(0.,.0013+.0031*depth)/uFrame.zw;
  vec3 color=.4*texture2D(uReflection,st).rgb;
  color+=.21*(texture2D(uReflection,st+radius).rgb+texture2D(uReflection,st-radius).rgb);
  color+=.09*(texture2D(uReflection,st+2.1*radius).rgb+texture2D(uReflection,st-2.1*radius).rgb);
  float sheen=1.-smoothstep(.0,.46,depth);
  gl_FragColor=vec4(color*(.735+.18*sheen)*vec3(.923,.961,1.)+vec3(.002,.004,.008),uDirect?1.:0.);
}
