in vec4 place;
in float trial;
uniform vec3 uLow;
uniform vec3 uStep;
uniform float uLoss[64];
uniform float uShown;
uniform vec4 uChart;
uniform vec2 uSpan;
uniform float uBest;
uniform float uDock;
uniform vec3 uHome;
uniform float uTime;
out vec3 vAt;
out vec3 vNormal;
out vec3 vBary;
out float vHeat;
out float vFade;
flat out float vWin;
void main() {
  int i = int(trial + .5);
  vec3 p = uLow + uStep * place.xyz;
  // Each attempt drops in, turns once and hangs at the height of its error.
  float t = smoothstep(0., 3., uShown - trial);
  float settle = 1. - pow(1. - t, 3.);
  float win = float(abs(trial - uBest) < .5);
  float size = uChart.w * (win > .5 ? 1.35 : 1.) * settle;
  float a = (1. - settle) * 3.4 + .5 + .12 * sin(uTime * .8 + trial * 1.7);
  mat2 r = mat2(cos(a), -sin(a), sin(a), cos(a));
  p *= size;
  p.xz = r * p.xz;
  vec3 at = uChart.xyz + vec3(trial * uSpan.x, uLoss[i] * uSpan.y + (1. - settle) * .16, 0.);
  if (win > .5) {
    float d = uDock * uDock * (3. - 2. * uDock);
    at = mix(at, uHome, d) + vec3(0., .1, .12) * sin(d * 3.1416);
    p *= mix(1., 1. / max(.001, size) , d);
  }
  vAt = at + p;
  int corner = gl_VertexID % 3;
  vBary = vec3(corner == 0, corner == 1, corner == 2);
  vHeat = 1. - smoothstep(0., 130., uLoss[i]);
  vFade = t;
  vWin = win;
  vNormal = vec3(0.);
  gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
}
