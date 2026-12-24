varying vec2 capture;
varying vec3 direction;
void main(){
  capture=uv;
  direction=position;
  gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
}
