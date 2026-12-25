attribute float finish;
varying vec3 p;
varying vec3 bary;
varying float surface;

// Each native editor supplied its own non-indexed triangle stream.
void main(){
  p=position;
  int i=gl_VertexID%3;
  bary=i==0?vec3(1.,0.,0.):(i==1?vec3(0.,1.,0.):vec3(0.,0.,1.));
  surface=finish;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}
