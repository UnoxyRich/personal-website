out vec3 vAt;
void main() {
  vAt = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
}
