uniform bool uDirect;
uniform float uRatio;
uniform float uTime;
uniform float uLight;
uniform float uMacro;
uniform int uZone;
uniform int uRegion;
uniform int uSelected;
uniform sampler2D uProbe;
uniform sampler2D uWashi;
varying vec3 p;
varying vec3 n;
varying vec3 bary;
float hash(vec2 uv){
  vec3 x=fract(vec3(uv.xyx)*vec3(.1031,.103,.0973));
  x+=dot(x,x.yzx+33.33);
  return fract((x.x+x.y)*x.z);
}
float noise(vec2 p){
  vec2 h=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(h),hash(h+vec2(1,0)),f.x),mix(hash(h+vec2(0,1)),hash(h+1.),f.x),f.y);
}
float fbm(vec2 p){
  mat2 m=mat2(1.69,1.22,-1.22,1.69);
  float f=.51*noise(p);
  p=m*p+4.7;
  f+=.28*noise(p);
  p=m*p+3.56;
  f+=.14*noise(p);
  return f+.07*noise(m*p);
}
vec3 reflection(vec3 r,float blur){
  vec2 uv=vec2(atan(r.x,-r.z)*.159154943,asin(clamp(r.y,-1.,1.))*.318309886)+.5;
  return textureLod(uProbe,uv,blur).rgb;
}
void main(){
  vec3 eye=normalize(cameraPosition-p);
  vec3 flatN=normalize(cross(dFdx(p),dFdy(p)));
  vec3 smoothN=normalize(n);
  if(dot(flatN,eye)<0.)flatN=-flatN;
  if(dot(smoothN,flatN)<0.)smoothN=-smoothN;
  float turn=smoothstep(.766,.956,dot(smoothN,flatN));
  vec3 N=normalize(mix(flatN,smoothN,turn));
  vec3 key=normalize(vec3(-.42,.59,-.64));
  vec3 warm=vec3(1.,.47,.17);
  vec3 blue=vec3(.48,.672,.885);
  vec3 l=vec3(-p.x,-p.y+.008,-p.z);
  float d=length(l);
  vec3 L=l/d;
  float rim=pow(1.-clamp(dot(eye,N),0.,1.),3.);
  float moon=max(0.,dot(N,key));
  float flicker=1.+.021*sin(uTime*1.81)+.012*sin(uTime*3.87+.4);
  vec2 plane=uZone==4?p.xz:p.xy+p.z*vec2(.617,.287);
  float cell=fbm(plane*vec2(227.,208.));
  float fiber=noise(plane*1483.);
  float smoke=fbm(plane*47.);
  float radial=length(p.xz);
  float light=0.;
  vec3 shade;
  if(uZone==1){
    // Six original Cycles emission bakes share a strip. Reconstruct
    // the local planar UV from the radius of each folded paper face.
    float theta=atan(-p.z,p.x)-.213;
    float facet=floor(theta*.95492966);
    float offset=theta-(facet+.5)*1.04719755;
    float across=.5+sin(offset)*radial/.095;
    vec2 paper=vec2((facet+across)/6.,(p.y+.108)/.223);
    // Use the physical pixel footprint so crossing atan's branch cut
    // never drags a bright mip across the seams of the six faces.
    float footprint=(float(textureSize(uWashi,0).y)/.223)*max(length(dFdx(p)),length(dFdy(p)));
    vec3 emission=textureLod(uWashi,paper,log2(max(1.,footprint))).rgb;
    shade=emission*vec3(1.,.979,.994)*flicker;
    light=.41+.21*emission.g;
  }else{
    float patina=smoothstep(.29,.69,.52*cell+.36*smoke+.12*fiber);
    float polish=uZone==2?.85:uZone==5?.63:.23;
    vec3 base=mix(vec3(.212,.125,.059),vec3(.072,.073,.065),patina);
    base=mix(base,vec3(.46,.253,.072),polish*.69);
    vec3 refl=reflect(-eye,N);
    float diffuse=max(.0,dot(N,L));
    vec3 sky=reflection(refl,3.6-1.51*polish);
    float spec=pow(max(.0,dot(N,normalize(eye+key))),19.+57.*polish);
    float grazing=pow(max(.0,dot(N,normalize(eye+vec3(.79,.45,.093)))),24.);
    float ground=.62+.38*max(0.,N.y);
    float fall=1./(.32+117.*d*d);
    float inside=(.16+diffuse*1.46)*fall*flicker;
    float underside=smoothstep(.103,.119,p.y)*(1.-smoothstep(.126,.142,p.y))*max(-N.y,.0);
    float inner=exp(-abs(p.y+.112)*127.)*max(N.y,0.);
    float halo=(.64*underside+.38*inner)*exp(-max(0.,radial-.093)*19.);
    vec3 tint=vec3(.75,.49,.143)*(1.-.33*patina);
    shade=base*(.72*ground+blue*moon*.54+warm*inside);
    shade+=sky*(.147+rim*.54+polish*.29)*mix(vec3(1.),tint,polish*.71);
    shade+=blue*(.228*spec+.083*rim)+warm*(grazing*.127+halo)*(.675+.53*cell);
    shade+=warm*inside*pow(max(0.,dot(refl,L)),8.)*.75;
    shade*=.85+.28*fiber;
    if(uZone==4){
      float bloom=smoothstep(.14,.87,.58*fbm(plane*390.)+.21*smoke+.21*cell);
      vec3 oxide=mix(vec3(.159,.125,.093),vec3(.067,.081,.094),bloom);
      shade=shade*.426+oxide*smoothstep(.0,.8,N.y)*(.57+.35*moon);
      shade+=.008*fiber+blue*.037*rim;
    }
    shade*=vec3(.59,.446,.329);
    if(uZone==4){
      shade+=vec3(.134,.123,.112)*(.29+.87*cell)*max(0.,N.y)*(.53+.68*moon);
      shade+=vec3(.079,.08,.088)*max(0.,N.y)*smoothstep(.12,.19,p.y)*smoothstep(.43,.649,cell);
      shade+=warm*1.05*exp(-abs(p.y-.126)*390.)*max(0.,-N.y);
    }
    if(uZone==5)shade+=warm*.248*(.73+.27*cell);
    if(uZone==3)shade=shade*(.46+.21*moon)+blue*(.031*rim+.018*moon);
    light=.27*halo;
  }

  // Derivatives turn barycentrics on the indexed source triangles into
  // distanced, antialiased lines, even on bevels only a few pixels across.
  vec3 stepPx=max(fwidth(bary),vec3(.000001));
  vec3 nearEdge=bary/stepPx;
  float size=1./(stepPx.x+stepPx.y+stepPx.z);
  float coverage=smoothstep(.0,1.46*uRatio,size);
  float wire=1.-smoothstep(.0,uRatio*(.57+.36*coverage),min(nearEdge.x,min(nearEdge.y,nearEdge.z)));
  vec3 lines=vec3(.762,.864,.919);
  if(uZone==2||uZone==5)lines=vec3(1.,.666,.341);
  float grey=.052+.108*moon+.034*max(0.,N.y)+.055*rim;
  if(uZone==1)grey+=.085+.07*max(0.,dot(eye,flatN));
  vec3 surface=vec3(.83,.922,1.)*grey;
  surface+=lines*wire*(.32+.59*coverage)*(.65+.35*abs(dot(eye,N)));
  // The diagnostic pass travels along the object rather than flashing
  // the entire scene from light to dark in one frame.
  float mask=.53*clamp(.5-p.y*2.1,.0,1.)+.15*smoothstep(-.17,.17,p.x);
  float finish=smoothstep(mask,mask+.32,uLight);
  // As the paper warms back up, keep the fitted topology legible on the
  // individual links being discussed. It resolves to bronze on the way out.
  if(uZone==3) {
    float inspect=smoothstep(.34,.975,uMacro)*smoothstep(.212,.245,p.y);
    vec3 metallic=mix(vec3(.81,.905,.978),vec3(1.,.649,.31),(1.-smoothstep(.218,.26,p.y)));
    shade+=inspect*(metallic*wire*(.21+.37*coverage)+blue*(.17*rim+.054));
  }
  vec3 outputColor=mix(surface,shade,finish);
  if(uSelected>=0){
    if(uSelected!=uRegion)outputColor*=.54;
    else outputColor+=vec3(1.,.47,.21)*(.34*wire+.085);
  }
  gl_FragColor=vec4(outputColor,uDirect?1.:.316+.684*light*finish);
}
