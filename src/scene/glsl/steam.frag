uniform float uTime;
uniform float uLight;
uniform float uMist;
varying vec3 puff;
varying vec3 facing;
varying vec3 direction;
void main(){
  float h=puff.z;
  float turn=dot(puff.xy,vec2(131.,51.))+h*18.-uTime*2.41;
  float drift=.62+.24*sin(turn)+.14*cos(turn*2.37-h*27.+uTime);
  float fade=smoothstep(.014,.155,h)*(1.-smoothstep(.29,.88,h));
  float depth=abs(dot(normalize(direction),normalize(facing)));
  gl_FragColor=vec4(.67,.756,.818,uMist*uLight*depth*depth*fade*drift*.102);
}
