uniform float uPixel;
uniform float uCrown;
in vec3 vAt;
in vec3 vBary;
in float vHeat;
in float vFade;
flat in float vWin;
out vec4 color;
void main() {
  if (vFade <= 0.) discard;
  vec3 n = normalize(cross(dFdx(vAt), dFdy(vAt)));
  vec3 eye = normalize(cameraPosition - vAt);
  if (dot(n, eye) < 0.) n = -n;
  vec3 d = max(fwidth(vBary), vec3(1e-6));
  vec3 q = vBary / d;
  float size = 1. / (d.x + d.y + d.z);
  float line = 1. - smoothstep(.2 * uPixel, 1. * uPixel, min(q.x, min(q.y, q.z)));
  float key = max(0., dot(n, normalize(vec3(-.4, .75, .52))));
  float side = max(0., dot(n, normalize(vec3(.8, .1, .4))));
  float form = .2 + .74 * key + .28 * side + .3 * pow(1. - max(0., dot(n, eye)), 3.);
  // Good scores run warm. The winner turns to lit brass.
  vec3 cold = vec3(.46, .56, .72), kind = vec3(.93, .78, .6), warm = vec3(1., .67, .34);
  float win = vWin * uCrown;
  vec3 tint = mix(mix(cold, kind, vHeat * vHeat * .85), warm, win);
  vec3 c = tint * form * (1. + win * 1.25) + tint * line * smoothstep(1., 4., size) * (.26 + .5 * win);
  color = vec4(c * vFade, 1.);
}
