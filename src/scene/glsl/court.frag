uniform sampler2D uProbe;
uniform float uLight;
uniform float uArrival;
uniform float uTime;
uniform float uMacro;
varying vec2 capture;
varying vec3 point;
void main(){
  vec2 uv=capture;
  float behind=length(point);
  float blur=mix(.31,.972,uArrival)+1.156*uMacro;
  vec3 shade=textureLod(uProbe,uv,blur).rgb;
  vec3 mist=vec3(.048,.092,.159)*smoothstep(.19,7.,behind);
  float bright=dot(shade,vec3(.55,.34,.11));
  shade=shade*vec3(1.16,.966,1.)+mist*.52+vec3(.008,.011,.021);
  shade+=vec3(.14,.041,.012)*pow(max(bright,.0),.5);
  shade=mix(vec3(.71,.784,.877)*dot(shade,vec3(.297,.567,.136))*.42,shade,uLight);
  gl_FragColor=vec4(shade,0.);
}
