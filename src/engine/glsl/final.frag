uniform sampler2D uFilm;
uniform sampler2D uBloom;
uniform vec2 uSize;
uniform vec4 uScrim;
uniform float uTime;
uniform float uFade;
uniform float uVignette;
uniform float uSpill;
in vec2 vScreen;
out vec4 color;
float grain(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
void main() {
  vec2 uv = vScreen * .5 + .5;
  vec3 c = texture(uFilm, uv).rgb;
  c += texture(uBloom, uv).rgb * uSpill;
  // Quiet areas for words: left, right, bottom, top.
  float hush = max(max(uScrim.x * (1. - smoothstep(.06, .56, uv.x)), uScrim.y * smoothstep(.44, .94, uv.x)),
                   max(uScrim.z * (1. - smoothstep(.04, .56, uv.y)), uScrim.w * smoothstep(.55, .98, uv.y)));
  c *= 1. - hush * .86;
  vec2 q = uv - .5;
  c *= 1. - uVignette * smoothstep(.32, .92, length(q * vec2(1.02, 1.12)));
  vec3 hot = max(c - .82, 0.);
  c = min(c, vec3(.82)) + .18 * (1. - exp(-hot * 5.5));
  float g = grain(gl_FragCoord.xy + floor(uTime * 14.) * 17.3) - .5;
  c += g * .014;
  color = vec4(c * uFade, 1.);
}
