varying vec3 surface;
void main(){
  surface=position;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}
