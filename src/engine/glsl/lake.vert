out vec3 vAt;
out vec4 vClip;
void main() {
  vAt = position;
  vClip = projectionMatrix * viewMatrix * vec4(position, 1.);
  gl_Position = vClip;
}
