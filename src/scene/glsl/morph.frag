uniform sampler2D uFrom;
uniform sampler2D uTo;
uniform float uStep;
varying vec2 sourceUv;
varying vec2 targetUv;
varying vec2 grid;
varying float blend;
varying vec3 positionEye;
float trace(vec2 point){
  vec2 delta=fwidth(point);
  vec2 distance=abs(fract(point-.5)-.5)/max(delta,vec2(.00001));
  vec2 bands=1.-smoothstep(vec2(.12),vec2(1.3),distance);
  bands*=1.-smoothstep(vec2(.43),vec2(1.85),delta);
  return max(bands.x,bands.y);
}
void main(){
  vec4 a=texture2D(uFrom,sourceUv);
  vec4 b=texture2D(uTo,targetUv);
  float sweep=grid.y*.56+.19*cos((grid.x-.1)*6.283);
  float edge=smoothstep(.006,.195,uStep)*(1.-smoothstep(.78,.99,uStep));
  float scan=1.-smoothstep(.018,.127,abs((uStep-.29)*2.44-sweep));
  float thread=trace(grid*vec2(36.,31.));
  vec3 normal=normalize(cross(dFdx(positionEye),dFdy(positionEye)));
  float rim=pow(1.-abs(normal.z),2.);
  float height=grid.y;
  float core=smoothstep(.17,.295,height)*(1.-smoothstep(.53,.71,height));
  vec3 silk=mix(vec3(.055,.04,.031),vec3(1.,.702,.457),core);
  vec3 shaded=mix(mix(silk,a.rgb,smoothstep(.14,.87,a.a)),mix(silk,b.rgb,smoothstep(.14,.87,b.a)),blend);
  vec3 silver=vec3(.65,.79,.96);
  vec3 warm=vec3(1.,.715,.422);
  vec3 traceColor=mix(silver,warm,smoothstep(.29,.79,uStep));
  vec3 metal=vec3(.028,.046,.063)+traceColor*(.052+.067*core+rim*.27);
  metal+=traceColor*thread*(.51+.4*rim)+traceColor*scan*(.48*thread+.095);
  float on=smoothstep(.21,.46,uStep)*(1.-smoothstep(.536,.788,uStep));
  vec3 color=mix(shaded,metal,on);
  color+=traceColor*thread*.28*edge*(1.-on);
  gl_FragColor=vec4(color,edge);
}
