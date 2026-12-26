#include <paint>
#include <clay>
centroid in vec3 vAt;
in float vHeight;
in float vSeed;
out vec4 color;
void main() {
  if (uFlip > .5) discard;
  float seen = seenFromSeat(vAt);
  vec3 lit = original(fromHorizon(vAt), vAt, seen);
  vec3 n = normalize(cross(dFdx(vAt), dFdy(vAt)));
  float shown = uMask > 0. ? mix(1., uAsk > 0. ? seenFromPlayer(vAt) : seen, uMask) : 1.;
#ifdef TREE
  vec3 grey = clay(vAt, n, vec2(.18 + .75 * vHeight, .35 + .65 * vHeight), .8 + .5 * vSeed);
#else
  vec3 grey = clay(vAt, n, vec2(.35, .6), .55);
#endif
  grey = mix(grey, uVoid, .25);
  lit = mix(lit * uPaint, needed(grey, vAt), uAsk);
  // The far hill turns to evening first, so its live copy melts into the wider valley.
  vec3 c = mix(grey, lit, shown);
  if (uEvening > 0.) c = mix(c, valley(normalize(vAt - LOOKOUT)), min(1., uEvening * 3.));
  color = vec4(c, 1.);
}
