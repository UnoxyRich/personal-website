#include <paint>
uniform mat4 uUnproject;
uniform vec3 uVoid;
uniform float uDark;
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
  float up = smoothstep(-.35, .75, d.y);
  vec3 dark = uVoid * (.62 + .75 * up);
  color = vec4(mix(lit, dark, uDark), 1.);
}
