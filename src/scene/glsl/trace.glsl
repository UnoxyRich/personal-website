// Positive is in front of the lens' focus plane. The half-depth is
// relative to each physical camera, so near railings and distant roofs
// are comparable even for views with very different scene scales.
float nearness(float focus){
  float q=focus*gl_FragCoord.w;
  return q/(1.+q);
}
float progress(vec2 uv, vec2 sweep, float depth, float phase) {
  vec2 p=uv-.5;
  float bend=dot(p,vec2(-sweep.y,sweep.x));
  return phase-.5-dot(p,sweep)-.33*bend*bend-.26*(depth-.5);
}
