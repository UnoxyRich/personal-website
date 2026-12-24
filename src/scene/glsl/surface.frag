uniform float uTime;
uniform float uLight;
uniform float uRatio;
uniform vec4 uMotion;
uniform vec4 uEvening;
uniform vec3 uWarm;
uniform vec3 uMoon;
uniform bool uShadowPass;
uniform sampler2D uShadow;
uniform mat4 uShadowMatrix;
uniform int uKind;
varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vNormal;
varying vec3 vEdge;
varying vec4 vData;
varying float vSeed;

float hash(vec2 p) {
  vec3 q=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
  q+=dot(q,q.yzx+19.19);
  return fract((q.x+q.y)*q.z);
}
float noise(vec2 p) {
  vec2 a=floor(p);
  vec2 b=fract(p);
  b=b*b*(3.-2.*b);
  return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);
}
float fbm(vec2 p) {
  mat2 rot=mat2(1.61,1.37,-1.37,1.61);
  float f=.54*noise(p);
  p=rot*p+11.7;
  f+=.26*noise(p);
  p=rot*p+21.3;
  f+=.13*noise(p);
  p=rot*p+13.6;
  return f+.07*noise(p);
}
float grid(float x,float w) {
  float width=max(fwidth(x),.0001);
  float d=abs(fract(x-.5)-.5);
  return (1.-smoothstep(.0,width*w,d))*(1.-smoothstep(.25,.9,width));
}
float shadowAt(vec3 wp) {
  vec4 p=uShadowMatrix*vec4(wp,1.);
  vec3 s=p.xyz*.5+.5;
  if (min(min(s.x,s.y),s.z)<0.002||max(max(s.x,s.y),s.z)>.998) return 1.;
  float sh=0.;
  for(int x=-1;x<=1;x++) {
    for(int y=-1;y<=1;y++) {
      float z=texture2D(uShadow,s.xy+vec2(float(x),float(y))*.00073).x;
      sh+=smoothstep(-.0013,.0005,z-s.z+.00069);
    }
  }
  return sh/9.;
}

void main() {
  if(uShadowPass) { gl_FragColor=vec4(1.);return; }
  vec3 p=vWorld;
  vec3 q=vLocal;
  vec3 eye=normalize(cameraPosition-p);
  float dist=length(cameraPosition-p);
  vec3 n=normalize(vNormal);
  vec3 flatN=normalize(cross(dFdx(p),dFdy(p)));
  if (dot(n,eye)<0.) n=-n;
  if (dot(flatN,eye)<0.) flatN=-flatN;
  float roof=uMotion.x, approach=uMotion.y, leaf=uMotion.z, fan=uMotion.w;
  float garden=uEvening.x, night=uEvening.y;
  int k=uKind;
  if(k!=M_ROCK&&k!=M_WATER&&k!=M_SHRUB&&k!=M_BARK&&k!=M_MOSS&&k!=M_SLATE&&k!=M_FERN) n=flatN;

  vec3 L=normalize(vec3(-.56,.85,-.31));
  float sh=dist<17. ? shadowAt(p+n*.009) : 1.;
  float sky=.44+.56*max(-.5,n.y);
  float direct=max(0.,dot(n,L))*sh;
  float edge=pow(1.-abs(dot(n,eye)),3.);
  float glint=pow(max(dot(n,normalize(L+eye)),0.),45.)*sh;
  vec3 air=mix(vec3(.32,.48,.66),vec3(.085,.14,.218),garden*.69+night*.31);
  vec3 ambient=vec3(.25,.38,.57)*sky+vec3(.47,.58,.74)*direct;
  ambient+=vec3(.125,.12,.17)+edge*.07;
  vec3 ray=uWarm-p;
  float d=length(ray);
  float facing=max(dot(n,normalize(ray)),0.);
  float power=mix((1.-roof)*(1.-approach),.62+.07*sin(uTime*3.),garden);
  float intensity=power/(.21+3.8*d*d);
  vec3 gold=vec3(1.,.47,.168);
  vec3 warm=gold*intensity*(.48+facing*1.45);
  float hot=pow(max(0.,dot(n,normalize(eye+normalize(ray)))),20.);
  float shadow=1.;
  float emissive=0.;
  float detail=0.;
  float lineLevel=.64;
  float base=.13;
  float lightness=.0;
  vec2 plane=q.xy+q.z*vec2(.89,.29);
  vec3 rgb=vec3(.25)*ambient;
  float grain=noise(plane*240.);

  if(k==M_CYPRESS||k==M_LACQUER||k==M_CEDAR||k==M_TIMBER||k==M_VERMILION||k==M_BAMBOO||k==M_TWIG||k==M_BARK||k==M_LIMB) {
    float f=fbm(vec2((q.x+q.z)*79.,q.y*4.8));
    vec3 wood=vec3(.258,.135,.083)*(.48+.84*f+.15*grain);
    if(k==M_LACQUER||k==M_CEDAR) wood*=.57;
    if(k==M_BAMBOO) wood=vec3(.28,.245,.133)*(.5+f*.7);
    if(k==M_TIMBER||k==M_VERMILION) {
      wood=mix(vec3(.28,.123,.073),vec3(.64,.145,.076),k==M_VERMILION?1.:0.);
      warm+=gold*(.11+.82*max(.0,.82-abs(q.y-.05)))*(1.-sky*.64);
    }
    if(k==M_BARK||k==M_TWIG||k==M_LIMB) {
      wood=vec3(.235,.165,.125)*(.25+1.35*f);
      wood=mix(wood,vec3(.24,.27,.095),smoothstep(.55,.85,f)*max(.0,n.y));
      lineLevel=.27;
    }
    rgb=wood*(ambient+warm*3.)+.095*edge*ambient+glint*.21+gold*intensity*(.04+.42*hot);
    if(k==M_CYPRESS||k==M_LACQUER) {
      rgb+=vec3(.35,.145,.045)*(.4+edge)*(.42+f)*power;
      lightness=.036*grain;
    }
    if(k==M_CEDAR) { lineLevel=.28; base=.065; }
    if(k==M_TWIG) base=.15;
  } else if(k==M_BRASS||k==M_BRONZE||k==M_GILT) {
    vec3 metal=vec3(.60,.36,.15)*(.86+.24*grain);
    rgb=metal*(ambient*(.33+.71*edge)+warm+intensity*(.57+hot*2.))+.48*glint;
    if(k==M_GILT) rgb=vec3(.19,.23,.27)*(.51+sky)+.15*edge+.74*glint;
    lineLevel=.57;
    base=.21;
  } else if(k==M_PAPER) {
    float h=q.y;
    float u=abs(q.x)>abs(q.z) ? q.z : q.x;
    float pleat=sin(h*245.)*.018;
    float fibre=fbm(vec2(u*197.,h*87.));
    float weave=(fibre-.5)*.115+(grain-.5)*.08+pleat;
    float glow=1.-.73*pow(abs(h-.025),2.)-.4*u*u;
    rgb=mix(vec3(.88,.235,.055),vec3(1.32,.98,.65),glow)+weave;
    rgb+=vec3(.04,.06,.105)*sin(glow*1.8);
    rgb*=.93+.07*sh;
    rgb*=.78+.22*abs(n.z);
    rgb*=1.-.49*smoothstep(.57,.642,abs(u));
    rgb*=1.-.27*smoothstep(.78,.942,abs(h-.034));
    emissive=glow*.88;
    base=.18+.145*glow+.16*weave;
    lightness=-.085+.065*sh;
    lineLevel=.08;
    detail=.41*grid((h-.034)*13.,.89)+.20*grid(u*12.8,.83);
  } else if(k==M_SHOJI) {
    float paper=noise(q.xy*107.)*.045+fbm(q.xy*6.)*.08;
    rgb=vec3(.31,.38,.48)*(.28+.44*sh+paper)+warm*1.4;
    rgb+=gold*(.055+.38*exp(-.28*dot(ray,ray)));
    lineLevel=0.;
    base=.102;
    lightness=.055*sh;
    detail=.095*max(grid(q.y*6.,.75),grid(q.x*5.,.75));
  } else if(k==M_FLOOR) {
    vec2 st=p.xz;
    float f=fbm(st*vec2(1.2,46.)+noise(st*vec2(.61,4.))*1.6);
    float lightTrack=exp(-abs(st.x)*1.9)*smoothstep(-.36,1.1,st.y);
    float brush=noise(st*vec2(2.,120.))-.5;
    vec3 wood=vec3(.265,.145,.11)*(.42+f+.21*grain+brush*.27);
    float foot=smoothstep(.54,1.33,length(st));
    rgb=wood*(ambient+warm*4.)+ambient*.076*sh+glint*.135;
    rgb+=gold*(.06+intensity*.49+lightTrack*(.46+brush*.38+f*.12))*power;
    rgb*=.36+.64*foot;
    base=.07+.045*f;
    lineLevel=.36;
    lightness=.035*sh+.047*lightTrack;
  } else if(k==M_TILE) {
    float f=fbm(plane*67.);
    float facet=.6+.4*noise(plane*227.);
    rgb=vec3(.195,.215,.276)*(.22+ambient*(.56+f))*facet+glint*.29;
    rgb+=edge*.126*vec3(.71,.83,1.);
    if(n.y<.12) rgb+=gold*.102;
    lineLevel=.38;
    base=.165;
  } else if(k==M_PLASTER||k==M_WINDOWS) {
    float x=(abs(n.z)>.54?q.x:q.z);
    float frame=max(grid(x*15.,1.21),grid(q.y*17.,1.13));
    float light=.70+.33*noise(vec2(x*3.,q.y*4.));
    rgb=mix(vec3(1.13,.62,.26),vec3(.39,.116,.052),frame)*light;
    if(k==M_WINDOWS) rgb=vec3(1.27,.794,.426)*light;
    emissive=.73*light;
    lineLevel=.44;
    base=.258;
    detail=frame*.32;
  } else if(k==M_FOLIAGE||k==M_PETAL||k==M_BERRY) {
    vec3 red=mix(vec3(.36,.013,.027),vec3(.988,.09,.032),vSeed);
    if(vSeed>.88) red=mix(red,vec3(1.,.39,.046),(vSeed-.88)*6.);
    float back=abs(dot(L,n));
    rgb=red*(vec3(.32,.22,.29)+ambient*.48+(.07+.86*back)*sh+warm);
    rgb+=glint*.15+edge*air*.086;
    if(k==M_BERRY) rgb=vec3(.72,.066,.016)*(.3+sh*.72)+glint;
    base=.137+.09*vSeed+.033*back;
    lineLevel=.19;
    if(k==M_PETAL) lineLevel=.35;
  } else if(k==M_LEAF) {
    float x=vData.x, y=abs(vData.y*2.-1.);
    float r=vData.z, a=vData.w;
    float fleck=fbm(plane*67.);
    float cloud=fbm(plane*5.+11.);
    float marbling=(grain-.5)*.071+.17*(fleck-.5);
    float primary=1.-smoothstep(.0,.042,y);
    float veins=x*12.4-y*(1.5-.5*x)+.32*sin(4.*x)+.037*sin(16.*y)+.08*cloud;
    float secondary=grid(veins,1.7)*(1.-y*.68);
    float network=grid(veins*3.+y*1.2+noise(plane*21.)*.45,1.);
    float tissue=primary*.48+secondary*.45+network*.115;
    float rim=smoothstep(.79,1.,y)*(.36+fleck*.66);
    vec3 red=mix(vec3(.49,.011,.018),vec3(1.11,.185,.032),clamp(.35*cloud+.25*fleck+.4*x+.22*y,0.,1.));
    red+=vec3(.176,.081,.013)*(cloud+.5*fleck+marbling-1.);
    red*=.57+.46*abs(n.z)+marbling+.145*sh;
    red+=vec3(.28,.205,.08)*(tissue+.59*rim)+vec3(.18,.027,.009)*x*abs(n.y);
    red+=glint*.11+vec3(.085,.037,.022)*edge;
    float stripe=smoothstep(.544,.551,r)*(1.-smoothstep(.676,.684,r));
    vec3 washi=mix(vec3(.89,.08,.031),vec3(.98,.818,.643),stripe);
    washi=mix(washi,vec3(.145,.028,.027),smoothstep(.988,.992,r));
    float ribs=grid(a*42.,2.);
    washi*=.71+.26*abs(n.z)+marbling-.24*ribs;
    washi*=.36+ambient*.7+warm*.85;
    washi+=glint*.2;
    rgb=mix(red,washi,smoothstep(.24,.84,fan));
    lineLevel=.082;
    base=.15+.137*abs(n.z);
    detail=mix(tissue*.78+rim*.29+grid(x*22.,1.)*.16, .52*ribs+.27*grid(r*15.,1.),fan);
    emissive=.12*(1.-fan);
  } else if(k==M_RIBS) {
    rgb=mix(vec3(.3,.122,.046),vec3(1.,.41,.095),leaf);
    rgb*=.37+.85*ambient;
    rgb+=glint*.32;
    base=.29;
    lineLevel=.57;
  } else if(k==M_WATER) {
    float top=pow(max(.0,dot(n,normalize(vec3(-.35,.5,.85)))),36.);
    float bottom=pow(max(.0,dot(n,normalize(vec3(.34,-.59,.65)))),12.);
    rgb=vec3(.51,.09,.045)*(.32+abs(n.y))+.41*edge+vec3(.65,.14,.045)*bottom+top;
    emissive=top;
    base=.24;
    lineLevel=.19;
  } else if(k==M_FERN||k==M_SHRUB||k==M_MOSS) {
    vec3 green=mix(vec3(.038,.108,.032),vec3(.27,.41,.061),noise(q.xz*14.));
    rgb=green*(ambient+warm*1.22)+glint*.36+edge*vec3(.023,.054,.053);
    rgb+=air*.085*(sh*.6+.3);
    lineLevel=.19;
    base=.089;
  } else if(k==M_FLAME) {
    rgb=vec3(1.42,.97,.59)+.1*sin(uTime*4.+q.y*26.);
    emissive=1.;
    base=.61;
  } else if(k==M_RIDGE||k==M_PINE) {
    rgb=(vec3(.044,.081,.117)+vec3(.071,.081,.096)*(direct+sky*.16))*mix(1.,.47,garden);
    if(k==M_PINE) rgb*=.6+.55*vSeed;
    lineLevel=.11;
    base=.066;
  } else if(k==M_MOON) {
    rgb=vec3(1.09,1.065,.977)*(.88+.18*noise(n.xy*3.));
    emissive=.95;
    base=.58;
    lineLevel=.11;
  } else {
    vec2 stonePlane=q.xy+q.zy*.591+q.zx*.335;
    float f=fbm(stonePlane*6.7);
    float flake=fbm(stonePlane*75.);
    float speckle=grain-.5;
    float granite=.89+(f-.5)*.81+(flake-.5)*.87+speckle*.31;
    float moss=smoothstep(.61,.79,.55*f+.37*flake+.56*n.y+speckle*.15);
    vec3 rock=mix(vec3(.437,.409,.392)*granite,vec3(.21,.31,.045)*(.3+flake+.39*grain),moss);
    if(k==M_SLATE) rock=vec3(.254,.293,.322)*granite;
    if(k==M_SOIL) rock=vec3(.106,.104,.073)*granite;
    rgb=rock*(ambient+warm*1.23)+glint*(.53-.41*moss)*granite*granite;
    rgb+=gold*intensity*(hot*.31+.16*granite);
    if(k==M_SOIL||k==M_SLATE) rgb*=.69;
    base=.119;
    lineLevel=.25;
  }

  vec3 proximity=vEdge/max(fwidth(vEdge),vec3(.0001));
  float mesh=1.-smoothstep(.0,.83*uRatio,min(proximity.x,min(proximity.y,proximity.z)));
  float graphite=base+lightness+sky*.056+.078*direct+.046*edge;
  float line=clamp(lineLevel*mesh+detail,0.,.85);
  graphite+=line*.72;
  vec3 silver=vec3(.947,.98,1.)*graphite;
  float haze=1.-exp(-max(dist-9.,0.)*mix(.045,.078,garden));
  if(k==M_MOON) haze=.0;
  if(k==M_PINE||k==M_RIDGE||k==M_BOULDER) {
    float cloud=fbm(vec2(p.x*.38+uTime*.011,p.y*1.2)+p.z*.3);
    float fog=smoothstep(.03,.92,cloud)*smoothstep(2.,-2.4,p.y+.03*dist);
    haze=clamp(haze+.34*fog,0.,1.);
  }
  vec3 fogTint=air*(.83+.16*p.y/max(dist*.4,1.));
  rgb=mix(rgb,fogTint,haze);
  silver=mix(silver,vec3(.31,.321,.336),haze);
  vec3 col=mix(silver,rgb,uLight);
  gl_FragColor=vec4(max(col,vec3(0.)),emissive*uLight);
}
