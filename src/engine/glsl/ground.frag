#include <paint>
uniform vec3 uVoid;
uniform float uGlow;
uniform float uDark;
uniform float uCull;
in vec3 vAt;
out vec4 color;
void main() {
  // Pools of evening light under the trees and the halls, then nothing.
  vec2 p = vAt.xz;
  float garden = exp(-dot((p - vec2(-.4, -4.6)) / vec2(6.5, 5.5), (p - vec2(-.4, -4.6)) / vec2(6.5, 5.5)));
  float halls = exp(-dot((p - vec2(-3., -20.)) / vec2(17., 13.), (p - vec2(-3., -20.)) / vec2(17., 13.)));
  float room = 1. - smoothstep(-1.5, 1.5, max(abs(p.x + .85) - 3.4, abs(p.y - 4.3) - 3.6));
  vec3 c = uVoid * .55;
  c += vec3(.024, .034, .054) * garden * uGlow;
  c += vec3(.02, .029, .046) * halls * uGlow * (1. - .6 * uCull);
  c *= 1. - .72 * room;
  float far = length(vAt.xz - vec2(-2., -8.));
  c = mix(c, uVoid * .62, smoothstep(14., 58., far));
  color = vec4(toEvening(c, vAt), smoothstep(0., 1., uDark));
}
