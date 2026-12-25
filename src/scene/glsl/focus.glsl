// Bounded, camera-relative depth for the circle of confusion.
uniform float uFocus;
float nearness(){
  float q=uFocus*gl_FragCoord.w;
  return q/(1.+q);
}
