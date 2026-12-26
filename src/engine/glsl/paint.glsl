// Light reaches these surfaces as pictures projected from the player's seat.
// Each depth layer has its own Cycles render with everything nearer removed, so
// a leaf never prints its colour on the wall behind it.
uniform sampler2D uRoom;
uniform sampler2D uCanopy;
uniform sampler2D uHall;
uniform sampler2D uHorizon;
uniform sampler2D uWell;
uniform highp sampler2DShadow uSeat;
uniform highp sampler2DShadow uDeep;
uniform highp sampler2D uSeen;
uniform float uMask;
uniform float uFlip;
uniform mat4 uWatch;
uniform vec3 uWatcher;
uniform float uAsk;
uniform float uPaint;
uniform float uSharp;
// Size of one pixel at a distance of one metre.
uniform float uDot;
// How far the camera has left the seat: 0 in it, 1 from a step away.
uniform float uStray;
uniform sampler2D uStates;
uniform vec4 uLights;
uniform float uEvening;
uniform float uPlane;
uniform sampler2D uValley;
uniform sampler2D uShore;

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
// How much of the finished light is on: moon, garden lamps, temple, then lantern and
// room. Each stage is a Cycles render, stored as a share of the finished picture.
vec3 lamps(vec2 uv, float row) {
  if (uLights.w >= 1.) return vec3(1.);
  uv = (clamp(uv, vec2(.001, .002), vec2(.999, .998)) + vec2(0., row)) * vec2(.25, .2);
  vec3 r = textureLod(uStates, uv, 0.).rgb;
  r = mix(r, textureLod(uStates, uv + vec2(.25, 0.), 0.).rgb, uLights.x);
  r = mix(r, textureLod(uStates, uv + vec2(.5, 0.), 0.).rgb, uLights.y);
  r = mix(r, textureLod(uStates, uv + vec2(.75, 0.), 0.).rgb, uLights.z);
  return mix(r * r, vec3(1.), uLights.w);
}
// The level of detail that fits one pixel, from the distance to the camera and to the
// place the picture was taken from. The usual way compares neighbouring pixels. That goes
// wrong on surfaces seen edge-on and leaves dark dots on every outline. Slanted surfaces
// seen from elsewhere do need it, so there it may move the result a little.
float detail(sampler2D map, vec2 uv, float across, float near, float away) {
  vec2 size = vec2(textureSize(map, 0));
  float fit = log2(max(1e-4, uDot * across * size.x * max(.05, away) / max(.01, near)));
  if (uStray > 0.) {
    vec2 x = dFdx(uv) * size, y = dFdy(uv) * size;
    fit = clamp(.5 * log2(clamp(max(dot(x, x), dot(y, y)), 1e-6, 1e6)), fit - 1.5 * uStray, fit + 1.5 * uStray);
  }
  return fit + uSharp;
}
float away(vec3 p) {
  return -(viewMatrix * vec4(p, 1.)).z;
}
vec3 fromRoom(vec3 p) {
  vec2 uv = inFrame(sight(p));
  return textureLod(uRoom, uv, detail(uRoom, uv, 1.1048689, SEAT.z - p.z, away(p))).rgb * lamps(uv, 0.);
}
vec3 fromCanopy(vec3 p) {
  vec2 uv = .5 + sight(p) * vec2(.8, 1.28);
  return textureLod(uCanopy, uv, detail(uCanopy, uv, .8, SEAT.z - p.z, away(p))).rgb * lamps(uv, 1.);
}
vec3 fromHall(vec3 p) {
  vec2 uv = .5 + sight(p) * vec2(.64, 1.024);
  return textureLod(uHall, uv, detail(uHall, uv, .64, SEAT.z - p.z, away(p))).rgb * lamps(uv, 2.);
}
vec3 fromHorizon(vec3 d) {
  d = normalize(d);
  vec2 uv = vec2(atan(d.x, -d.z) * .159154943, asin(clamp(d.y, -1., 1.)) * .318309886) + .5;
  return textureLod(uHorizon, uv, 0.).rgb * lamps(uv, 3.);
}
// The last chapter ends at a lookout above the garden. Blender rendered the whole
// valley from there. Seen from that point, every surface finds its own colour in it.
const vec3 LOOKOUT = vec3(-.9, 4.4, .6);
vec2 toValley(vec3 d) {
  vec2 uv = vec2(atan(d.x, -d.z) / 2.44346095 + .5, (asin(clamp(d.y, -1., 1.)) + .59341195) / 1.57079633);
  uv.x = 1. - abs(1. - mod(uv.x, 2.));
  uv.y = clamp(uv.y, .001, .999);
  return uv;
}
vec3 valley(vec3 d) {
  return textureLod(uValley, toValley(d), 0.).rgb;
}
vec3 toEvening(vec3 c, vec3 p) {
  return uEvening > 0. ? mix(c, valley(normalize(p - LOOKOUT)), uEvening) : c;
}
float visible(highp sampler2DShadow map, vec2 uv, float d, float slack) {
  float near = max(SEEN_NEAR, d - slack);
  float z = SEEN_FAR * (near - SEEN_NEAR) / (near * (SEEN_FAR - SEEN_NEAR));
  vec2 px = (1.1 + 2.7 * uStray) / vec2(textureSize(map, 0));
  return .25 * (texture(map, vec3(uv + px * vec2(-.38, .92), z)) + texture(map, vec3(uv + px * vec2(.92, .38), z)) +
                texture(map, vec3(uv + px * vec2(.38, -.92), z)) + texture(map, vec3(uv + px * vec2(-.92, -.38), z)));
}
float inside(vec2 uv) {
  vec2 rim = smoothstep(vec2(0.), vec2(.002), uv) * smoothstep(vec2(0.), vec2(.002), 1. - uv);
  return rim.x * rim.y;
}
// One when the original picture shows this point, zero when something stood in front.
float seenFromSeat(vec3 p) {
  float d = SEAT.z - p.z;
  if (d < SEEN_NEAR) return 0.;
  vec2 uv = inFrame(sight(p));
  float rim = inside(uv);
  return rim > 0. ? rim * visible(uSeat, uv, d, .025 + .008 * d) : 0.;
}
// The seat's twin under the water, looking up at what the table reflects.
const vec3 WELL = vec3(-.798, -.618, 4.78);
vec2 inWell(vec2 s) {
  return vec2(.5, .052) + s * vec2(1., 2.1333333);
}
// Whatever the original render shows keeps its exact colour. The other renders only
// fill in what it could not see. Reflections ask the picture taken from below. In the
// seat edges line up by themselves. Away from it they need a margin, or the outline of
// whatever stood in front would be printed on the things behind it.
float trust(float seen) {
  return smoothstep(.72 * uStray, .3 + .7 * uStray, seen);
}
// Swaying leaves open tiny gaps. Seen from the seat, a gap with nothing but leaves around
// it keeps the colour of the leaves, so the wall far behind does not flicker through.
float buried(vec2 uv, float d) {
  // A camera shift opens real gaps behind the lantern and window frame.
  // Fade the small wind correction out over the first seven centimetres.
  if (uStray >= .23) return 0.;
  float near = max(SEEN_NEAR, d - .025 - .008 * d);
  float z = SEEN_FAR * (near - SEEN_NEAR) / (near * (SEEN_FAR - SEEN_NEAR));
  vec2 px = 9. / vec2(textureSize(uSeat, 0));
  float open = texture(uSeat, vec3(uv + px * vec2(-.38, .92), z)) + texture(uSeat, vec3(uv + px * vec2(.92, .38), z)) +
               texture(uSeat, vec3(uv + px * vec2(.38, -.92), z)) + texture(uSeat, vec3(uv + px * vec2(-.92, -.38), z));
  float wind = (1. - uStray) * (1. - smoothstep(.01, .23, uStray));
  return wind * (1. - smoothstep(0., 1., open));
}
vec3 original(vec3 fill, vec3 p, float seen) {
  if (uFlip > .5) {
    vec3 r = p - WELL;
    float d = -r.z;
    if (d < SEEN_NEAR) return fill;
    vec2 uv = inWell(r.xy / d);
    float rim = inside(uv);
    if (rim <= 0.) return fill;
    float sure = trust(rim * visible(uDeep, uv, d, .035 + .012 * d));
    return mix(fill, textureLod(uWell, uv, detail(uWell, uv, 1., d, away(p))).rgb * lamps(uv, 4.), sure);
  }
  float sure = trust(seen), d = SEAT.z - p.z;
  if (sure < 1. && d > SEEN_NEAR) {
    vec2 uv = inFrame(sight(p));
    sure = max(sure, inside(uv) * buried(uv, d));
  }
  return sure > 0. ? mix(fill, fromRoom(p), sure) : fill;
}
// Far away only the direction matters.
vec3 originalSky(vec3 fill, vec3 d) {
  if (d.z >= 0.) return fill;
  vec2 ray = d.xy / -d.z, uv = uFlip > .5 ? inWell(ray) : inFrame(ray);
  float rim = inside(uv);
  if (rim <= 0.) return fill;
  float open = uFlip > .5 ? visible(uDeep, uv, 110., 0.) : visible(uSeat, uv, 110., 0.);
  vec3 c = uFlip > .5 ? textureLod(uWell, uv, detail(uWell, uv, 1., 1., 1.)).rgb * lamps(uv, 4.)
                      : textureLod(uRoom, uv, detail(uRoom, uv, 1.1048689, 1., 1.)).rgb * lamps(uv, 0.);
  float sure = trust(open * rim);
  if (uFlip < .5 && sure < 1.) sure = max(sure, rim * buried(uv, 110.));
  return mix(fill, c, sure);
}
// The same question for a player who walks around.
float seenFromPlayer(vec3 p) {
  vec4 q = uWatch * vec4(p, 1.);
  float d = q.w;
  if (d < SEEN_NEAR) return 0.;
  vec2 uv = q.xy / d * .5 + .5;
  float rim = inside(uv);
  if (rim <= 0.) return 0.;
  float slack = .02 + .008 * d, s = 0.;
  vec2 px = .8 / vec2(textureSize(uSeen, 0));
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(i == 0 ? -.38 : i == 1 ? .92 : i == 2 ? .38 : -.92, i == 0 ? .92 : i == 1 ? .38 : i == 2 ? -.92 : -.38);
    float z = textureLod(uSeen, uv + px * o, 0.).r;
    z = SEEN_NEAR * SEEN_FAR / (SEEN_FAR - z * (SEEN_FAR - SEEN_NEAR));
    s += 1. - smoothstep(slack, slack * 2., d - z);
  }
  return .25 * s * rim;
}
// Blend camera visibility itself as the observer starts and stops walking.
float subjectVisibility(vec3 p, float seat) {
  if (uAsk <= 0.) return seat;
  return mix(seat, seenFromPlayer(p), uAsk);
}
