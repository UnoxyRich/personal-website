// Unneeded pieces leave from the far edge of the set towards the seat.
float leaving(vec3 p, float seed, float amount) {
  float order = .62 * (1. - clamp(length(p.xz - vec2(-.8, 4.)) / 40., 0., 1.)) + .38 * seed;
  return smoothstep(0., 1., (amount * 1.3 - order) / .3);
}
