uniform vec3 uMoon;
uniform float uLight;
uniform float uTime;
uniform vec4 uEvening;
varying vec3 dir;
float hash(vec2 p) {
  vec3 q=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
  q+=dot(q,q.yzx+19.19);
  return fract((q.x+q.y)*q.z);
}
float noise(vec2 p) {
  vec2 a=floor(p), b=fract(p);
  b=b*b*(3.-2.*b);
  return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);
}
void main(){
  vec3 d=normalize(dir);
  float night=uEvening.x*.68+.32*uEvening.y;
  float h=smoothstep(-.17,.27,d.y);
  vec3 high=vec3(.073,.16,.32);
  vec3 low=vec3(.47,.604,.734);
  vec3 sky=mix(low,high,h);
  float md=distance(d,normalize(uMoon-cameraPosition));
  vec2 uv=d.xy*vec2(5.,12.)+uTime*.0031;
  float cloud=.53*noise(uv)+.26*noise(uv*2.6)+.14*noise(uv*5.)+.07*noise(uv*10.);
  float light=exp(-md*8.7)*.44+exp(-md*44.)*.41;
  sky+=vec3(.67,.77,.9)*(light+.22*cloud-.13);
  sky=mix(sky,vec3(.028,.064,.117)+.08*cloud+light*.24,night);
  vec3 silver=vec3(.957,.979,1.)*(.42-.24*h+light*.67+.15*(cloud-.6));
  gl_FragColor=vec4(mix(silver,sky,uLight),0.);
}
