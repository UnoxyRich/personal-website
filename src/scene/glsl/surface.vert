attribute vec3 edge;
varying vec3 p;
varying vec3 n;
varying vec3 bary;
void main(){
  p=(modelMatrix*vec4(position,1.)).xyz;
  n=mat3(modelMatrix)*normal;
  bary=edge;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
