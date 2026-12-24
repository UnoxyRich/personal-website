uniform bool uDirect;
uniform sampler2D uHorizon;
uniform float uLight;
varying vec2 capture;
varying vec3 direction;
void main(){
  vec3 sky=texture2D(uHorizon,capture,1.55).rgb;
  // Distant mist hides the end of the garden and the floor/sky join.
  vec3 d=normalize(direction);
  float edge=smoothstep(.19,.41,abs(d.x))*smoothstep(.12,.98,-d.z);
  float fog=1.-smoothstep(.055,.28,abs(d.y+.043));
  vec3 haze=mix(vec3(.018,.038,.083),vec3(.172,.262,.363),smoothstep(-.24,.26,d.y));
  sky=mix(sky,haze,clamp(fog*.86+edge*.3,0.,1.));
  vec3 grey=vec3(.71,.784,.877)*dot(sky,vec3(.297,.567,.136))*.42;
  gl_FragColor=vec4(mix(grey,sky,uLight),uDirect?1.:0.);
}
