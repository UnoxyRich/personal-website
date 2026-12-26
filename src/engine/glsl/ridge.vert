in vec4 place;
#ifdef TREE
in vec3 where;
in vec3 rowX;
in vec3 rowY;
in vec3 rowZ;
uniform vec3 uFieldLow;
uniform vec3 uFieldStep;
uniform float uReach;
#endif
uniform vec3 uLow;
uniform vec3 uStep;
uniform float uCull;
centroid out vec3 vAt;
out float vHeight;
out float vSeed;
#include <leaving>
void main() {
  vec3 p = uLow + uStep * place.xyz;
  vHeight = 0.;
  vSeed = .5;
#ifdef TREE
  vHeight = place.z / 65535.;
  vec3 foot = uFieldLow + uFieldStep * where;
  vSeed = fract(sin(dot(foot.xz, vec2(12.98, 78.23))) * 43758.5);
  float gone = leaving(vec3(0., 0., -40.), vSeed, uCull);
  p = foot + vec3(dot(rowX, p), dot(rowY, p), dot(rowZ, p)) * uReach * (1. - gone);
#else
  p.y -= 14. * smoothstep(.3, 1., uCull * 1.5);
  // Close the last patch of ground before its draw call is skipped.
  p = mix(p, vec3(0., -16., -40.), smoothstep(.55, .95, uCull));
#endif
  vAt = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}
