varying vec3 site;
#ifdef LEAF
  attribute vec3 root;
  attribute vec3 a;
  attribute vec3 b;
  attribute vec3 c;
#endif
void main(){
#ifdef LEAF
  site=root+mat3(a,b,c)*position;
#else
  site=position;
#endif
  gl_Position=projectionMatrix*viewMatrix*vec4(site,1.);
}
