#include <paint>
#include <clay>
uniform sampler2D uReflection;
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
  float away = length(cameraPosition - vAt);
  vec2 slope = textureLod(uWater, vSheet, 0.).rg * vec2(1., -1.);
  float calm = smoothstep(0., .05, vAt.z - 2.7);
  vec2 push = (slope * 1.15 + breath(vAt.xz) * .0011) * calm;
  vec2 shift = vec2(push.x, -push.y * 1.6) / max(.3, away);
  // Rough lacquer smears the reflection a little more the further it reaches.
  float reach = max(0., vAt.z - 2.7);
  vec2 blur = vec2(.0006, .0011 + .0042 * smoothstep(0., 1.4, reach)) * uMirror;
  vec3 c = .3 * texture(uReflection, screen + shift).rgb;
  c += .2 * (texture(uReflection, screen + shift + blur).rgb + texture(uReflection, screen + shift - blur).rgb);
  c += .15 * (texture(uReflection, screen + shift + blur * vec2(-1., 2.1)).rgb + texture(uReflection, screen + shift - blur * vec2(-1., 2.1)).rgb);
  vec3 eye = normalize(cameraPosition - vAt);
  float fresnel = mix(.42, .8, pow(1. - clamp(eye.y, 0., 1.), 3.)) * (1. - .22 * smoothstep(0., 1.3, vAt.z - 2.7));
  float glint = max(0., dot(normalize(vec3(-push.x * 14., 1., -push.y * 14.)), normalize(eye + vec3(-.45, .55, -.7))));
  c = c * fresnel * vec3(.93, .965, 1.) + vec3(.0022, .0045, .0085);
  c += vec3(.55, .68, .85) * pow(glint, 90.) * length(slope) * 1.6;
  vec3 still = vec3(.018, .024, .036) + vec3(.03, .036, .05) * fresnel;
  color = vec4(mix(still, c, uMirror), 1.);
}
