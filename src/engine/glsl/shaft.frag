uniform float uShafts;
uniform float uTime;
uniform vec3 uTint;
in float vAlong;
in vec3 vOut;
in vec3 vAt;
out vec4 color;
void main() {
  // Soft at the rim of the cone, dense in the middle, fading as it reaches the ground.
  vec3 eye = normalize(cameraPosition - vAt);
  float core = abs(dot(normalize(vOut), eye));
  core = smoothstep(0., .95, core);
  float dust = .84 + .16 * sin(vAt.x * 7. + vAt.y * 3.1 + uTime * .23) * sin(vAt.z * 6. - vAt.y * 4.3 - uTime * .19);
  float fall = pow(clamp(1. - vAlong, 0., 1.), 1.35);
  color = vec4(uTint * core * core * fall * dust * uShafts, 1.);
}
