// The working view: geometry with no picture on it. Baked sky light gives it form.
uniform float uGlow;
uniform vec3 uVoid;

float edgeLine(vec3 bary, float width) {
  vec3 d = max(fwidth(bary), vec3(1e-6));
  vec3 q = bary / d;
  float size = 1. / (d.x + d.y + d.z);
  // Tiny triangles would merge into a solid tone and huge ones look like scaffolding.
  return (1. - smoothstep(width * .35, width * 1.25, min(q.x, min(q.y, q.z)))) * smoothstep(.8, 4., size) * (1. - smoothstep(26., 70., size));
}
vec3 clay(vec3 p, vec3 n, vec2 light, float tone) {
  vec3 eye = normalize(cameraPosition - p);
  if (dot(n, eye) < 0.) n = -n;
  // Thin triangles extrapolate past their corners at anti-aliased edges.
  light = clamp(light, 0., 1.);
  float sky = light.x * light.x * (1.6 - .6 * light.x), contact = light.y * light.y;
  float key = max(0., dot(n, normalize(vec3(-.42, .72, .55))));
  float fill = max(0., dot(n, normalize(vec3(.7, .12, .45))));
  float rim = 1. - clamp(dot(n, eye), 0., 1.);
  rim *= rim * rim;
  vec3 c = vec3(.017, .023, .036) * (.4 + .6 * contact);
  c += vec3(.078, .102, .152) * sky * (.35 + .65 * max(0., .5 + .5 * n.y));
  c += vec3(.108, .126, .16) * key * contact * (.35 + .65 * sky);
  c += vec3(.02, .024, .034) * fill * contact;
  c += vec3(.05, .07, .112) * rim * (.25 + .75 * sky);
  return c * tone * uGlow;
}
vec3 intoVoid(vec3 c, vec3 p) {
  float far = length(p - cameraPosition);
  return mix(c, uVoid, smoothstep(30., 300., far) * .8);
}
// When the player moves there is no finished picture yet. What they need glows.
vec3 needed(vec3 grey, vec3 p) {
  float tone = dot(grey, vec3(.3, .5, .2));
  return vec3(1., .66, .33) * (tone * 3.1 + .035) + vec3(.02, .008, 0.);
}
