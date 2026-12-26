out vec3 vAt;
out vec4 vClip;
out vec2 vSheet;
void main() {
  vAt = position;
  vSheet = uv;
  vClip = projectionMatrix * viewMatrix * vec4(position, 1.);
  gl_Position = vClip;
}
