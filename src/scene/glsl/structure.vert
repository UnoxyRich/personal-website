varying vec3 surface;
#ifdef FOCAL
varying vec3 localEye;
#endif
void main(){
  surface=position;
  #ifdef FOCAL
    localEye=(cameraPosition-modelMatrix[3].xyz)*mat3(modelMatrix);
  #endif
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}
