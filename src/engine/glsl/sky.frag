#include <paint>
uniform mat4 uUnproject;
uniform vec3 uVoid;
uniform float uDark;
uniform vec3 uMoon;
in vec2 vScreen;
out vec4 color;
void main() {
  vec4 far = uUnproject * vec4(vScreen, 1., 1.);
  vec3 d = normalize(far.xyz / far.w - cameraPosition);
  vec3 lit = fromHorizon(d);
  // The valley floor dissolves into evening mist in the original light.
  float fog = 1. - smoothstep(.055, .28, abs(d.y + .043));
  vec3 haze = mix(vec3(.018, .038, .083), vec3(.172, .262, .363), smoothstep(-.24, .26, d.y));
  lit = mix(lit, haze, fog * .8 * smoothstep(.12, .3, abs(d.x)));
  // Sky and hills between the leaves, straight from the original render.
  lit = originalSky(lit, d);
  vec3 night = lit;
  if (uEvening > 0.) {
    // The lake sees the shore about 95 metres away, not infinitely far.
    vec3 r = d;
    if (uFlip > .5) r = normalize(vec3(d.x, d.y - .154 * length(d.xz), d.z));
    night = valley(r);
    // The moon, round on any screen.
    float turn = dot(d, vec3(-.46678, .42262, -.77687));
    night += vec3(.42, .55, .74) * (.3 * pow(max(turn, 0.), 900.) + .15 * pow(max(turn, 0.), 60.)) * smoothstep(0., .1, d.y);
    if (uMoon.z > 0.) {
      vec2 q = (vScreen - uMoon.xy) * vec2(uMoon.z, 1.) / .042;
      float r = length(q);
      vec2 s = q * 1.7 + 4.;
      float seas = sin(s.x * 1.3 + sin(s.y * 1.9)) * sin(s.y * 1.5 + sin(s.x * 1.1 + 2.)) + .5 * sin(s.x * 3.7 + s.y * 2.3) * sin(s.y * 4.1 - s.x);
      vec3 face = vec3(.98, .965, .92) * (.95 - .1 * smoothstep(-.1, .8, seas) - .12 * r * r);
      night = mix(night, face, 1. - smoothstep(.94, 1.03, r));
    }
  }
  float up = smoothstep(-.35, .75, d.y);
  vec3 dark = uVoid * (.62 + .75 * up);
  color = vec4(mix(mix(lit, dark, uDark), night, uEvening), 1.);
}
