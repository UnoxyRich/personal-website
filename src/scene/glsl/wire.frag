uniform float uLight;
varying vec3 site;
void main(){
  #ifdef OPENING
    if(cameraPosition.y<-.453 && site.y<-.453)discard;
  #endif
  gl_FragColor=vec4(.88,.89,.9,.138*(1.-uLight));
}
