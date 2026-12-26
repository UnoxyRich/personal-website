in vec4 place;
in vec4 centre;
in vec4 facing;
uniform vec3 uLow;
uniform vec3 uStep;
uniform float uCull;
uniform float uEvening;
out vec3 vAt;
centroid out vec3 vRest;
out vec3 vNormal;
out vec3 vBary;
out vec2 vLight;
#include <leaving>
void main() {
  vec3 p = uLow + uStep * place.xyz;
  vRest = p;
  vNormal = facing.xyz;
  vLight = vec2(mod(place.w, 256.), floor(place.w / 256.)) / 255.;
  int corner = gl_VertexID % 3;
  vBary = vec3(corner == 0, corner == 1, corner == 2);
#ifdef REST
  vec3 c = uLow + uStep * centre.xyz;
  p = mix(p, c, leaving(c, centre.w / 65535., uCull));
#endif
#ifdef OUTER
  // This hall leans, which only works from the seat. It leaves before the lake arrives.
  p.y -= 16. * smoothstep(0., .6, uEvening);
#endif
  vAt = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}
