#include <paint>
#include <clay>
uniform float uLines;
in vec3 vAt;
centroid in vec3 vRest;
in vec3 vNormal;
in vec3 vBary;
in vec2 vLight;
in vec2 vLeaf;
in float vSeed;
out vec4 color;
void main() {
  if (uFlip > .5 && vAt.y < uPlane) discard;
  float seen = seenFromSeat(vRest);
  vec3 lit = original(fromCanopy(vRest), vRest, seen);
  float shown = uMask > 0. ? mix(1., uAsk > 0. ? seenFromPlayer(vRest) : seen, uMask) : 1.;
  vec3 grey = lit;
  if (shown < 1. || uAsk > 0.) {
    grey = clay(vAt, normalize(vNormal), vec2(vLight.x, .55 + .45 * vLight.y), .8 + .35 * vSeed);
    grey += vec3(.07, .09, .125) * edgeLine(vBary, .9) * uLines;
    grey = intoVoid(grey, vAt);
  }
  lit = mix(lit * uPaint, needed(grey, vAt), uAsk);
  color = vec4(toEvening(mix(grey, lit, shown), vRest), 1.);
}
