in vec2 corner;
in vec4 from;
in vec4 to;
uniform vec3 uLow;
uniform vec3 uStep;
uniform float uThick;
uniform float uCull;
out vec3 vAt;
centroid out vec3 vRest;
out vec3 vNormal;
out vec3 vBary;
out vec2 vLight;
#include <leaving>
void main() {
  // Two triangles per twig, always turned towards the camera.
  vec3 a = uLow + uStep * from.xyz, b = uLow + uStep * to.xyz;
  vec2 r = vec2(mod(from.w, 256.), floor(from.w / 256.)) / 255. * uThick;
  vec3 centre = mix(a, b, corner.y);
  vec3 eye = normalize(cameraPosition - centre);
  vec3 side = cross(b - a, eye);
  side *= inversesqrt(max(1e-12, dot(side, side)));
  vNormal = normalize(eye + side * corner.x * .8);
  vRest = centre + side * corner.x * mix(r.x, r.y, corner.y);
  vec3 p = vRest;
#ifdef REST
  float seed = fract(sin(dot(a, vec3(12.98, 78.23, 37.7))) * 43758.5);
  p = mix(p, a, leaving(a, seed, uCull));
#endif
  vLight = vec2(mod(to.w, 256.), floor(to.w / 256.)) / 255.;
  vBary = vec3(1.);
  vAt = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}
