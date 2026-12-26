in vec4 from;
#ifdef HEAVY
in vec4 onto;
uniform float uSettle;
#endif
in vec4 facing;
in vec2 part;
uniform vec4 uParts[76];
uniform vec3 uLows[76];
uniform vec3 uSteps[76];
uniform float uOpen;
uniform mat4 uTurn;
out vec3 vAt;
out vec3 vRest;
out vec3 vHome;
out vec3 vNormal;
out vec3 vBary;
flat out int vKind;
flat out int vRegion;
void main() {
  int i = int(part.x + .5);
  vec3 low = uLows[i], size = uSteps[i];
  vec3 p = low + size * from.xyz;
#ifdef HEAVY
  // Every source vertex slides to the fitted vertex it merges with.
  vec3 target = low + size * onto.xyz;
  float seed = fract(sin(dot(target, vec3(127.1, 311.7, 74.7))) * 43758.5);
  float m = smoothstep(0., 1., clamp((uSettle * 1.45 - seed * .45), 0., 1.));
  p = mix(p, target, m);
#endif
  vHome = p;
  vRest = p;
  p += uParts[i].xyz * uOpen;
  vKind = int(part.y + .5) / 16;
  vRegion = int(part.y + .5) % 16;
  int corner = gl_VertexID % 3;
  vBary = vec3(corner == 0, corner == 1, corner == 2);
  vNormal = mat3(uTurn) * facing.xyz;
  vAt = (uTurn * vec4(p, 1.)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
}
