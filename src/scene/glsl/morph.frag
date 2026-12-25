uniform sampler2D uFrom;
uniform sampler2D uTo;
uniform float uStep;
uniform float uPair;
varying vec2 sourceUv;
varying vec2 targetUv;
varying vec2 grid;
varying float blend;
varying vec3 positionEye;

float lines(vec2 point){
  vec2 delta=fwidth(point);
  vec2 d=abs(fract(point-.5)-.5)/max(delta,vec2(.00001));
  vec2 bands=1.-smoothstep(vec2(.12),vec2(1.31),d);
  bands*=1.-smoothstep(vec2(.36),vec2(1.37),delta);
  return max(bands.x,bands.y);
}
void main(){
  bool sleeve=grid.y>1.5;
  vec2 uv=vec2(grid.x,sleeve?grid.y-2.:grid.y);
  vec2 count=sleeve?vec2(4.,12.):(uPair==1.?vec2(36.,31.):vec2(42.,24.));
  float rib=lines(uv*count);
  float spine=lines(uv*vec2(7.,6.));
  vec3 normal=normalize(cross(dFdx(positionEye),dFdy(positionEye)));
  float rim=pow(1.-abs(normal.z),2.);
  vec4 a=texture2D(uFrom,sourceUv);
  vec4 b=texture2D(uTo,targetUv);
  vec3 silver=vec3(.605,.807,.968);
  vec3 gold=vec3(1.,.686,.359);
  vec3 tint=mix(silver,gold,smoothstep(.27,.74,uStep));
  vec3 inlay=vec3(.076,.064,.055)+.085*tint;
  vec3 coat=mix(mix(inlay,a.rgb,smoothstep(.015,.9,a.a)),mix(inlay,b.rgb,smoothstep(.015,.9,b.a)),blend);
  float key=abs(dot(normal,normalize(vec3(-.49,.62,.51))));
  vec3 base=vec3(.014,.028,.046)+tint*(.057+.095*key+.38*rim);
  vec3 traced=base+.184*coat+tint*((.54+.33*rim)*rib+.103*spine);
  float sketch=smoothstep(.085,.459,uStep)*(1.-smoothstep(.541,.915,uStep));
  float opacity=smoothstep(.039,.168,uStep)*(1.-smoothstep(.832,.961,uStep));
  vec3 color=mix(coat,traced,sketch);
  gl_FragColor=vec4(color,opacity);
}
