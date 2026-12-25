uniform sampler2D uFrom;
uniform sampler2D uTo;
uniform float uStep;
uniform float uPair;
varying vec2 sourceUv;
varying vec2 targetUv;
varying vec2 grid;
varying float blend;
varying vec3 positionEye;

// Distances in screen pixels keep the engraved lines the same width as
// a ring turns edge-on. Fade crowded lines before the grid starts to alias.
float lines(vec2 point,float width){
  vec2 dx=dFdx(point);
  vec2 dy=dFdy(point);
  vec2 delta=sqrt(dx*dx+dy*dy);
  vec2 d=abs(fract(point-.5)-.5)/max(delta,vec2(.00001));
  vec2 bands=1.-smoothstep(vec2(max(0.,width-.61)),vec2(width+.61),d);
  bands*=1.-smoothstep(vec2(.32),vec2(1.04),delta);
  return max(bands.x,bands.y);
}
void main(){
  bool sleeve=grid.y>1.5;
  vec2 uv=vec2(grid.x,sleeve?grid.y-2.:grid.y);
  vec2 count=sleeve?vec2(4.,12.):(uPair==1.?vec2(36.,31.):vec2(42.,24.));
  float rib=lines(uv*count,.74);
  float spine=lines(uv*vec2(uPair==1.?6.:7.,6.),.95);

  // A charcoal surface, lit by the blue sky above and a lamp from the
  // opposite side. The highlight follows the folded surface as it turns.
  vec3 E=normalize(-positionEye);
  vec3 n=normalize(cross(dFdx(positionEye),dFdy(positionEye)));
  float rim=pow(1.-min(abs(dot(E,n)),1.),2.4);
  vec3 key=normalize(vec3(-.61,.73,.42));
  vec3 warm=normalize(vec3(.72,-.37,.36));
  float moon=max(0.,dot(n,key));
  float flame=max(0.,dot(n,warm));
  float silk=pow(max(0.,dot(n,normalize(key+E))),14.);
  float glint=pow(max(0.,dot(n,normalize(warm+E))),26.);
  vec3 silver=vec3(.592,.826,1.);
  vec3 gold=vec3(1.,.657,.319);
  float balance=smoothstep(.303,.697,uStep);
  vec3 tint=mix(silver,gold,clamp(balance+.44*(flame-moon),0.,1.));
  vec3 edge=mix(silver,gold,smoothstep(-.61,.8,n.x-.32*n.y));
  vec3 metal=vec3(.013,.025,.043);
  metal+=silver*(.027+.109*moon+.139*silk)+gold*(.063*flame+.137*glint);
  metal+=edge*rim*.37;
  vec3 wire=tint*(.63+.18*moon+.14*flame)+vec3(.265*silk+.29*glint);
  metal+=wire*(.79*rib+.243*spine)+rim*edge*rib*.26;

  vec4 a=texture2D(uFrom,sourceUv);
  vec4 b=texture2D(uTo,targetUv);
  vec3 inlay=vec3(.045,.042,.039)+.083*tint;
  vec3 coat=mix(mix(inlay,a.rgb,smoothstep(.015,.9,a.a)),mix(inlay,b.rgb,smoothstep(.015,.9,b.a)),blend);
  float sketch=smoothstep(.085,.46,uStep)*(1.-smoothstep(.54,.915,uStep));
  float opacity=smoothstep(.039,.168,uStep)*(1.-smoothstep(.832,.961,uStep));
  vec3 color=mix(coat,metal+.121*coat,sketch);
  gl_FragColor=vec4(color,opacity);
}
