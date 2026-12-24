uniform float uTime;
uniform float uLight;
uniform float uRatio;
uniform vec4 uMotion;
uniform vec4 uEvening;
uniform vec3 uWarm;
uniform vec3 uMoon;
uniform bool uShadowPass;
uniform sampler2D uShadow;
uniform sampler2D uPathShadow;
uniform mat4 uPathMatrix;
uniform sampler2D uBark;
uniform sampler2D uSoil;
uniform sampler2D uVeins;
uniform mat4 uGardenInverse;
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
float squared(vec2 p) {
  return dot(p,p);
}
// Perturb the actual surface normal by the screen-space gradient of the
// height field. This works across the uneven stones without a UV tangent.
vec3 relief(vec3 p, vec3 n, float height) {
  vec3 dx=dFdx(p),dy=dFdy(p);
  vec3 rx=cross(dy,n),ry=cross(n,dx);
  float det=dot(dx,rx);
  vec3 grad=dFdx(height)*rx+dFdy(height)*ry;
  return normalize(n-grad*sign(det)/max(abs(det),.0000001));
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
float veranda(vec3 wp){
  vec3 p=(uPathMatrix*vec4(wp,1.)).xyz*.5+.5;
  if(any(greaterThan(abs(p-.5),vec3(.497))))return 0.;
  float f=0.;
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
    float z=texture2D(uPathShadow,p.xy+vec2(float(i),float(j))*.00183).x;
    f+=smoothstep(-.0014,.0014,z-p.z+.00125);
  }
  return f/9.;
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
  float edge=pow(max(0.,1.-abs(dot(n,eye))),3.);
  float glint=pow(max(dot(n,normalize(L+eye)),0.),45.)*sh;
  vec3 air=mix(vec3(.26,.41,.61),vec3(.031,.107,.183),garden*.71+night*.29);
  vec3 ambient=vec3(.25,.38,.57)*sky+vec3(.47,.58,.74)*direct;
  ambient+=vec3(.125,.12,.17)+edge*.07;
  // The last cool skylight drains from the paper and moss. What remains
  // is the directional moon and the flame under the stone cap.
  vec3 gardenPos=(uGardenInverse*vec4(p,1.)).xyz;
  vec2 shaftUV=gardenPos.xz+vec2(.659,.365)*(gardenPos.y-1.19)+vec2(.234,-.135);
  float shafts=exp(-squared(shaftUV*vec2(1.77,1.25)));
  float moonlit=garden*shafts*(.26+1.07*sh);
  float pool=smoothstep(.37,1.,garden)*exp(-squared((gardenPos.xz+vec2(2.26,.26))*vec2(.697,.772)));
  float clear=.0;
  if(pool>.001)clear=veranda(p+n*.006);
  float path=pool*(.124+.876*clear);
  vec3 dusk=mix(vec3(.71,.93,1.16),vec3(.35,.56,.77),night);
  vec3 zenith=vec3(.65,.856,1.15);
  ambient*=mix(vec3(1.),dusk,garden);
  ambient+=garden*vec3(.015,.069,.122)*sky*(1.-.53*night);
  ambient+=zenith*moonlit*(.5+1.05*max(dot(n,L),.0));
  ambient+=path*vec3(.284,.317,.41)*sky;
  vec3 ray=uWarm-p;
  float d=length(ray);
  float facing=max(dot(n,normalize(ray)),0.);
  float power=mix((1.-roof)*(1.-approach),.386+.217*night+.025*sin(uTime*3.),garden);
  float intensity=power/(.21+3.8*d*d);
  // The stone hood, pedestal and chamber shield the garden flame.
  if(garden>.0) {
    float sep=length(gardenPos.xz);
    float litRim=smoothstep(.0,.36,n.y)*exp(-abs(gardenPos.y-.053)*11.);
    intensity*=mix(1.,.11+1.3*exp(-.5*abs(gardenPos.y-.407))*(1.-smoothstep(.176,.63,sep))+.86*litRim,garden);
  }
  vec3 gold=vec3(1.,.47,.168);
  vec3 warm=gold*intensity*(.48+facing*1.45);
  vec3 porch=normalize(vec3(-.579,1.,.599));
  warm+=path*vec3(1.,.356,.11)*(.144+.81*max(.0,dot(n,porch)))*(.8+.28*night);
  float hot=pow(max(0.,dot(n,normalize(eye+normalize(ray)))),20.);

  float emissive=0.;
  float detail=0.;
  float lineLevel=.64;
  float base=.13;
  float lightness=.0;
  vec2 plane=q.xy+q.z*vec2(.89,.29);
  vec3 rgb=vec3(.25)*ambient;
  float grain=noise(plane*240.);

  if(k==M_CYPRESS||k==M_LACQUER||k==M_CEDAR||k==M_TIMBER||k==M_VERMILION||k==M_BAMBOO||k==M_TWIG||k==M_BARK||k==M_LIMB||k==M_BENCH||k==M_SUGI||k==M_BINDING) {
    vec2 along=vec2(q.x+q.z,q.y);
    if((k==M_CYPRESS||k==M_LACQUER)&&(abs(q.y)>.911||abs(abs(q.y)-.764)<.039))
      along=along.yx;
    float pattern=noise(along*vec2(9.3,.772))*2.;
    float f=fbm(along*vec2(56.,2.9)+pattern);
    vec3 wood=vec3(.258,.135,.083)*(.48+.84*f+.15*grain);
    if(k==M_LACQUER||k==M_CEDAR) wood*=.57;
    if(k==M_BAMBOO) wood=vec3(.28,.245,.133)*(.5+f*.7);
    if(k==M_TIMBER||k==M_VERMILION) {
      wood=mix(vec3(.168,.081,.059),vec3(.37,.098,.054),k==M_VERMILION?1.:0.);
      float window=pow(1.-abs(fract((q.y+.818)*1.691)-.36),3.);
      warm+=gold*(.126+.293*window)*(1.-sky*.41);
    }
    if(k==M_BARK||k==M_TWIG||k==M_LIMB) {
      vec2 barkUV=(q.xy+q.z*vec2(.86,.4))*vec2(3.2,1.95);
      vec4 bark=texture2D(uBark,barkUV);
      vec3 tangent=normalize(cross(n,abs(n.y)<.96?vec3(0,1,0):vec3(0,0,1)));
      vec3 bn=normalize(mat3(tangent,cross(n,tangent),n)*(bark.gba*2.-1.));
      float diffuse=max(dot(bn,L),0.)*sh;
      wood=vec3(.188,.126,.101)*(.14+1.28*f)*pow(bark.r*2.15,2.8);
      wood=mix(wood,vec3(.26,.286,.091),smoothstep(.48,.82,f)*max(.0,bn.y));
      wood*=.51+.95*diffuse;
      edge*=.52;
      glint=pow(max(dot(bn,normalize(eye+L)),0.),27.)*sh;
      lineLevel=.27;
    }
    rgb=wood*(ambient+warm*3.)+.095*edge*ambient+glint*.21+gold*intensity*(.04+.42*hot);
    if(k==M_TIMBER||k==M_VERMILION) {
      rgb=mix(rgb,vec3(.106,.154,.227),.124);
      rgb+=.041*vec3(.59,.23,.112)*grain;
    }
    if(k==M_CYPRESS||k==M_LACQUER) {
      rgb+=vec3(.187,.092,.035)*(.32+edge)*(.42+f)*power;
      rgb+=gold*power*.08*(1.-smoothstep(.5,1.12,abs(q.y)));
      rgb*=.86+.075*grain;
      lightness=.036*grain;
    }
    if(k==M_SUGI)rgb=wood*vec3(1.,.82,.6)*(.23+ambient)+gold*.21*(.3+f)*edge;
    if(k==M_BENCH)rgb=wood*(ambient*.8+warm)+zenith*(edge*.08+.45*glint)*(.5+grain);
    if(k==M_BINDING)rgb=vec3(.143,.038,.016)*(.7+warm+ambient);
    if(k==M_CEDAR) { lineLevel=.28; base=.065; rgb*=.51; }
    if(k==M_TWIG) base=.15;
  } else if(k==M_BRASS||k==M_BRONZE||k==M_GILT) {
    vec3 metal=vec3(.60,.36,.15)*(.86+.24*grain);
    rgb=metal*(ambient*(.33+.71*edge)+warm+intensity*(.57+hot*2.))+.48*glint;
    if(k==M_GILT) rgb=vec3(.19,.23,.27)*(.51+sky)+.15*edge+.74*glint;
    if(k==M_BRONZE)rgb=metal*(ambient*.36+warm*.54)+gold*intensity*(.027+hot*.76)+.39*glint;
    lineLevel=.57;
    base=.21;
  } else if(k==M_PAPER) {
    float h=q.y;
    float u=abs(q.x)>abs(q.z) ? q.z : q.x;
    float pleat=sin(h*245.)*.018;
    float fibre=fbm(vec2(u*197.,h*87.));
    float weave=(fibre-.5)*.14+(grain-.5)*.091+pleat;
    float across=1.-smoothstep(.30,.59,abs(n.z));
    float glow=1.-.61*pow(abs(h+.013),2.)-.37*u*u;
    float threads=noise(vec2(u*353.,h*24.));
    float pulped=fbm(vec2(u*6.,h*4.));
    glow+=.028*(threads-.6)+.063*(pulped-.6);
    glow-=.142*across;
    rgb=mix(vec3(.711,.173,.042),vec3(1.15,.783,.484),glow)+weave;
    rgb+=vec3(.043,.113,.143)*smoothstep(.61,1.,glow);
    float contour=.092*exp(-abs(abs(u)-.382)*36.)+.115*exp(-abs(h-.757)*33.);
    rgb*=1.-contour;
    rgb*=.93+.07*sh;
    rgb*=.78+.22*abs(n.z);
    rgb*=1.-.49*smoothstep(.57,.642,abs(u));
    rgb*=1.-.27*smoothstep(.78,.942,abs(h-.034));
    emissive=glow*.584;
    base=.133+.184*glow+.16*weave;
    lightness=-.085+.065*sh;
    lineLevel=.08;
    detail=.34*grid((h-.034)*13.,.89)+.232*grid(u*12.8,.83);
    detail+=.071*grid((h+u)*12.,.61);
    lightness-=.076*across;
  } else if(k==M_SHOJI) {
    float paper=noise(q.xy*107.)*.045+fbm(q.xy*6.)*.08;
    float lantern=exp(-.66*squared(q.xy-vec2(-.72,1.66)))+exp(-1.41*squared(q.xy-vec2(-.64,-.6)));
    rgb=vec3(.25,.32,.45)*(.12+.32*sh+paper)+warm*.82;
    rgb+=gold*(.61*lantern*(.62+sh*.48)+.146*exp(-.28*dot(ray,ray)));
    lineLevel=0.;
    base=.102;
    lightness=.055*sh;
    detail=.095*max(grid(q.y*6.,.75),grid(q.x*5.,.75));
  } else if(k==M_FELT) {
    vec2 st=p.xz-uWarm.xz;
    float fiber=noise(plane*420.)*.39+noise(p.xz*109.)*.27+fbm(p.xz*8.)*.34;
    float foot=smoothstep(.59,1.12,length(st));
    float sheen=exp(-.54*squared((st-vec2(-.02,.58))*vec2(.83,1.43)));
    float spill=exp(-1.2*squared((st-vec2(0.,.79))*vec2(.83,1.3)));
    rgb=vec3(.406,.012,.042)*(.09+ambient*.42+warm*2.15+sheen*.35+spill*.64);
    rgb+=vec3(.09,.024,.038)*(.29+sky)*fiber;
    rgb*= (.13+.87*foot)*(.6+.75*fiber)*(.52+.48*power);
    base=.096+.046*sheen;
    lineLevel=.07;
    detail=.08*grid(p.x*19.,.44);
  } else if(k==M_FLOOR) {
    vec2 st=p.xz;
    float f=fbm(st*vec2(1.2,46.)+noise(st*vec2(.61,4.))*1.6);
    float brush=noise(st*vec2(2.,120.))-.5;
    float lightTrack=exp(-abs(st.x)*2.1)*smoothstep(-.36,1.1,st.y);
    vec3 wood=vec3(.18,.096,.067)*(.36+f+.21*grain+brush*.32);
    float foot=smoothstep(.57,1.26,length(st));
    // Project the lamp's reflection along the view ray on the polished planks.
    vec3 reflected=reflect(-eye,vec3(.0,1.,.0));
    float depth=(uWarm.z+.28-p.z)/min(-.001,reflected.z);
    vec3 qHit=p+reflected*depth-uWarm;
    float bright=smoothstep(.0,.48,depth)*(1.-smoothstep(.65,1.1,abs(qHit.y)));
    bright*=1.-smoothstep(.51,.97,abs(qHit.x)+brush*.26);
    float strip=.17+.31*brush+.413*f*f;
    rgb=wood*(ambient+warm*4.)+ambient*.049*sh+glint*.13;
    rgb+=gold*(.013+intensity*.36+lightTrack*(.26+brush*.38+f*.09)+bright*strip)*power;
    rgb*=.276+.724*foot;
    rgb*=1.-.27*smoothstep(.21,.26,abs(q.z));
    base=.081+.034*f;
    lineLevel=.295;
    lightness=.021*sh+.062*lightTrack+.033*bright;
  } else if(k==M_GABLE) {
    float lit=1.-smoothstep(.875,1.02,abs(q.x-.05));
    lit*=smoothstep(-2.45,-2.42,q.y)*(1.-smoothstep(-1.52,-1.48,q.y));
    float lattice=max(grid(q.x*6.,1.39),grid(q.y*5.,1.29));
    rgb=mix(vec3(.268,.214,.202)*ambient,vec3(1.26,.69,.382)*(.64+.26*grain)*(1.-lattice*.87),lit);
    emissive=.83*lit;
    base=.16;
  } else if(k==M_KAWARA||k==M_CREST) {
    // Sky highlights travel along the curved rows of glazed clay.
    float gloss=pow(max(dot(reflect(-eye,n),normalize(vec3(.36,.84,-.357))),.0),16.);
    rgb=vec3(.128,.172,.235)*ambient*(.84+grain*.26);
    rgb+=zenith*(.37*glint+.38*edge+.4*gloss)*(.74+.26*sh);
    if(k==M_CREST)rgb+=gold*(.31+grain*.226+edge*.46);
    base=.112;
    lineLevel=.15;
  } else if(k==M_TILE) {
    float f=fbm(plane*67.);
    float facet=.63+.37*noise(plane*227.);
    vec2 xz=abs(q.x)>abs(q.z)?q.zx:q.xz;
    float radial=xz.x/(1.14+abs(xz.y)*.18);
    float roll=radial*25.;
    float rake=abs(xz.y)*14.;
    float ridge=.5+.5*cos(roll*6.283);
    float grooves=grid(rake,.96);
    vec3 s=relief(p,n,.0045*ridge-.002*grooves+f*.0016);
    float shine=pow(max(dot(s,normalize(eye+L)),0.),18.);
    rgb=vec3(.133,.176,.249)*(.18+ambient*(.49+f))*facet;
    rgb*=.58+.66*ridge-.26*grooves;
    rgb+=zenith*(edge*.072+(.06+.72*shine)*ridge*sh);
    if(n.y<.12)rgb+=gold*.089;
    lineLevel=.38;
    base=.165;
  } else if(k==M_PLASTER||k==M_WINDOWS) {
    float x=(abs(n.z)>.54?q.x:q.z);
    float frame=max(grid(x*15.,1.21),grid(q.y*17.,1.13));
    float panel=1.-pow(abs(fract((q.y+.822)*1.691)-.39)*1.8,2.);
    float interior=fbm(vec2(x*5.,q.y*6.3)+n.xz*1.91);
    float light=.41+.47*interior+.18*panel;
    light*=.8+.24*smoothstep(.21,.74,interior);
    light*=1.-.22*step(.4,abs(n.x));
    rgb=mix(vec3(1.38,.766,.367),vec3(.437,.21,.111),frame*.75)*light;
    if(k==M_WINDOWS) rgb=vec3(.327,.137,.071)*light;
    emissive=.77*light;
    lineLevel=.44;
    base=.258;
    detail=frame*.32;
  } else if(k==M_FOLIAGE||k==M_ACER||k==M_PETAL||k==M_BERRY) {
    vec3 red=mix(vec3(.27,.009,.022),vec3(.965,.071,.024),vSeed);
    if(vSeed>.91) red=mix(red,vec3(1.,.354,.04),(vSeed-.91)*6.);
    float back=abs(dot(L,n));
    vec2 sunplane=p.xy+p.z*vec2(-.62,.71);
    float fleck=fbm(sunplane*1.08+vec2(7.,3.));
    float spot=smoothstep(.33,.714,fleck+.19*(vSeed-.5));
    float transmit=spot*(.29+.71*sh);
    rgb=red*(vec3(.169,.13,.193)+ambient*.22+(.11+1.38*back)*transmit+warm);
    rgb+=zenith*((.08+.31*spot)*glint+edge*.05+transmit*.053*back);
    rgb+=vec3(.47,.034,.016)*pow(transmit,3.)*(.32+.68*back);
    rgb*=.57+.72*grain;
    emissive=.122*transmit*back;
    if(k==M_BERRY) rgb=vec3(.72,.066,.016)*(.3+sh*.72)+glint;
    if(k==M_PETAL)rgb+=vec3(.24,.025,.014)*(.3+back)*(.62+spot);
    base=.088+.065*vSeed+.024*back;
    lineLevel=.19;
    if(k==M_PETAL) lineLevel=.35;
  } else if(k==M_LEAF||k==M_SCARLET) {
    if(k==M_SCARLET) fan=0.;
    float x=vData.x, y=abs(vData.y*2.-1.);
    float r=vData.z, a=vData.w;
    // The two UV components run along and across each of the seven lobes.
    // Small collateral veins branch off the midribs, with finer capillaries
    // following the local flow and interrupting the transmitted light.
    vec2 leafUV=vec2(x,y);
    float lobe=floor(a*7.);
    vec2 quadrant=.5*vec2(mod(lobe,2.),mod(floor(lobe*.5),2.));
    vec3 veinSample=texture2D(uVeins,quadrant+vec2(.001,.003)+vec2(.498,.494)*vec2(x,vData.y)).rgb;
    float fleck=fbm(plane*80.);
    float cloud=fbm(plane*3.8+11.);
    float marbling=(grain-.5)*.085+.17*(fleck-.5);
    float primary=1.-smoothstep(.002,.057-.032*x,y);
    float veinId=floor(x*11.-y);
    float arc=.113*sin(12.*x)+.072*sin(7.*y+veinId*.125)+.091*cloud;
    float veins=x*12.6-y*(1.22-.58*x)-.63*y*y+arc;
    float width=abs(fract(veins+.5)-.5);
    float line=1.-smoothstep(.0,.009+.017*(1.-y)+.63*fwidth(veins),width);
    float secondary=line*(1.-y*.61)*(1.-smoothstep(.84,1.,x));
    float veinT=fract(veins+.5)-.5;
    float flow=(y*6.+x*7.+.15*noise(leafUV*45.))-.86*abs(veinT);
    float network=grid(flow,.73)*(1.-.85*abs(veinT)*2.)*smoothstep(.008,.052,width);
    float capillary=grid(veins*3.+y*1.2+noise(plane*21.)*.45,.62);
    float vascular=smoothstep(.02,.71,veinSample.b);
    float spot=1.-smoothstep(.06,.71,veinSample.r+veinSample.b);
    float tissue=primary*.38+secondary*.28+network*.124+capillary*.093+vascular*.65;
    float rim=smoothstep(.83,1.,y)*(.31+fleck*.70);
    float curl=.74+.26*dot(n,normalize(vec3(-.55,.38,.82)));
    float flecks=pow(max(.0,(fleck-.38)*1.58),3.);
    float thin=clamp(.04+.52*cloud+.19*x+.26*y+.49*(fleck-.5),0.,1.);
    float sunspot=fbm(plane*1.48+8.+.12*uEvening.z);
    float backlit=smoothstep(.28,.79,sunspot+.12*sky+.05*x);
    float dapple=smoothstep(.18,.76,cloud+.34*(sunspot-.5)+.39*(x-.41)+.13*(y-.5));
    float translucence=clamp(thin+.44*(dapple-.5)+.22*(backlit-.5),.0,1.);
    vec3 red=mix(vec3(.205,.005,.031),vec3(.92,.112,.033),translucence);
    red+=vec3(.165,.111,.018)*smoothstep(.63,.96,thin);
    red*=.4+.33*curl+.13*sh+.54*marbling+.19*backlit;
    red+=vec3(.379,.245,.071)*(tissue+.61*rim)+vec3(.11,.019,.004)*x*abs(n.y);
    red*=1.-.55*spot;
    red+=vec3(.129,.061,.012)*max(.0,veinSample.g-.33)*2.;
    red-=.15*vec3(1.,.14,.085)*(.38*primary+.65*exp(-8.*width)+flecks);
    red+=glint*.115+vec3(.073,.073,.09)*edge;
    red+=vec3(.077,.065,.105)*pow(max(0.,dot(n,normalize(vec3(-.45,.35,1.)))),26.)*(.22+.8*fleck);
    float stripe=smoothstep(.544,.551,r)*(1.-smoothstep(.676,.684,r));
    vec3 washi=mix(vec3(.835,.085,.048),vec3(.964,.824,.707),stripe);
    washi=mix(washi,vec3(.145,.028,.027),smoothstep(.988,.992,r));
    float ribs=grid(a*42.,2.);
    washi*=.71+.26*abs(n.z)+marbling-.24*ribs;
    washi*=.31+ambient*.69+warm*.84;
    washi+=glint*.2+zenith*edge*.093+gold*pool*(.047+.062*r);
    washi+=pool*vec3(.34,.03,.006)*(.44+.56*clear)*(1.-stripe);
    washi*=.69+.31*smoothstep(.0,.48,r);
    rgb=mix(red,washi,smoothstep(.24,.84,fan));
    lineLevel=.082;
    base=.15+.137*abs(n.z);
    detail=mix(tissue*.78+rim*.29+grid(x*22.,1.)*.16, .52*ribs+.27*grid(r*15.,1.),fan);
    emissive=.09*dapple*(1.-fan);
    if(k==M_SCARLET) {
      lineLevel=.33;
      detail=.45*max(secondary,primary)+.065*rim;
      rgb*=.69+.36*abs(n.z);
    }
  } else if(k==M_RIBS) {
    rgb=mix(vec3(.249,.112,.046),vec3(.872,.363,.114),leaf);
    rgb*=.32+.7*ambient;
    rgb=mix(rgb,vec3(.353,.133,.058)*(.4+warm+ambient),fan);
    rgb+=glint*.21;
    base=.29;
    lineLevel=.57;
  } else if(k==M_WATER) {
    // Convex drops reflect the cool sky on top and focus the warm
    // transmitted light into a small caustic along their lower edge.
    vec3 reflected=reflect(-eye,n);
    float top=pow(max(.0,dot(n,normalize(vec3(-.39,.43,.87)))),87.);
    float bottom=pow(max(.0,dot(n,normalize(vec3(.24,-.55,.69)))),15.);
    float gleam=pow(max(.0,dot(n,normalize(vec3(.16,.41,.89)))),145.);
    float fresnel=.054+.94*pow(1.-abs(dot(n,eye)),3.);
    vec3 env=mix(vec3(.034,.071,.12),vec3(.54,.67,.89),smoothstep(.01,.93,reflected.y));
    rgb=mix(vec3(.734,.127,.053)*(.68+.37*abs(n.y)),env,fresnel+.28*smoothstep(.05,.8,n.y));
    rgb+=vec3(.105,.164,.217)*pow(max(.0,dot(n,normalize(vec3(-.24,.56,.88)))),11.);
    rgb+=vec3(.92,.481,.217)*bottom+1.4*top+.57*gleam;
    emissive=top;
    base=.24;
    lineLevel=.19;
  } else if(k==M_FERN||k==M_SHRUB||k==M_MOSS||k==M_GOLDEN||k==M_GRASS) {
    float fleck=noise(q.xz*16.+q.y*6.);
    float tip=max(0.,dot(n,normalize(vec3(-.5,.83,.65))));
    vec3 green=mix(vec3(.016,.078,.061),vec3(.137,.309,.126),fleck);
    if(k==M_GOLDEN)green=mix(vec3(.059,.13,.033),vec3(.47,.343,.063),fleck);
    if(k==M_MOSS)green=mix(vec3(.067,.17,.029),vec3(.371,.522,.081),fleck);
    rgb=green*(ambient+warm*1.03)+zenith*(glint*.45+.13*edge*tip)*(.36+sky*.57);
    rgb+=vec3(.026,.167,.205)*pow(tip,5.)*sh*(.7+.64*grain);
    rgb+=air*.06*(sh*.6+.3);
    if(k==M_MOSS)rgb*=.74+.61*grain;
    else rgb*=.85+.24*grain;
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
  } else if(k==M_SILK) {
    rgb=mix(vec3(.52,.188,.083),vec3(1.,.674,.367),noise(q.xy*3.8));
    rgb*=(.8+.2*grain)*(.76+.41*night);
    emissive=.51+.26*night;
    base=.26;
    lineLevel=.35;
  } else if(k==M_WICK) {
    rgb=vec3(.955,.563,.284)*(.46+.62*abs(dot(n,eye)));
    emissive=1.;
    base=.28;
    lineLevel=.33;
  } else if(k==M_MOON) {
    rgb=vec3(1.09,1.065,.977)*(.88+.18*noise(n.xy*3.));
    emissive=.95;
    base=.58;
    lineLevel=.11;
  } else if(k==M_SOIL||k==M_GRAVEL) {
    vec2 st=q.xz*.476;
    vec4 soil=texture2D(uSoil,st);
    vec4 lod=texture2D(uSoil,st*1.73+vec2(.347,.36));
    n=relief(p,n,soil.a*.095+lod.a*.021+(grain-.5)*.003);
    float high=pow(max(dot(n,normalize(eye+L)),0.),28.);
    float wet=pow(max(dot(n,normalize(eye+vec3(-.26,.46,-.88))),0.),19.);
    vec3 earth=soil.rgb*(.35+lod.rgb)*(.56+.64*soil.a);
    if(k==M_GRAVEL)earth=mix(vec3(.173,.143,.127),vec3(.32,.315,.285),grain);
    rgb=earth*(ambient*.49+warm*.83)*(.35+.76*max(dot(n,L),0.));
    rgb+=zenith*(.32*high*sh+.18*wet)*(.27+.78*path);
    rgb+=gold*path*(.047*soil.a+.342*wet);
    rgb*=.58+.49*grain;
    base=.116;
    lineLevel=.15;
  } else {
    vec2 stonePlane=q.xy+q.zy*.591+q.zx*.335;
    float f=fbm(stonePlane*6.7);
    float flake=fbm(stonePlane*75.);
    float speckle=grain-.5;
    float granite=.89+(f-.5)*.81+(flake-.5)*.87+speckle*.31;
    float moss=smoothstep(.62,.796,.55*f+.37*flake+.56*n.y+speckle*.15);
    if(k==M_ROCK&&q.y>.67) moss=smoothstep(.49,.705,.93*f+.24*flake+.47*n.y+speckle*.15);
    if(k==M_ROCK&&q.y>-.14&&q.y<.6)moss=0.;
    float damp=smoothstep(.27,.74,flake);
    n=relief(p,n,.058*f+.007*flake+.0013*grain);
    vec3 rock=mix(vec3(.431,.421,.412)*granite,vec3(.16,.281,.056)*(.35+flake+.53*grain),moss);
    if(k==M_SLATE) rock=vec3(.254,.293,.322)*granite;
    float pocket=1.-smoothstep(.169,.28,length(q.xz));
    rgb=rock*(ambient+warm*.93)+glint*(.53-.41*moss)*granite*granite;
    if(k==M_ROCK) {
      float rim=pow(max(dot(n,normalize(eye+L)),.0),23.);
      float fire=pow(max(dot(n,normalize(eye+normalize(ray))),.0),18.);
      rgb+=gold*intensity*(.162*granite+.86*fire);
      rgb+=gold*exp(-abs(q.y-.041)*31.)*max(n.y,.0)*(.18+.7*granite)*(.71+.29*night);
      rgb+=zenith*(.08*edge+.37*rim*sh)*(.12+1.14*damp)*(.64+moonlit);
      rgb*=.68+.21*pocket+.24*moonlit;
    }
    if(k==M_BOULDER) rgb*=.45;
    if(k==M_SLATE) rgb+=vec3(.039,.051,.072)*(.3+sky)*f;
    rgb+=gold*intensity*(hot*.23+.108*granite);
    if(k==M_SLATE) rgb*=.74;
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
  if(k==M_WICK) haze*=.3;
  if(k==M_PINE||k==M_RIDGE||k==M_BOULDER) {
    float cloud=fbm(vec2(p.x*.38+uTime*.011,p.y*1.2)+p.z*.3);
    float fog=smoothstep(.03,.92,cloud)*(1.-smoothstep(-2.4,2.,p.y+.03*dist));
    haze=clamp(haze+.34*fog,0.,1.);
  }
  vec3 fogTint=air*(.83+.16*p.y/max(dist*.4,1.));
  rgb=mix(rgb,fogTint,haze);
  silver=mix(silver,vec3(.31,.321,.336),haze);
  // Light spreads over surfaces at slightly different times according to
  // their height, proximity to the lamp and depth. Endpoints remain exact.
  float shade=clamp(.5+.19*tanh(p.y)+.19*tanh((dist-8.)*.61)+.16*(1.-sh),0.,1.);
  if(k==M_PAPER||k==M_FLAME||k==M_PLASTER) shade*=.33;
  float local=smoothstep(.39*shade,.61+.39*shade,uLight);
  float trace=4.*local*(1.-local);
  vec3 col=mix(silver,rgb,local);
  col+=.106*trace*line*vec3(1.,.88,.71);
  float edgeWeight=1.;
  if(k==M_BARK||k==M_TWIG||k==M_BAMBOO||k==M_CEDAR||k==M_SHOJI) edgeWeight=.52;
  if(k==M_FOLIAGE||k==M_BERRY||k==M_SHRUB||k==M_FERN||k==M_ACER) edgeWeight=.38;
  if(k==M_RIDGE||k==M_PINE||k==M_BOULDER||k==M_MOSS||k==M_SOIL) edgeWeight=.093;
  if(k==M_PETAL)edgeWeight=.73;
  gl_FragColor=vec4(max(col,vec3(0.)),.333*edgeWeight+.666*emissive*local);
}
