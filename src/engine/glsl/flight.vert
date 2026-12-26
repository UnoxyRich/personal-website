in vec4 place;
in vec4 berth;
in vec4 drift;
uniform vec3 uLow;
uniform vec3 uStep;
uniform float uTime;
uniform float uLift;
uniform vec4 uKeep;
out vec3 vAt;
out vec3 vHome;
flat out int vKind;
flat out float vSeed;
void main() {
  vec3 p = uLow + uStep * place.xyz;
  vHome = p;
  vKind = int(place.w + .5);
  vSeed = drift.w;
  // Lanterns leave one after another and keep climbing, swaying on the way.
  float t = clamp(uLift * 1.5 - berth.w * .5, 0., 1.);
  float rise = 1. - pow(1. - t, 2.4);
  float turn = drift.w * 6.283 + uTime * .06 * (drift.w - .5);
  float lean = .06 * sin(uTime * .5 + drift.w * 40.);
  p.xy = mat2(cos(lean), sin(lean), -sin(lean), cos(lean)) * p.xy;
  p.xz = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * p.xz;
  vec3 at = berth.xyz;
  at.y = mix(-5., at.y, rise) + drift.y * sin(uTime * .21 + drift.w * 20.);
  at.x += drift.x * sin(uTime * .17 + drift.w * 31.);
  at.z += drift.z * cos(uTime * .14 + drift.w * 17.);
  vAt = at + p * smoothstep(0., .085, t);
  gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
  // Lanterns drift around the words, never across them.
  vec4 c = projectionMatrix * viewMatrix * vec4(at, 1.);
  if (c.w > 0.) {
    vec2 d = (c.xy / c.w - uKeep.xy) / uKeep.zw;
    vec2 q = d * d * d * d;
    float l = max(.02, pow(q.x + q.y, .25));
    gl_Position.xy += d * (pow(l * l * l * l + 1., .25) / l - 1.) * uKeep.zw * gl_Position.w;
  }
}
