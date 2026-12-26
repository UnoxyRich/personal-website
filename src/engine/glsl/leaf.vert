in vec4 proto;
in vec4 place;
in vec4 along;
in vec4 across;
uniform vec3 uLow;
uniform vec3 uStep;
uniform float uReach;
uniform float uGrow;
uniform float uTime;
uniform float uStill;
uniform float uCull;
out vec3 vAt;
centroid out vec3 vRest;
out vec3 vNormal;
out vec3 vBary;
out vec2 vLight;
out vec2 vLeaf;
out float vSeed;
#include <leaving>
void main() {
  vec3 root = uLow + uStep * place.xyz;
  vec3 a = along.xyz * uReach * uGrow, b = across.xyz * uReach * uGrow;
  float size = length(a);
  vec3 n = normalize(cross(a, b));
  vSeed = fract(sin(dot(root, vec3(42.67, 149.13, 71.7))) * 1752.33);
  vRest = root + a * proto.x + b * proto.y + n * size * proto.z;
  // Leaves flutter around their stem. The far edge moves the most.
  float reach = length(proto.xy);
  float phase = uTime * 1.25 + dot(root, vec3(2.1, -1.3, 1.1));
  float gust = .13 * sin(phase) + .06 * sin(phase * 2.31 + vSeed * 6.28);
  gust *= 1. - uStill;
  vec3 p = vRest + n * size * (reach * reach * gust * .8 + proto.y * gust * .7);
  p.x += (1. - uStill) * .006 * sin(uTime * .7 + root.y * 1.7 + root.x) * smoothstep(-1.5, 1.5, root.y);
#ifdef REST
  p = mix(p, root, leaving(root, vSeed, uCull));
#endif
  vNormal = n;
  vLight = vec2(mod(place.w, 256.), floor(place.w / 256.)) / 255.;
  vLeaf = proto.xy;
  int corner = gl_VertexID % 3;
  vBary = vec3(corner == 0, corner == 1, corner == 2);
  vAt = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}
