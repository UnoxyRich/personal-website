varying vec2 capture;
varying vec3 point;
void main(){
  capture=uv;
  point=position;
  // Stay inside the measured volume, even while the eye is still behind
  // the sliding screens at the beginning of the camera move.
  float range=length(cameraPosition);
  float travel=.76/(range+1.08);
  gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition*(1.-travel),1.);
}
