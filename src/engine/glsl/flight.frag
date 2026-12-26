uniform sampler2D uPaper;
uniform float uTime;
uniform vec3 uVoid;
uniform float uFlip;
uniform float uPlane;
in vec3 vAt;
in vec3 vHome;
flat in int vKind;
flat in float vSeed;
out vec4 color;
void main() {
  if (uFlip > .5 && vAt.y < uPlane) discard;
  float far = length(cameraPosition - vAt);
  float flicker = .9 + .1 * sin(uTime * (1.3 + vSeed) + vSeed * 50.);
  vec3 c;
  if (vKind == 1) {
    float theta = atan(-vHome.z, vHome.x) - .213;
    float facet = floor(theta * .95492966);
    float across = .5 + sin(theta - (facet + .5) * 1.04719755) * length(vHome.xz) / .095;
    vec2 uv = vec2((facet + across) / 6., (vHome.y + .108) / .223);
    float foot = (float(textureSize(uPaper, 0).y) / .223) * max(length(dFdx(vHome)), length(dFdy(vHome)));
    c = textureLod(uPaper, uv, log2(max(1., foot))).rgb * vec3(1.02, .95, .86) * flicker * 1.06;
  } else {
    vec3 n = normalize(cross(dFdx(vAt), dFdy(vAt)));
    vec3 eye = normalize(cameraPosition - vAt);
    if (dot(n, eye) < 0.) n = -n;
    float inner = exp(-max(0., length(vHome) - .09) * 14.);
    c = vec3(.05, .043, .043) + vec3(.1, .13, .2) * max(0., n.y) * .5 + vec3(1., .5, .18) * inner * .28 * flicker;
    if (vKind == 2) c *= 1.5;
  }
  c = mix(c, uVoid * 1.6, smoothstep(16., 95., far) * .72);
  color = vec4(c, 1.);
}
