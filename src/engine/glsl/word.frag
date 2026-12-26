uniform float uFlip;
uniform float uWordGlow;
in vec3 vAt;
in vec3 vNormal;
in vec2 vEm;
out vec4 color;
void main() {
  // Hidden below the surface until it rises. The reflection does the same.
  if (vAt.y < -.4532) discard;
  vec3 n = normalize(vNormal);
  vec3 eye = normalize(cameraPosition - vAt);
  float face = smoothstep(.72, .98, n.z);
  float warm = max(0., dot(n, normalize(vec3(.72, .5, -.3))));
  float cool = max(0., dot(n, normalize(vec3(-.6, .7, .35))));
  vec3 front = mix(vec3(.80, .785, .745), vec3(.93, .905, .85), smoothstep(.05, .72, vEm.y));
  vec3 side = vec3(.2, .19, .19) + vec3(.9, .55, .27) * warm * .75 + vec3(.34, .44, .6) * cool * .6;
  float rim = pow(1. - max(0., dot(n, eye)), 4.) * .15;
  color = vec4((mix(side, front, face) + rim) * uWordGlow, 1.);
}
