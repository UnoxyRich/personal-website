attribute vec4 row0;
attribute vec4 row1;
attribute vec4 row2;
attribute vec3 tint0;
attribute vec3 tint1;
attribute vec3 tint2;
attribute vec3 tint3;
uniform float uTime;
uniform sampler2D uIrradiance;
varying vec2 venation;
varying vec3 site;
varying vec3 surface;
varying vec3 irradiance;
varying float seed;
varying float stem;
void main(){
  vec3 socket=vec3(row0.w,row1.w,row2.w);
  seed=fract(sin(dot(socket,vec3(25.29,98.37,8.932)))*312.11);
  vec3 p=position*.064;
  stem=clamp(length(p.xy)/.042,0.,1.);
  vec3 unbent=vec3(dot(row0,vec4(p,1.)),dot(row1,vec4(p,1.)),dot(row2,vec4(p,1.)));
  float w=1.175*uTime+dot(socket,vec3(-7.,1.,12.9));
  float wind=.056*sin(w)+.018*sin(2.56*w+seed*6.28);
  // Curl around the central vein, pivoting about the original petiole.
  p.z+=stem*wind*(.028*stem+.57*p.y);
  vec4 v=vec4(p,1.);
  site=vec3(dot(row0,v),dot(row1,v),dot(row2,v));
  vec3 mid=vec3(row0.x,row1.x,row2.x);
  vec3 across=vec3(row0.y,row1.y,row2.y);
  vec3 up=vec3(row0.z,row1.z,row2.z);
  surface=normalize(mid*normal.x/dot(mid,mid)+across*normal.y/dot(across,across)
               +up*normal.z/dot(up,up)-normalize(mid)*stem*wind);
  vec3 along=mix(tint1,tint0,smoothstep(.004,.034,p.x));
  irradiance=mix(along,mix(tint2,tint3,step(0.,p.y)),smoothstep(.003,.026,abs(p.y)));
  // Lookup in the original local pose, never in the active camera.
  vec2 chart=.5+unbent.xy/(-unbent.z*vec2(.36,.24));
  vec3 sun=textureLod(uIrradiance,chart,1.05).rgb;
  float leaf=smoothstep(-.035,.13,sun.r-dot(sun.gb,vec2(.38,.62)));
  vec2 margin=abs(chart-.5);
  float inside=1.-smoothstep(.479,.5,max(margin.x,margin.y));
  irradiance=mix(irradiance,sun,inside*(.29+.54*leaf));
  irradiance*=.88+.24*seed;
  venation=uv;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(site,1.);
}
