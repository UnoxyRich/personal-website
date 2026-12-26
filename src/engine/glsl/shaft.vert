in float along;
in vec3 outward;
out float vAlong;
out vec3 vOut;
out vec3 vAt;
void main() {
  vAlong = along;
  vOut = outward;
  vAt = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
}
