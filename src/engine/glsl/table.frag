#include <paint>
#include <clay>
uniform sampler2D uReflection;
uniform sampler2D uEcho;
uniform sampler2D uWater;
uniform float uTime;
uniform float uMirror;
in vec3 vAt;
in vec4 vClip;
in vec2 vSheet;
out vec4 color;
// A slow breath across the whole sheet keeps the reflection alive between touches.
vec2 breath(vec2 p) {
  float t = uTime * .55;
  vec2 g = vec2(0.);
  g += vec2(.8, .6) * cos(dot(p, vec2(.8, .6)) * 21. - t * 2.1);
  g += vec2(-.5, .87) * cos(dot(p, vec2(-.5, .87)) * 34. - t * 2.9 + 1.7) * .7;
  g += vec2(.2, .98) * cos(dot(p, vec2(.2, .98)) * 57. - t * 3.7 + .6) * .45;
  return g;
}
void main() {
  vec2 screen = vClip.xy / vClip.w * .5 + .5;
  vec3 eye = cameraPosition - vAt;
  float away = length(eye);
  eye /= away;
  vec2 slope = textureLod(uWater, vSheet, 0.).rg * vec2(1., -1.);
  float calm = smoothstep(0., .05, vAt.z - 2.7);
  vec2 push = (slope * 1.15 + breath(vAt.xz) * .0007) * calm;
  vec2 shift = vec2(push.x, -push.y * 1.6) / max(.3, away);
  // The live reflection. Its contrast and falloff are fitted to the original render.
  vec3 c = max(texture(uReflection, screen + shift).rgb, 0.);
  c = pow(c, vec3(1.26)) * max(.42, 1.212 - 2.529 * eye.y);
  // The name stands right at the water, so its reflection stays crisp.
  vec4 echo = texture(uEcho, screen + shift);
  c = c * (1. - echo.a) + echo.rgb * vec3(.8, .82, .86) * max(.3, 1. - 1.1 * eye.y);
  float glint = max(0., dot(normalize(vec3(-push.x * 14., 1., -push.y * 14.)), normalize(eye + vec3(-.45, .55, -.7))));
  c += vec3(.55, .68, .85) * pow(glint, 90.) * length(slope) * 1.6;
  vec3 still = vec3(.018, .024, .036) + vec3(.012, .015, .02);
  color = vec4(mix(still, c, uMirror), 1.);
}
