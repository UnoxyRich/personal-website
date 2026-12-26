// Bake how much open sky each sample can see. Depth maps from many directions
// around the set stand in for rays. Two ranges are stored: the whole set, and
// close contact only.
//
//   clang++ -O3 -march=native -std=c++17 shade.cpp -o shade
//   shade <positions.f32> <triangles.u32> <samples.f32 (x y z nx ny nz)> <out.u8 (sky contact)>
#include <atomic>
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <fcntl.h>
#include <sys/mman.h>
#include <sys/stat.h>
#include <thread>
#include <vector>

static const int N = 2048, DIRECTIONS = 224;
struct V { float x, y, z; };
static V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static V unit(V a) { float l = sqrtf(dot(a, a)); return {a.x / l, a.y / l, a.z / l}; }

template <class T> static const T *map(const char *path, size_t &count) {
  int f = open(path, O_RDONLY);
  struct stat s;
  if (f < 0 || fstat(f, &s)) { perror(path); exit(1); }
  count = s.st_size / sizeof(T);
  return (const T *)mmap(0, s.st_size, PROT_READ, MAP_PRIVATE, f, 0);
}

int main(int argc, char **argv) {
  size_t np, nt, ns;
  const float *P = map<float>(argv[1], np);
  const uint32_t *T = map<uint32_t>(argv[2], nt);
  const float *S = map<float>(argv[3], ns);
  ns /= 6;
  // The room, the garden and the near halls. The far ridge has its own shading.
  const V low = {-17, -5.2f, -37}, high = {9.5f, 10, 9};
  const V mid = {(low.x + high.x) / 2, (low.y + high.y) / 2, (low.z + high.z) / 2};
  std::vector<float> sky(ns), skyMax(ns), contact(ns), contactMax(ns);
  std::vector<std::vector<float>> sums(14);
  std::atomic<int> cursor{0};
  std::vector<std::thread> pool;
  for (auto &s : sums) s.assign(ns * 4, 0);
  for (int w = 0; w < 14; w++)
    pool.emplace_back([&, w] {
      std::vector<float> depth(size_t(N) * N);
      std::vector<float> &sum = sums[w];
      for (;;) {
        int k = cursor++;
        if (k >= DIRECTIONS) return;
        // A Fibonacci sphere, keeping directions down to a little below the horizon.
        float y = 1 - 1.18f * (k + .5f) / DIRECTIONS, phi = k * 2.39996323f, r = sqrtf(1 - y * y);
        V d = {r * cosf(phi), y, r * sinf(phi)};
        V side = unit(cross(fabsf(d.y) > .95f ? V{1, 0, 0} : V{0, 1, 0}, d)), up = cross(d, side);
        float hx = 0, hy = 0;
        for (int c = 0; c < 8; c++) {
          V q = V{c & 1 ? high.x : low.x, c & 2 ? high.y : low.y, c & 4 ? high.z : low.z} - mid;
          hx = std::max(hx, fabsf(dot(q, side)));
          hy = std::max(hy, fabsf(dot(q, up)));
        }
        float sx = .5f * N / hx, sy = .5f * N / hy;
        std::fill(depth.begin(), depth.end(), -INFINITY);
        for (size_t t = 0; t + 2 < nt; t += 3) {
          float x[3], v[3], z[3];
          for (int i = 0; i < 3; i++) {
            V q = V{P[3 * size_t(T[t + i])], P[3 * size_t(T[t + i]) + 1], P[3 * size_t(T[t + i]) + 2]} - mid;
            x[i] = .5f * N + dot(q, side) * sx;
            v[i] = .5f * N + dot(q, up) * sy;
            z[i] = dot(q, d);
          }
          float area = (x[1] - x[0]) * (v[2] - v[0]) - (x[2] - x[0]) * (v[1] - v[0]);
          if (area == 0) continue;
          int x0 = std::max(0, (int)ceilf(std::min({x[0], x[1], x[2]}) - .5f)), x1 = std::min(N - 1, (int)floorf(std::max({x[0], x[1], x[2]}) - .5f));
          int y0 = std::max(0, (int)ceilf(std::min({v[0], v[1], v[2]}) - .5f)), y1 = std::min(N - 1, (int)floorf(std::max({v[0], v[1], v[2]}) - .5f));
          for (int j = y0; j <= y1; j++)
            for (int i = x0; i <= x1; i++) {
              float a = i + .5f - x[0], b = j + .5f - v[0];
              float s = (a * (v[2] - v[0]) - (x[2] - x[0]) * b) / area, u = ((x[1] - x[0]) * b - a * (v[1] - v[0])) / area;
              if (s < 0 || u < 0 || s + u > 1) continue;
              float h = z[0] + s * (z[1] - z[0]) + u * (z[2] - z[0]);
              float &o = depth[size_t(j) * N + i];
              if (h > o) o = h;
            }
        }
        for (size_t s = 0; s < ns; s++) {
          V p = {S[6 * s], S[6 * s + 1], S[6 * s + 2]}, n = {S[6 * s + 3], S[6 * s + 4], S[6 * s + 5]};
          bool flat = dot(n, n) < .01f;
          float weight = flat ? 1.f : dot(n, d);
          if (weight <= .02f) continue;
          V q = V{p.x + n.x * .03f, p.y + n.y * .03f, p.z + n.z * .03f} - mid;
          int i = (int)(.5f * N + dot(q, side) * sx), j = (int)(.5f * N + dot(q, up) * sy);
          float gap = -INFINITY;
          if (i >= 0 && j >= 0 && i < N && j < N) gap = depth[size_t(j) * N + i] - dot(q, d);
          bool open = gap < (flat ? .06f : .025f);
          bool clear = open || gap > .9f;
          float zenith = y > 0 ? .35f + .65f * y : .22f;
          sum[4 * s] += open ? weight * zenith : 0;
          sum[4 * s + 1] += weight * zenith;
          sum[4 * s + 2] += clear ? weight : weight * std::min(1.f, std::max(0.f, gap) / .9f);
          sum[4 * s + 3] += weight;
        }
      }
    });
  for (auto &t : pool) t.join();
  FILE *f = fopen(argv[4], "wb");
  for (size_t s = 0; s < ns; s++) {
    float a = 0, b = 0, c = 0, e = 0;
    for (auto &sum : sums) { a += sum[4 * s]; b += sum[4 * s + 1]; c += sum[4 * s + 2]; e += sum[4 * s + 3]; }
    uint8_t v[2] = {(uint8_t)lroundf(255 * (b > 0 ? a / b : 0)), (uint8_t)lroundf(255 * (e > 0 ? c / e : 1))};
    fwrite(v, 1, 2, f);
  }
  fclose(f);
}
