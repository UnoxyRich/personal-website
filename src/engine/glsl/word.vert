in float letter;
uniform vec4 uAnchor;
uniform float uRise;
uniform float uDepth;
out vec3 vAt;
out vec3 vNormal;
out vec2 vEm;
void main() {
  // Letters come up out of the water one after another.
  float t = clamp((uRise * 1.75 - letter * .085), 0., 1.);
  float lift = 1. - pow(1. - t, 3.5);
  vec3 p = position;
  p.y -= (1. - lift) * .82;
  vEm = position.xy;
  vNormal = normal;
  vAt = uAnchor.xyz + p * vec3(1., 1., uDepth) * uAnchor.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
}
