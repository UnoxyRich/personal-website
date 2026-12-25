// Only the explicit wireframe control and the collection use this material.
uniform float uAmount;
void main() {
  gl_FragColor=vec4(.795,.878,.961,.45*uAmount);
}
