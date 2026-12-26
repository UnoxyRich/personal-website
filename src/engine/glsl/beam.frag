uniform float uBeam;
in float vAlong;
in float vEdge;
in vec3 vAt;
out vec4 color;
void main() {
  // Bright at the player, thinning out as it opens over the garden.
  float left = clamp(1. - vAlong, 0., 1.);
  float fall = left * left;
  float line = exp(-pow(min(vEdge, 1. - vEdge) / (.004 + .02 * left), 2.));
  float near = smoothstep(.0, .5, length(cameraPosition - vAt));
  color = vec4((vec3(1., .82, .58) * line * .5 + vec3(1., .78, .52) * .07) * fall * uBeam * near, 1.);
}
