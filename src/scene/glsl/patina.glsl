// The four ortho probes share one atlas. Alpha is the distance of the
// first surface from each light camera. Avoid painting the nearer handle
// or the top of a fold onto a face behind it as the eye travels around.
uniform mat3 uBasis[4];
uniform vec4 uCenter;
vec3 patina(vec3 surface, vec3 eye, vec3 normal) {
  vec3 local=(surface-uCenter.xyz)/uCenter.w;
  vec3 ink=vec3(.062,.04,.034);
  vec4 best=vec4(ink,.00001);
  vec4 sum=vec4(0.);
  for(int i=0;i<4;++i){
    mat3 axes=uBasis[i];
    vec3 q=local*axes+.5;
    vec2 tile=vec2(float(i%2),float(1-i/2));
    vec2 st=(tile+clamp(q.xy,.005,.995))*.5;
    vec4 probe=texture2D(uMap,st,-.42);
    float distance=abs(probe.a-q.z);
    float facing=abs(dot(normal,axes[2]));
    float camera=max(.06,dot(eye,axes[2]));
    float valid=smoothstep(.002,.05,probe.a)*(1.-smoothstep(.481,.499,max(abs(q.x-.5),abs(q.y-.5))));
    float trust=valid/(1.+19.*distance);
    vec3 color=probe.rgb;
    if(trust>best.a)best=vec4(color,trust);
    float near=1.-smoothstep(.006,.035+.022*(1.-facing),distance);
    float weight=near*valid*(.16+.84*facing)*(.003+pow(camera,7.));
    sum+=vec4(color,1.)*weight;
  }
  return mix(best.rgb,sum.rgb/max(.00001,sum.a),smoothstep(.0003,.006,sum.a));
}
