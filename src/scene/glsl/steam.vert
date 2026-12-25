uniform float uTime;
varying vec3 puff;
varying vec3 facing;
varying vec3 direction;
void main(){
  vec3 p=position;
  float height=clamp((p.y+.378)*5.32,0.,1.);
  float wave=height*7.4-uTime*1.46+position.z*51.;
  // The base stays inside the cup. The tips trail the rising hot air.
  p.x+=height*(.023*sin(wave)+.007*sin(2.4*wave));
  p.z+=height*.012*cos(.78*wave);
  puff=vec3(position.xz,height);
  facing=normalMatrix*normal;
  vec4 eye=modelViewMatrix*vec4(p,1.);
  direction=-eye.xyz;
  gl_Position=projectionMatrix*eye;
}
