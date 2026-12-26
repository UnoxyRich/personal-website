uniform sampler2D uFilm;
uniform sampler2D uFull;
uniform float uFullShare;
uniform sampler2D uSmall;
uniform sampler2D uBloom;
uniform sampler2D uRoom;
uniform vec2 uSize;
uniform vec4 uScrim;
uniform float uHush;
uniform vec4 uLoupe;
uniform vec4 uPlate;
uniform float uSparse;
uniform float uFill;
uniform float uSplit;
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
// Close up, every pixel is a square. One in four was drawn, the network adds the rest.
vec3 pixels(vec2 at, float zoom) {
  vec2 q = at + (gl_FragCoord.xy - at) / zoom;
  vec2 seam = floor(q + .5), r = seam + clamp((q - seam) * zoom, -.5, .5);
  vec3 c = texture(uFilm, r / uSize).rgb;
  float near = smoothstep(9., 24., zoom);
  if (near <= 0.) return c;
  vec2 cell = floor(q), f = q - cell;
  bool drawn = mod(cell.x, 2.) < .5 && mod(cell.y, 2.) < .5;
  vec3 empty = vec3(.012, .017, .027);
  float edge = max(abs(f.x - .5), abs(f.y - .5)) * 2.;
  float gap = 2.6 / zoom, size = 1. - gap * near;
  if (drawn) {
    c = mix(c, texelFetch(uSmall, ivec2(cell) / 2, 0).rgb, uSparse);
  } else {
    float h = grain(cell + 7.);
    float order = .45 * h + .55 * clamp(length(gl_FragCoord.xy - at) / length(uSize) * 1.35, 0., 1.);
    float gone = smoothstep(0., 1., (uSparse * 1.45 - h * .45));
    float back = smoothstep(0., 1., (uFill * 1.5 - order) / .5);
    size *= 1. - gone * (1. - back);
    c += vec3(1., .62, .3) * back * (1. - back) * .9 * gone;
  }
  float inside = 1. - smoothstep(size, size + 2.6 / zoom, edge);
  return mix(c, mix(empty, c, inside), near);
}
void main() {
  vec2 uv = vScreen * .5 + .5;
  vec3 c = uLoupe.z > 1.0005 ? pixels(uLoupe.xy, uLoupe.z) : texture(uFilm, uv).rgb;
  if (uFullShare > 0.) {
    vec2 at = uLoupe.xy;
    vec2 fullUv = (at + (gl_FragCoord.xy - at) / uLoupe.z) / uSize;
    c = mix(c, texture(uFull, fullUv).rgb, uFullShare);
  }
  if (gl_FragCoord.x < uSplit) c = texture(uRoom, uv * uPlate.xy + uPlate.zw, -.4).rgb;
  if (uSpill > 0.) c += texture(uBloom, uLoupe.z > 1.0005 ? (uLoupe.xy + (gl_FragCoord.xy - uLoupe.xy) / uLoupe.z) / uSize : uv).rgb * uSpill;
  // Quiet areas for words: left, right, bottom, top.
  float hush = max(max(uScrim.x * (1. - smoothstep(.06, .56, uv.x)), uScrim.y * smoothstep(.42, .7, uv.x)),
                   max(uScrim.z * (1. - smoothstep(uHush * .55 - .27, uHush, uv.y)), uScrim.w * smoothstep(.55, .98, uv.y)));
  c *= 1. - hush * .86;
  vec2 q = uv - .5;
  c *= 1. - uVignette * smoothstep(.32, .92, length(q * vec2(1.02, 1.12)));
  vec3 hot = max(c - .82, 0.);
  c = min(c, vec3(.82)) + .18 * (1. - exp(-hot * 5.5));
  float g = grain(gl_FragCoord.xy + floor(uTime * 14.) * 17.3) - .5;
  c += g * .014;
  color = vec4(c * uFade, 1.);
}
