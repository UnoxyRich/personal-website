// Light reaches these surfaces as pictures projected from the player's seat.
// Each depth layer has its own Cycles render with everything nearer removed, so
// a leaf never prints its colour on the wall behind it.
uniform sampler2D uRoom;
uniform sampler2D uCanopy;
uniform sampler2D uHall;
uniform sampler2D uHorizon;
uniform highp sampler2D uSeen;
uniform float uMask;
uniform float uFlip;
uniform mat4 uWatch;
uniform vec3 uWatcher;
uniform float uAsk;
uniform float uPaint;

const vec3 SEAT = vec3(-.798, -.288, 4.78);
const float WATER = -.453;
const float SEEN_NEAR = .3;
const float SEEN_FAR = 260.;

vec2 sight(vec3 p) {
  vec3 r = p - SEAT;
  return r.xy / max(.01, -r.z);
}
vec2 inFrame(vec2 s) {
  return vec2(.5, .5312983) + s * vec2(1.1048689, 1.6388889);
}
vec3 fromRoom(vec3 p) {
  return texture(uRoom, inFrame(sight(p)), -.4).rgb;
}
vec3 fromCanopy(vec3 p) {
  return texture(uCanopy, .5 + sight(p) * vec2(.8, 1.28), -.4).rgb;
}
vec3 fromHall(vec3 p) {
  return texture(uHall, .5 + sight(p) * vec2(.64, 1.024), -.4).rgb;
}
vec3 fromHorizon(vec3 d) {
  d = normalize(d);
  vec2 uv = vec2(atan(d.x, -d.z) * .159154943, asin(clamp(d.y, -1., 1.)) * .318309886) + .5;
  return textureLod(uHorizon, uv, 0.).rgb;
}
// Depth from the watched seat, compared with this point.
float nearestSeen(vec2 uv, float d, float slack) {
  float z = textureLod(uSeen, uv, 0.).r;
  z = SEEN_NEAR * SEEN_FAR / (SEEN_FAR - z * (SEEN_FAR - SEEN_NEAR));
  return 1. - smoothstep(slack, slack * 2.2, d - z);
}
// One when the player can see this point, zero when something is in the way.
float seenFrom(vec3 p) {
  vec4 q = uWatch * vec4(p, 1.);
  float d = q.w;
  if (d < SEEN_NEAR) return 0.;
  vec2 uv = q.xy / d * .5 + .5;
  vec2 rim = smoothstep(vec2(0.), vec2(.003), uv) * smoothstep(vec2(0.), vec2(.003), 1. - uv);
  if (rim.x * rim.y <= 0.) return 0.;
  float slack = .012 + .0042 * d;
  vec2 px = .8 / vec2(textureSize(uSeen, 0));
  float s = nearestSeen(uv + px * vec2(-.38, .92), d, slack) + nearestSeen(uv + px * vec2(.92, .38), d, slack) +
            nearestSeen(uv + px * vec2(.38, -.92), d, slack) + nearestSeen(uv + px * vec2(-.92, -.38), d, slack);
  return .25 * s * rim.x * rim.y;
}
