#include <paint>
#include <clay>
in vec3 vAt;
in float vHeight;
in float vSeed;
out vec4 color;
void main() {
  if (uFlip > .5) discard;
  vec3 lit = fromHorizon(vAt);
  vec3 n = normalize(cross(dFdx(vAt), dFdy(vAt)));
  float shown = uMask > 0. ? mix(1., seenFrom(vAt), uMask) : 1.;
#ifdef TREE
  vec3 grey = clay(vAt, n, vec2(.18 + .75 * vHeight, .35 + .65 * vHeight), .8 + .5 * vSeed);
#else
  vec3 grey = clay(vAt, n, vec2(.35, .6), .55);
#endif
  grey = mix(grey, uVoid, .25);
  lit = mix(lit * uPaint, needed(grey, vAt), uAsk);
  color = vec4(mix(grey, lit, shown), 1.);
}
