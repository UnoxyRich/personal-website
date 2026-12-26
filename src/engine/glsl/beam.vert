in float along;
in float edge;
out float vAlong;
out float vEdge;
out vec3 vAt;
void main() {
  vAlong = along;
  vEdge = edge;
  vec4 p = modelMatrix * vec4(position, 1.);
  vAt = p.xyz;
  gl_Position = projectionMatrix * viewMatrix * p;
}
