#include <paint>
#include <clay>
uniform float uLines;
in vec3 vAt;
in vec3 vRest;
in vec3 vNormal;
in vec3 vBary;
in vec2 vLight;
out vec4 color;
void main() {
  if (uFlip > .5 && vAt.y < WATER) discard;
  vec3 n = normalize(vNormal);
#if defined(ROOM)
  vec3 lit = fromRoom(vRest);
#elif defined(WOOD)
  vec3 lit = fromCanopy(vRest);
#else
  vec3 lit = fromHall(vRest);
#endif
  float shown = 1.;
  if (uMask > 0.) {
    shown = seenFrom(vRest);
#ifndef WOOD
    shown *= smoothstep(-.02, .06, dot(n, normalize(uWatcher - vRest)));
#endif
    shown = mix(1., shown, uMask);
  }
  vec3 grey = lit;
  if (shown < 1. || uAsk > 0.) {
    grey = clay(vAt, n, vLight, 1.);
#ifndef ROOM
    grey += vec3(.105, .135, .19) * edgeLine(vBary, 1.) * uLines * (.15 + .85 * clamp(vLight.x, 0., 1.));
#endif
    grey = intoVoid(grey, vAt);
  }
  lit = mix(lit * uPaint, needed(grey, vAt), uAsk);
  color = vec4(mix(grey, lit, shown), 1.);
}
