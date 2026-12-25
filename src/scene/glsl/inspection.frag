uniform sampler2D uWashi;
uniform float uRatio;
varying vec3 p;
varying vec3 bary;
varying float surface;

void main(){
  vec3 v=normalize(cameraPosition-p);
  vec3 n=normalize(cross(dFdx(p),dFdy(p)));
  if(dot(v,n)<0.)n=-n;
  vec3 dv=max(fwidth(bary),vec3(.000001));
  vec3 distancePx=bary/dv;
  float edge=min(distancePx.x,min(distancePx.y,distancePx.z));
  float coverage=smoothstep(.03,1.1,1./(uRatio*(dv.x+dv.y+dv.z)));
  float line=1.-smoothstep(.02,uRatio*(.50+.33*coverage),edge);

  // The editor imports carry positions, without render-specific normals or
  // UV sets. Light each triangle from its plane and reconstruct paper UVs.
  vec3 cold=vec3(.51,.77,1.);
  vec3 warm=vec3(1.,.588,.27);
  vec3 sky=normalize(vec3(-.47,.83,.21));
  vec3 key=normalize(vec3(.76,-.33,.55));
  float rim=pow(max(0.,1.-abs(dot(n,v))),2.5);
  float gloss=pow(max(0.,dot(n,normalize(v+sky))),21.);
  float spec=pow(max(0.,dot(n,normalize(v+key))),28.);
  float blue=max(0.,dot(n,sky));
  float red=max(0.,dot(n,key));
  vec3 tint=mix(cold,warm,smoothstep(-.6,.72,n.x-.52*n.y+.42*surface));
  vec3 metal=vec3(.047,.053,.07)+.085*blue*cold+.074*red*warm;
  metal+=.255*rim*tint+.32*gloss*cold+.29*spec*warm;
  metal+=tint*(.33+.39*coverage)*line*(.60+.29*blue+.18*red);
  float bounce=exp(-85.*abs(abs(p.y)-.112));
  metal+=warm*.26*bounce;
  float footprint=(float(textureSize(uWashi,0).y)/.223)*max(length(dFdx(p)),length(dFdy(p)));
  if(surface>1.5){
    float theta=atan(-p.z,p.x)-.213;
    float facet=floor(theta*.95492966);
    float offset=theta-(facet+.5)*1.04719755;
    float across=.5+sin(offset)*length(p.xz)/.095;
    vec2 uv=vec2((facet+across)/6.,(p.y+.108)/.223);
    vec3 paper=textureLod(uWashi,uv,log2(max(1.,footprint))).rgb;
    metal=paper*vec3(1.,.918,.831)*(.92+.08*abs(dot(n,v)));
    metal*=1.-line*(.155+.21*coverage);
    metal+=vec3(.031,.022,.018);
  }
  gl_FragColor=vec4(metal,1.);
}
