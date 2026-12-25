uniform sampler2D uDepthA;
uniform sampler2D uDepthB;
uniform vec2 uLensA;
uniform vec2 uLensB;
uniform float uJoin;
uniform float uAspect;
uniform float uArc;
uniform float uStep;
uniform float uSweep;
uniform float uPair;
uniform vec3 uRegister;
varying vec4 charts;
varying vec3 bary;
varying vec3 site;
varying vec3 joinData;

// Convert hardware depth to distance relative to each original camera.
// The log scale keeps the roof, leaves and distant valley on one surface.
float depthAt(sampler2D field,vec2 uv,vec2 lens){
  float z=textureLod(field,clamp(uv,0.,1.),0.).x;
  float metres=lens.x/max(.00001,1.-z+lens.y);
  return clamp(log2(max(.01,metres)),-1.75,2.1);
}
void main(){
  float q=uSweep, t=uStep, k=tan(.5*uArc);
  float s=position.x*(1.+uJoin);
  float v=position.y*2.-1.;
  float boundary=1.-v*v;
  float side=clamp((s-uJoin)/(1.-uJoin),0.,1.);
  float shared=smoothstep(0.,.263,side)*smoothstep(0.,.263,1.-side);
  float distanceToEdge=min(s,1.+uJoin-s);
  float bias=mix(smoothstep(0.,1.,side),.5,shared*.94);
  float clock=mix(t,q,.6);
  float fadeA=(1.-bias)*pow(1.-clock,2.18);
  float fadeB=bias*pow(clock,2.18);
  float blend=fadeB/max(.0000001,fadeA+fadeB);
  float mid=sin(t*3.14159265);
  float shape=smoothstep(.06,.94,t);

  // Each vertex has a position on both frusta. Register the two wide
  // compositions locally before interpolating their angular coordinates.
  vec2 d=vec2(s-uRegister.x,v-uRegister.y);
  float spread=clamp(1.48/uAspect,1.,1.9);
  float influence=exp(-dot(d*d,vec2(59./(spread*spread),4.2)));
  float biasY=uRegister.z*exp(-d.x*d.x*9.);
  float dx=0.;
  float dy=0.;
  if(uPair<.5){
    dx=.329*d.x*influence;
    dy=biasY-.34*d.y*influence;
  }else{
    dx=.031*sin(d.x*9.+.73*uPair)*exp(-6.*d.x*d.x)*(.92+.08*v);
    dy=.059*sin(5.*s+uPair*1.39);
  }
  dx*=smoothstep(.0,.15,distanceToEdge);
  float angle=(s-.5)*uArc;
  float a0=angle-dx*uArc;
  float b0=angle+(dx-uJoin)*uArc;
  float a1=v+dy*boundary;
  float b1=v-dy*boundary;
  vec2 left=.5+.5*vec2(tan(clamp(a0,-.5*uArc,.5*uArc))/k,a1);
  vec2 right=.5+.5*vec2(tan(clamp(b0,-.5*uArc,.5*uArc))/k,b1);
  float a=depthAt(uDepthA,left,uLensA);
  float b=depthAt(uDepthB,right,uLensB);
  float relief=mix(a,b,blend);
  float r=exp2(.245*relief);

  // Only the physical radius follows the high frequency depth field.
  // A common rotation preserves long straight edges through the turn.
  float x=angle+dx*uArc*(2.*shape-1.);
  float c=cos(x-uJoin*q*uArc);
  float y=mix(a1,b1,shape);
  float height=mix(cos(a0),cos(b0),blend);
  y+=.55*y*(1.-y*y)*(height/max(.3,c)-1.);
  vec3 point=r*vec3(sin(x),y*c*k/uAspect,-cos(x));
  gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
  site=(viewMatrix*vec4(point,1.)).xyz;
  // Screen-linear material coordinates avoid curved seams where a
  // foreground triangle meets a wall several metres behind it.
  charts=vec4(left,right)*gl_Position.w;
  joinData=vec3(blend,(a-b)*mid,1.)*gl_Position.w;
  bary=position.z<.5?vec3(1.,0.,0.):(position.z<1.5?vec3(0.,1.,0.):vec3(0.,0.,1.));
}
