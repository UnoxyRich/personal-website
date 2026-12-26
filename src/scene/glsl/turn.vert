// All coordinates are Blender vertices. Transform both ends into the same
// right handed space. A single perspective camera looks around this world.
uniform mat4 uStart;
uniform mat4 uEnd;
uniform vec2 uRange;
uniform float uTurn;
uniform float uStep;
uniform vec2 uGate;
attribute vec3 baseA;
attribute vec3 oneA;
attribute vec3 twoA;
attribute float kindA;
attribute vec3 baseB;
attribute vec3 oneB;
attribute vec3 twoB;
attribute float kindB;
varying vec3 bary;
varying vec3 site;
varying float shade;
#ifdef CANOPY
attribute vec4 stemA;
attribute vec4 stemB;
attribute vec3 sprig;
attribute vec2 rib;
vec3 blade(vec3 root,vec3 along,vec3 across,float kind){
  vec3 up=cross(along,across);
  up*=inversesqrt(max(1.e-15,dot(up,up)));
  float uid=fract(sin(dot(root.xy,vec2(42.67,149.136)))*1752.328);
  vec3 leaf=kind>.5?position:sprig;
  float stem=length(leaf.xy);
  float phase=uStep*2.35+dot(root,vec3(3.13,-1.77,1.36));
  float gust=.073*sin(phase)+.037*sin(phase*2.424+uid*6.28);
  leaf.z+=stem*stem*(gust+(uid-.5)*.259)+leaf.y*gust;
  leaf.x+=.09*leaf.y*(uid-.5);
  return root+along*leaf.x+across*leaf.y+length(along)*up*leaf.z;
}
#else
bool alongTimber(vec3 v){
  vec3 axis=abs(v);
  float main=max(axis.x,max(axis.y,axis.z));
  return axis.x+axis.y+axis.z<1.022*main;
}
vec3 corner(vec3 a,vec3 b,vec3 c){
  return position.x*a+position.y*b+position.z*c;
}
#endif

vec3 registerVertex(mat4 chart,vec3 vertex,float range,float angle){
  vec4 p=chart*vec4(vertex,1.);
  vec3 eye=vec3(p.xy*uGate,-p.w)/range;
  float c=cos(angle),s=sin(angle);
  return vec3(eye.x*c-eye.z*s,eye.y,eye.x*s+eye.z*c);
}
void main(){
  #ifdef CANOPY
    if(position.z>1.5){
      // The same pair of physical bark vertices (or parent leaf stems)
      // ends this branch for the entire turn. Even at tiny radii this is
      // a solid 3D prism, sharing depth with the rest of the garden.
      if(stemA.w<0.){
        site=vec3(0.); bary=vec3(1.); shade=-1.;
        gl_Position=vec4(2.,2.,2.,1.);
        return;
      }
      vec3 start=mix(registerVertex(uStart,stemA.xyz,uRange.x,0.),registerVertex(uEnd,stemB.xyz,uRange.y,uTurn),uStep);
      vec3 finish=mix(registerVertex(uStart,baseA,uRange.x,0.),registerVertex(uEnd,baseB,uRange.y,uTurn),uStep);
      vec3 line=finish-start;
      float d2=dot(line,line);
      vec3 axis=line*inversesqrt(max(1.e-14,d2));
      vec3 seed=abs(axis.z)>.90?vec3(0.,1.,0.):vec3(0.,0.,1.);
      vec3 across=cross(axis,seed);
      across*=inversesqrt(max(1.e-14,dot(across,across)));
      vec3 up=cross(axis,across);
      float t=position.z-2.;
      vec3 p=mix(start,finish,t);
      float r=2.*uGate.x*length(p)*mix(stemA.w,stemB.w,uStep)*(1.-.32*t);
      r=min(r,sqrt(d2)*.29);
      p+=(across*position.x+up*position.y)*r+axis*r*(2.*t-1.);
      vec4 segment=viewMatrix*vec4(p,1.);
      site=segment.xyz;
      bary=vec3(1.);
      shade=-1.;
      gl_Position=projectionMatrix*segment;
      return;
    }
    vec3 va=blade(baseA,oneA,twoA,kindA);
    vec3 vb=blade(baseB,oneB,twoB,kindB);
    vec2 uvA=kindA>.5?rib:sprig.xy;
    vec2 uvB=kindB>.5?rib:sprig.xy;
    bary=vec3(mix(uvA,uvB,uStep),1.);
    shade=mix(fract(kindA),fract(kindB),uStep)*5.4;
  #else
    vec3 va=corner(baseA,oneA,twoA);
    vec3 vb=corner(baseB,oneB,twoB);
    bary=position;
    shade=kindA;
    if(kindA<5.5){
      // Show the longitudinal and transverse edges of the connected
      // surface. Keep the hidden diagonal for rasterization only.
      bary.x=1.;
      if(kindA>=4.){
        if(mod(kindA*8.,2.)>.5)bary.z=1.;
        if(kindA>=4.25)bary.y=1.;
      }
    }else{
      vec3 a=kindA==6.?baseB:baseA;
      vec3 b=kindA==6.?oneB:oneA;
      vec3 c=kindA==6.?twoB:twoA;
      if(!alongTimber(c-b))bary.x=1.;
      if(!alongTimber(c-a))bary.y=1.;
      if(!alongTimber(a-b))bary.z=1.;
    }
  #endif
  #ifndef CANOPY
  if(kindA==1.125){
    // Along the free end of the writing table the slab rolls into a
    // tapered bough. Leave all joints and the seat of the cup fixed.
    vec3 along=vec3(.99837,.009,-.057);
    vec3 offset=va-vec3(.373,-.4856,-4.085);
    float u=max(0.,dot(offset,along));
    vec3 width=offset-u*along;
    float narrowing=smoothstep(.09,.82,u)*smoothstep(.03,.84,uStep);
    va-=width*.96*narrowing;
    va.y+=.086*sin(4.6*u)*smoothstep(.09,.65,u)*uStep;
  }
  #endif
  vec3 a=registerVertex(uStart,va,uRange.x,0.);
  vec3 b=registerVertex(uEnd,vb,uRange.y,uTurn);
  float t=uStep;
  vec3 world=mix(a,b,t);
  if(kindA>3.&&kindA<5.5){
    // Parameterise the two camera cones in polar coordinates so that
    // foreground edges cannot pull the entire facade closer to the eye.
    float ra=length(a),rb=length(b);
    float radius=exp(mix(log(ra),log(rb),t));
    world=normalize(mix(a/ra,b/rb,t))*radius;
  }
  if(kindA==7.){
    float side=sign(va.x+.794);
    float close=1.-pow(1.-t,side>0.?2.47:1.45);
    world=mix(a,b,close);
    world.x+=side*.135*t*(1.-t);
  }
  if(kindA==6.){
    float h=sin(va.x*27.+va.z*5.8+uStep*2.8)+.58*sin(va.x*10.-va.z*13.-uStep*3.3);
    world.y+=length(a)*.00145*(1.-t)*h;
  }
  vec4 projected=viewMatrix*vec4(world,1.);
  site=projected.xyz;
  gl_Position=projectionMatrix*projected;
}
