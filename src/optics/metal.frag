// Studio rig with two large softboxes, a strip light and a cool bounce card.
// The finish is evaluated in display space for a consistent illustration.
varying vec3 p, n, eye, spec;
uniform sampler2D ink;
uniform float split, viewport;
const float TAU = 6.28318530718;

float sq(float x){ return x*x; }
float sat(float x){ return clamp(x,0.,1.); }
float stripe(float x, float w, float blur) { return 1.-smoothstep(w,w+blur,abs(x)); }
float noise(vec2 c) {
  vec3 p3=fract(c.xyx*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}

vec3 lens(vec2 q, vec3 eye, float radius) {
  vec2 uv=q/radius, center=eye.xy*.19;
  float z=length(uv);
  vec2 L=uv-center;
  float l=length(L);
  vec3 base=mix(vec3(.006,.011,.028),vec3(.027,.065,.09),sat(l*1.4));
  base+=vec3(.042,.091,.135)*stripe(l-.625,.016,.18);
  base+=vec3(.06,.12,.19)*stripe(length(L-center*.3)-.795,.015,.02);
  base+=vec3(.05,.18,.18)*stripe(l-.49,.004,.018);
  base+=vec3(.16,.048,.11)*stripe(l-.46,.006,.04);
  base+=vec3(.022,.029,.055)*(.5+.5*cos(160.*l))*smoothstep(.6,.91,z);
  float edge=stripe(z-.985,.012,.096);
  base*=1.-edge*.97;
  float f=pow(sat(z),3.);
  base+=f*vec3(.16,.057,.25)*(1.-edge);
  // Multiple coated surfaces put slightly different reflections in each layer.
  for (int i=0; i<4; ++i){
    float t=float(i);
    vec2 u=(uv-center*t*.47);
    u=vec2(u.x*.87+u.y*.5,u.x*-.5+u.y*.87);
    u*=1.+.44*dot(u,u);
    u+=vec2(.27*t-.25,.32*t-.91);
    float a=stripe(u.x,.43-t*.072,.32)*stripe(u.y,.085,.16);
    float b=stripe(u.x,.35-t*.069,.074)*stripe(u.y,.034,.059);
    vec3 tint=.53+.47*cos(vec3(.2,2.4,4.45)+t*1.3+dot(u,vec2(.38,.9))+2.);
    base+=(.24*a+.19*b)*tint*(1.-edge);
    vec2 dist = uv-center*(1.4+.07*t);
    base+=.14*tint*stripe(length(dist)-.42-.12*t,.001,.02)*sat(.18+dist.x-dist.y);
  }
  vec2 g=uv+vec2(.42,.43)-center*.72;
  base+=vec3(.108,.39,.61)*exp(-dot(g,g)*8.);
  g+=vec2(-.09,-.24);
  base+=vec3(.31,.76,.68)*exp(-dot(g,g)*37.);
  base+=vec3(.47,.25,.09)*pow(sat(1.-length(uv-vec2(.45,-.58))),5.);
  return base;
}

void main(){
  float id=spec.x;
  vec3 view=normalize(eye), norm=normalize(n);
  if (!gl_FrontFacing) norm=-norm;
  vec3 r=reflect(-view,norm);
  float radius=length(p.xy), theta=atan(p.y,p.x);
  float v=sat(dot(norm,view));
  float key=sat(dot(norm,vec3(-.48,.82,.33)));
  float fill=sat(dot(norm,vec3(.55,.23,.8)));
  float fres=pow(1.-v,3.);
  float rim=pow(1.-v,7.);
  float wh=dot(r,normalize(vec3(-.628,.78,.12)));
  float soft=smoothstep(.34,.98,wh);
  float strip=stripe(r.x+.57+r.y*.3,.135,.064)*smoothstep(-.15,.68,r.y);
  float back=stripe(r.x-.61+r.y*.13,.075,.15)*smoothstep(-.76,.1,r.y);
  float bounce=stripe(r.y+.78,.035,.17);
  float reflected=soft*.56+strip*.55+back*.54+bounce*.21;
  float grain=noise(gl_FragCoord.xy)-.5;
  float occ=.28+.72*smoothstep(.28,.92,radius);
  vec3 color;
  float alpha=1.;
  vec3 black=vec3(.062,.066,.07)*(.49+key+fill*.5);
  black+=vec3(.88,.92,1.)*(reflected*.235+fres*.078+rim*.17);
  black+=vec3(.006,.008,.012);
  vec3 silver=vec3(.117,.129,.155)+vec3(.98,.99,1.)*(.15*key+.16*fill+.28*sat(.54+r.y)+reflected*.67+.24*fres);
  silver+=.076*cos(36.*r.y)*vec3(.86,.87,.9);
  silver+=.56*stripe(r.y-.03,.05,.04);
  silver-=.19*stripe(r.y+.38,.058,.14);
  if(id<.5){
    color=black+grain*.028;
  }else if(id<1.5){
    float tooth=theta*168./TAU;
    float coverage=1.-smoothstep(.25,1.12,fwidth(tooth));
    float groove=smoothstep(.11,.28,abs(fract(tooth)-.5));
    color=(black*1.56+.018)*mix(.76,.36+.65*groove,coverage);
    color+=.19*coverage*stripe(fract(tooth)-.72,.024,.17)*(.26+soft);
    color+=grain*.026;
  }else if(id<2.5){
    color=silver+grain*.028;
  }else if(id<3.5){
    color=vec3(1.,.33,.071)*(.56+.47*key+.21*fill)+vec3(.47,.4,.26)*reflected;
    color+=vec3(.22,.1,.029)*stripe(r.y-.16,.22,.12)+grain*.014;
  }else if(id<4.5){
    color=lens(p.xy,view,.63);
    occ=1.;
  }else if(id<5.5){
    float tooth=theta*9./TAU+radius*1.02;
    float leaf=fract(tooth);
    color=black*(.4+leaf*1.18)+.074*smoothstep(.21,.58,radius);
    color*=1.-.74*stripe(leaf,.018,.03);
    color+=.095*stripe(leaf-.93,.015,.025);
    occ=.89;
  }else if(id<6.5){
    float edge=pow(sat(radius/.655),3.);
    vec2 uv=p.xy/.655;
    float streak=stripe(uv.y-.36*uv.x-.38,.09,.05)*stripe(uv.x+.15,.43,.18);
    float a=length(uv+vec2(.14,.24));
    color=mix(vec3(.125,.38,.50),vec3(.43,.91,.91),edge);
    color+=vec3(.27,.05,.39)*stripe(a-.67,.005,.24)+.59*streak;
    color+=vec3(.45,.32,.021)*stripe(a-.72,.024,.06);
    alpha=.28+.27*edge+streak*.34;
    occ=1.;
  }else if(id<7.5){
    color=mix(black,vec3(.938,.929,.888),texture2D(ink,p.xy*.48828125+.5).a);
    color+=grain*.02;
  }else if(id<8.5){
    float spacing=p.z*94.+radius*24.;
    color=black*(.43+.25*cos(spacing*TAU));
    color+=.14*pow(.5+.5*cos(spacing*TAU),6.)*(1.-sat(fwidth(spacing)));
  }else{
    float tick=fract(theta*76./TAU), height=fract((p.z+.24)*9.);
    color=mix(black,vec3(.87,.9,.92),stripe(tick-.5,.06,.05)*smoothstep(.58,.61,height));
  }
  color*=occ;
  float boundary=mix(1.02,-.02,split);
  float x=gl_FragCoord.x/viewport;
  vec2 gridCoord=spec.yz;
  vec2 d=abs(fract(gridCoord-.5)-.5)/max(fwidth(gridCoord),vec2(.0001));
  float grid=1.-smoothstep(.16,1.02,min(d.x,d.y));
  vec3 wire=vec3(.095,.264,.525)+key*vec3(.04,.13,.18);
  wire+=vec3(.58,.72,.91)*grid*(1.-smoothstep(.47,2.,max(fwidth(gridCoord.x),fwidth(gridCoord.y))));
  float blend=smoothstep(boundary-.002,boundary+.002,x);
  color=mix(wire,color,blend)+.84*stripe(x-boundary,.0015,.003);
  gl_FragColor=vec4(color,alpha);
}
