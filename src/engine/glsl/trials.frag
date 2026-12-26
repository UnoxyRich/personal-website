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
  float form = .1 + .3 * key + .2 * pow(1. - max(0., dot(n, eye)), 3.);
  vec3 cold = vec3(.52, .63, .8), warm = vec3(1., .67, .34);
  float win = vWin * uCrown;
  vec3 tint = mix(cold, warm, win);
  vec3 c = tint * form * (1. + win * 1.3) + tint * line * smoothstep(1., 4., size) * (.2 + .5 * win);
  c *= mix(.75 + .5 * vHeat, 1.5, win);
  color = vec4(c * vFade, 1.);
}
