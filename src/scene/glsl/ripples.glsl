uniform vec4 uFrame;
uniform vec4 uTitle;
uniform vec2 uPointer;
vec2 waves(vec2 uv,float depth){
  // Constrain all disturbance to the lower side of the reflecting surface.
  vec2 st=vec2(uv.x*51.,log(1.+depth*7.)*29.);
  float time=uTime*.83;
  float longWave=sin(st.x*.67+st.y*1.73+time)*sin(st.y*.77-.51*time);
  float ripple=sin(st.x*.91-st.y*2.66+2.05*time+longWave);
  float shortWave=sin(st.y*6.27+st.x*.32+.8*ripple+time*1.44);
  vec2 rel=(uv-uPointer)*vec2(1.483,1.);
  float d=length(rel);
  float local=sin(134.*d-3.2*time)*exp(-d*11.);
  float fall=smoothstep(0.,.031,depth)*(.32+.68*smoothstep(.0,.136,depth));
  return fall*vec2(.0021*ripple+.0018*longWave+.0011*shortWave+.004*local,
                    .0036*longWave+.0026*ripple+.0019*shortWave+.006*local);
}
