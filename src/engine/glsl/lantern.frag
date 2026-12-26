#include <paint>
uniform sampler2D uProbe;
uniform sampler2D uPaper;
uniform float uTime;
uniform float uReal;
uniform float uWire;
uniform float uFlame;
uniform float uPixel;
uniform int uFocus;
uniform float uFocusing;
in vec3 vAt;
in vec3 vRest;
in vec3 vHome;
in vec3 vNormal;
in vec3 vBary;
flat in int vKind;
flat in int vRegion;
out vec4 color;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
vec3 probe(vec3 d, float blur) {
  vec2 uv = vec2(atan(d.x, -d.z) * .159154943, asin(clamp(d.y, -1., 1.)) * .318309886) + .5;
  return textureLod(uProbe, uv, blur).rgb;
}
void main() {
  if (uFlip > .5 && vAt.y < uPlane) discard;
  vec3 eye = normalize(cameraPosition - vAt);
  vec3 flatN = normalize(cross(dFdx(vAt), dFdy(vAt)));
  vec3 smoothN = normalize(vNormal);
  if (dot(flatN, eye) < 0.) flatN = -flatN;
  if (dot(smoothN, flatN) < 0.) smoothN = -smoothN;
  vec3 n = normalize(mix(flatN, smoothN, smoothstep(.74, .95, dot(smoothN, flatN))));
  float rim = pow(1. - clamp(dot(eye, n), 0., 1.), 3.);
  float flicker = uFlame * (1. + .024 * sin(uTime * 1.81) + .014 * sin(uTime * 4.3 + .4));
  vec3 key = normalize(vec3(-.42, .59, -.64));
  vec3 warm = vec3(1., .47, .17), blue = vec3(.48, .672, .885);
  vec3 lit;
  if (vKind == 1) {
    // Six Cycles bakes of the glowing paper share one strip.
    float theta = atan(-vHome.z, vHome.x) - .213;
    float facet = floor(theta * .95492966);
    float across = .5 + sin(theta - (facet + .5) * 1.04719755) * length(vHome.xz) / .095;
    vec2 uv = vec2((facet + across) / 6., (vHome.y + .108) / .223);
    float foot = (float(textureSize(uPaper, 0).y) / .223) * max(length(dFdx(vHome)), length(dFdy(vHome)));
    vec3 glow = textureLod(uPaper, uv, log2(max(1., foot))).rgb;
    lit = glow * vec3(1., .979, .985) * flicker + vec3(.05, .055, .07) * (1. - uFlame);
  } else {
    vec2 grain = vHome.xy + vHome.z * vec2(.617, .287);
    float cell = noise(grain * 227.) * .6 + noise(grain * 610.) * .4;
    float cloud = noise(grain * 47.);
    float patina = smoothstep(.29, .69, .55 * cell + .45 * cloud);
    float polish = vKind == 2 ? .86 : .3;
    vec3 base = mix(vec3(.235, .142, .07), vec3(.074, .077, .071), patina);
    base = mix(base, vec3(.5, .285, .09), polish * .7);
    vec3 r = reflect(-eye, n);
    vec3 sky = probe(r, 1.7 - 1.7 * polish);
    vec3 l = -vHome;
    float d = length(l);
    float inner = (.16 + max(0., dot(n, l / d)) * 1.5) / (.32 + 117. * d * d) * flicker;
    float moon = max(0., dot(n, key));
    lit = base * (vec3(.62 + .38 * max(0., n.y)) * .62 + blue * moon * .7 + warm * inner);
    lit += sky * (.2 + rim * .62 + polish * .34) * mix(vec3(1.), vec3(.85, .6, .28), polish * .7);
    lit += blue * (.24 * pow(max(0., dot(n, normalize(eye + key))), 24. + 52. * polish) + .1 * rim);
    lit += warm * .13 * pow(max(0., dot(n, normalize(eye + vec3(.79, .45, .093)))), 22.) * (.6 + .5 * cell);
    float under = smoothstep(.1, .119, vHome.y) * (1. - smoothstep(.126, .142, vHome.y)) * max(-n.y, 0.);
    lit += warm * (.7 * under + .42 * exp(-abs(vHome.y + .112) * 127.) * max(n.y, 0.)) * exp(-max(0., length(vHome.xz) - .093) * 19.) * flicker;
    lit *= vec3(.72, .59, .47);
  }
  // From the seat the lantern keeps the exact picture Cycles made.
  vec3 c = mix(uFlip > .5 ? original(fromRoom(vRest), vRest, 0.) : fromRoom(vRest), lit, uReal);

  vec3 d = max(fwidth(vBary), vec3(1e-6));
  vec3 q = vBary / d;
  float size = 1. / (d.x + d.y + d.z);
  float cover = smoothstep(0., 2.4 * uPixel, size);
  float line = 1. - smoothstep(.15 * uPixel, (.55 + .55 * cover) * uPixel, min(q.x, min(q.y, q.z)));
  vec3 ink = vKind == 0 ? vec3(.72, .84, .95) : vec3(1., .74, .44);
  float form = .06 + .15 * max(0., dot(n, normalize(vec3(-.4, .75, .52)))) + .05 * max(0., n.y) + .1 * rim;
  vec3 drawn = vec3(.62, .74, .92) * form * (vKind == 1 ? 1.5 : 1.);
  drawn += ink * line * (.26 + .62 * cover) * (.55 + .45 * abs(dot(eye, n)));
  c = mix(c, drawn, uWire);
  if (uFocus >= 0) c *= mix(1., vRegion == uFocus ? 1.22 : .34, uFocusing);
  color = vec4(c, 1.);
}
