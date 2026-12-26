#include <paint>
uniform sampler2D uReflection;
uniform sampler2D uClear;
uniform float uTime;
in vec3 vAt;
in vec4 vClip;
out vec4 color;
// Slopes of a light evening breeze. Short waves fade out before they could shimmer.
vec2 breeze(vec2 p, float away) {
  float t = uTime;
  vec2 g = vec2(0.);
  float a = 1., size = .55, turn = .4;
  for (int i = 0; i < 7; i++) {
    vec2 w = vec2(cos(turn), sin(turn));
    float k = 6.2831853 / size * .16;
    float keep = 1. - smoothstep(.25, 1.1, away * k * .012);
    g += w * a * keep * cos(dot(p, w) * k - t * sqrt(k) * 1.15 + float(i) * 1.7);
    size *= .72;
    a *= .84;
    turn += 1.93;
  }
  return g;
}
void main() {
  vec3 toLake = normalize(vAt - LOOKOUT);
  float open = smoothstep(.35, .65, textureLod(uShore, toValley(toLake), 0.).r);
  float show = open * smoothstep(0., .55, uEvening);
  if (show <= 0.) discard;
  vec2 screen = vClip.xy / vClip.w * .5 + .5;
  vec3 eye = cameraPosition - vAt;
  float away = length(eye);
  eye /= away;
  vec2 g = breeze(vAt.xz, away);
  vec2 shift = vec2(g.x * .0022, abs(g.y) * -.006 + g.y * .004) * smoothstep(90., 8., away);
  vec3 long_ = max(texture(uReflection, screen + shift).rgb, 0.);
  vec3 sharp = max(texture(uClear, screen + shift * 1.6).rgb, 0.);
  vec3 c = max(long_ * 1.25, sharp * .85);
  float fresnel = mix(.55, 1., pow(1. - clamp(eye.y, 0., 1.), 3.));
  c = c * fresnel + vec3(.006, .012, .022);
  // Mist on the water hides the far shore line.
  float mist = 1. - exp(-max(0., away - 34.) / 120.);
  c = mix(c, vec3(.105, .175, .265), mist * .8);
  color = vec4(c, show);
}
