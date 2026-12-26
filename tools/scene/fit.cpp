// Propose, draw, compare, keep.
//
// For every solid object in the raw export this proposes lighter versions with
// meshoptimizer, draws each one from the player's seat (five eye positions plus
// the reflection in the table) and compares it, pixel by pixel, with the original.
// A proposal survives only when the picture stays the same within a tolerance.
// Every trial is logged, including the rejected ones.
//
//   clang++ -O3 -march=native -std=c++17 -I <meshoptimizer>/src fit.cpp <meshoptimizer>/src/*.cpp -o fit
//   fit <raw dir> <work list> <output dir>
//
// The work list has one line per object. The last two numbers cap the size of a
// proposed change, in screen pixels, for pieces the player can and cannot see.
// A negative cap means the object only takes part as an occluder.
//   index vertexBase vertices triangleBase triangles seenCap unseenCap
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fcntl.h>
#include <mutex>
#include <string>
#include <sys/mman.h>
#include <sys/stat.h>
#include <thread>
#include <vector>
#include "meshoptimizer.h"

static const int W = 1920, H = 1294;
static const float FOCAL = 1.1048688888549805f, SHIFT = -.0210999995470047f, NEAR = .02f;
static const float TABLE = -.453f;
struct Eye { float x, y, z; bool mirrored; };
static const std::vector<Eye> eyes = {
    {-.798f, -.288f, 4.78f, false}, {-.968f, -.288f, 4.78f, false}, {-.628f, -.288f, 4.78f, false},
    {-.798f, -.198f, 4.78f, false}, {-.798f, -.358f, 4.78f, false}, {-.798f, 2 * TABLE + .288f, 4.78f, true}};

template <class T> static const T *map(const std::string &path) {
  int f = open(path.c_str(), O_RDONLY);
  struct stat s;
  if (f < 0 || fstat(f, &s)) { perror(path.c_str()); exit(1); }
  return (const T *)mmap(0, s.st_size, PROT_READ, MAP_PRIVATE, f, 0);
}

static const float *P;
static const uint32_t *T;
static const uint8_t *skip;
struct Buffer { std::vector<float> z; std::vector<uint32_t> owner; };
static std::vector<Buffer> reference;

struct Object { int index; size_t vb, vn, tb, tn; float seen, unseen; };
// A connected piece of an object. One roof is thousands of separate tiles, and
// each of them gets its own proposals.
struct Piece { int object; std::vector<uint32_t> index; };
static std::vector<Piece> pieces;

// Calls plot(x, y, depth) for every covered pixel centre of one triangle.
template <class F> static void raster(const Eye &e, const float *a, const float *b, const float *c, F plot) {
  if (e.mirrored && a[1] < TABLE && b[1] < TABLE && c[1] < TABLE) return;
  float v[3][3];
  const float *src[3] = {a, b, c};
  int behind = 0;
  for (int k = 0; k < 3; k++) {
    v[k][0] = src[k][0] - e.x; v[k][1] = src[k][1] - e.y; v[k][2] = src[k][2] - e.z;
    behind += v[k][2] > -NEAR;
  }
  if (behind == 3) return;
  float o[4][3];
  int n = 0;
  for (int k = 0; k < 3; k++) {
    const float *p = v[k], *q = v[(k + 1) % 3];
    bool pi = p[2] <= -NEAR, qi = q[2] <= -NEAR;
    if (pi) memcpy(o[n++], p, 12);
    if (pi != qi) {
      float s = (-NEAR - p[2]) / (q[2] - p[2]);
      for (int m = 0; m < 3; m++) o[n][m] = p[m] + s * (q[m] - p[m]);
      n++;
    }
  }
  for (int f = 2; f < n; f++) {
    const float *g[3] = {o[0], o[f - 1], o[f]};
    float x[3], y[3], w[3];
    for (int i = 0; i < 3; i++) {
      w[i] = -1.f / g[i][2];
      x[i] = (.5f + FOCAL * g[i][0] * w[i]) * W;
      y[i] = .5f * H - (FOCAL * g[i][1] * w[i] - SHIFT) * W;
    }
    double area = double(x[1] - x[0]) * (y[2] - y[0]) - double(x[2] - x[0]) * (y[1] - y[0]);
    if (area == 0 || !std::isfinite(area)) continue;
    int x0 = (int)std::max(0.f, ceilf(std::min({x[0], x[1], x[2]}) - .5f)), x1 = (int)std::min(W - 1.f, floorf(std::max({x[0], x[1], x[2]}) - .5f));
    int y0 = (int)std::max(0.f, ceilf(std::min({y[0], y[1], y[2]}) - .5f)), y1 = (int)std::min(H - 1.f, floorf(std::max({y[0], y[1], y[2]}) - .5f));
    double inv = 1. / area;
    for (int j = y0; j <= y1; j++)
      for (int i = x0; i <= x1; i++) {
        double px = i + .5 - x[0], py = j + .5 - y[0];
        double u = (px * (y[2] - y[0]) - (x[2] - x[0]) * py) * inv, t = ((x[1] - x[0]) * py - px * (y[1] - y[0])) * inv;
        if (u < 0 || t < 0 || u + t > 1) continue;
        plot(i, j, float(1. / ((1 - u - t) * w[0] + u * w[1] + t * w[2])));
      }
  }
}

struct Score { int visible, holes, spill; };
static std::vector<std::vector<int>> owned;

// How many pixels change if this piece is drawn with the proposed triangles?
static Score compare(uint32_t piece, const std::vector<uint32_t> &index, std::vector<uint32_t> &stamp, uint32_t &clock) {
  Score total = {0, 0, 0};
  for (size_t e = 0; e < eyes.size(); e++) {
    const Buffer &ref = reference[e];
    clock++;
    int covered = 0, spill = 0;
    for (size_t t = 0; t < index.size(); t += 3)
      raster(eyes[e], P + 3 * size_t(index[t]), P + 3 * size_t(index[t + 1]), P + 3 * size_t(index[t + 2]), [&](int x, int y, float z) {
        size_t k = size_t(y) * W + x;
        if (stamp[k] == clock) return;
        if (ref.owner[k] == piece) { stamp[k] = clock; covered++; }
        else if (z < ref.z[k] * .9985f) { stamp[k] = clock; spill++; }
      });
    total.visible += owned[e][piece];
    total.holes += owned[e][piece] - covered;
    total.spill += spill;
  }
  return total;
}

static uint32_t root(std::vector<uint32_t> &up, uint32_t v) {
  while (up[v] != v) v = up[v] = up[up[v]];
  return v;
}

static void split(const Object &o) {
  std::vector<uint32_t> remap(o.vn), first(o.vn, UINT32_MAX), up(o.vn);
  meshopt_Stream s = {P + 3 * o.vb, 12, 12};
  meshopt_generateVertexRemapMulti(remap.data(), nullptr, o.vn, o.vn, &s, 1);
  for (size_t v = 0; v < o.vn; v++) if (first[remap[v]] == UINT32_MAX) first[remap[v]] = (uint32_t)v;
  for (size_t v = 0; v < o.vn; v++) up[v] = (uint32_t)v;
  std::vector<uint32_t> tri(o.tn * 3);
  for (size_t k = 0; k < tri.size(); k++) tri[k] = first[remap[T[3 * o.tb + k] - o.vb]];
  for (size_t t = 0; t < tri.size(); t += 3)
    for (int k = 1; k < 3; k++) {
      uint32_t a = root(up, tri[t]), b = root(up, tri[t + k]);
      if (a != b) up[std::max(a, b)] = std::min(a, b);
    }
  std::vector<int> slot(o.vn, -1);
  for (size_t t = 0; t < tri.size(); t += 3) {
    if (tri[t] == tri[t + 1] || tri[t + 1] == tri[t + 2] || tri[t] == tri[t + 2]) continue;
    uint32_t r = root(up, tri[t]);
    if (slot[r] < 0) { slot[r] = (int)pieces.size(); pieces.push_back({o.index, {}}); }
    for (int k = 0; k < 3; k++) pieces[slot[r]].index.push_back(uint32_t(tri[t + k] + o.vb));
  }
}

int main(int argc, char **argv) {
  if (argc < 4) return 1;
  std::string raw = argv[1], out = argv[3];
  P = map<float>(raw + "/positions.f32");
  T = map<uint32_t>(raw + "/triangles.u32");
  skip = map<uint8_t>(raw + "/skip.u8");
  std::vector<Object> all;
  {
    FILE *f = fopen(argv[2], "r");
    Object o;
    while (fscanf(f, "%d %zu %zu %zu %zu %f %f", &o.index, &o.vb, &o.vn, &o.tb, &o.tn, &o.seen, &o.unseen) == 7) all.push_back(o);
    fclose(f);
  }
  for (const Object &o : all) if (o.seen > 0) split(o);
  // Reference buffers, one per eye, from the untouched geometry.
  reference.resize(eyes.size());
  owned.assign(eyes.size(), std::vector<int>(pieces.size(), 0));
  std::vector<std::thread> pool;
  for (size_t e = 0; e < eyes.size(); e++)
    pool.emplace_back([&, e] {
      Buffer &b = reference[e];
      b.z.assign(size_t(W) * H, INFINITY);
      b.owner.assign(size_t(W) * H, UINT32_MAX);
      auto draw = [&](uint32_t i, uint32_t j, uint32_t k, uint32_t owner) {
        raster(eyes[e], P + 3 * size_t(i), P + 3 * size_t(j), P + 3 * size_t(k), [&](int x, int y, float z) {
          size_t q = size_t(y) * W + x;
          if (z < b.z[q]) { b.z[q] = z; b.owner[q] = owner; }
        });
      };
      for (const Object &o : all)
        if (o.seen <= 0)
          for (size_t t = o.tb; t < o.tb + o.tn; t++)
            if (!skip[t]) draw(T[3 * t], T[3 * t + 1], T[3 * t + 2], UINT32_MAX);
      for (size_t p = 0; p < pieces.size(); p++)
        for (size_t t = 0; t < pieces[p].index.size(); t += 3)
          draw(pieces[p].index[t], pieces[p].index[t + 1], pieces[p].index[t + 2], (uint32_t)p);
      for (uint32_t w : b.owner) if (w != UINT32_MAX) owned[e][w]++;
    });
  for (auto &t : pool) t.join();
  pool.clear();
  std::vector<const Object *> objects;
  for (const Object &o : all) {
    if (o.index >= (int)objects.size()) objects.resize(o.index + 1);
    objects[o.index] = &o;
  }
  FILE *log = fopen((out + "/trials.csv").c_str(), "w");
  fprintf(log, "piece,object,trial,errorPixels,triangles,visible,holes,spill,kept\n");
  std::vector<std::vector<uint32_t>> chosen(pieces.size());
  std::vector<Score> scores(pieces.size());
  std::vector<std::string> lines(pieces.size());
  std::atomic<size_t> cursor{0};
  std::atomic<long> trials{0}, kept{0};
  for (int w = 0; w < 14; w++)
    pool.emplace_back([&] {
      std::vector<uint32_t> stamp(size_t(W) * H, 0);
      uint32_t clock = 0;
      for (;;) {
        size_t n = cursor++;
        if (n >= pieces.size()) return;
        const Piece &piece = pieces[n];
        const Object &o = *objects[piece.object];
        // Compact the vertices so tiny pieces stay cheap.
        std::vector<uint32_t> used(piece.index), local(piece.index.size());
        std::sort(used.begin(), used.end());
        used.erase(std::unique(used.begin(), used.end()), used.end());
        std::vector<float> xyz(used.size() * 3);
        float near = INFINITY;
        for (size_t v = 0; v < used.size(); v++) {
          memcpy(&xyz[3 * v], P + 3 * size_t(used[v]), 12);
          float d = eyes[0].z - xyz[3 * v + 2];
          if (d > .3f) near = std::min(near, d);
        }
        for (size_t k = 0; k < local.size(); k++)
          local[k] = uint32_t(std::lower_bound(used.begin(), used.end(), piece.index[k]) - used.begin());
        if (!std::isfinite(near)) near = 4;
        float pixel = near / (FOCAL * W);
        std::vector<uint32_t> best = piece.index, next(local.size());
        Score original = compare((uint32_t)n, best, stamp, clock), bestScore = original;
        float limit = original.visible ? o.seen : o.unseen;
        int allowed = std::max(3, std::min(int(.02 * original.visible), 40 + int(.003 * original.visible)));
        int trial = 0;
        auto attempt = [&](float px) {
          float reached = 0;
          size_t count = meshopt_simplify(next.data(), local.data(), local.size(), xyz.data(), used.size(), 12, 0, px * pixel,
                                          meshopt_SimplifyErrorAbsolute, &reached);
          std::vector<uint32_t> proposal(count);
          for (size_t k = 0; k < count; k++) proposal[k] = used[next[k]];
          Score score = compare((uint32_t)n, proposal, stamp, clock);
          bool ok = count > 0 && score.holes + score.spill <= allowed;
          char text[128];
          snprintf(text, sizeof text, "%zu,%d,%d,%.3f,%zu,%d,%d,%d,%d\n", n, piece.object, trial++, px, count / 3, score.visible, score.holes, score.spill, ok);
          lines[n] += text;
          trials++;
          if (ok) kept++;
          if (ok && count <= best.size()) { best = proposal; bestScore = score; }
          return ok;
        };
        if (piece.index.size() > 36) {
          float good = 0, bad = 0;
          for (float px = .35f; px <= limit * 1.01f; px *= 2.f) {
            if (attempt(px)) good = px; else { bad = px; break; }
          }
          if (bad > 0)
            for (int k = 0; k < 3; k++) {
              float px = good > 0 ? sqrtf(good * bad) : bad * .4f;
              if (attempt(px)) good = px; else bad = px;
            }
        }
        chosen[n] = best;
        scores[n] = bestScore;
      }
    });
  for (auto &t : pool) t.join();
  FILE *result = fopen((out + "/kept.bin").c_str(), "wb");
  FILE *summary = fopen((out + "/kept.csv").c_str(), "w");
  fprintf(summary, "piece,object,before,after,visible,changed\n");
  for (size_t n = 0; n < pieces.size(); n++) {
    fputs(lines[n].c_str(), log);
    uint32_t head[2] = {(uint32_t)pieces[n].object, (uint32_t)chosen[n].size()};
    fwrite(head, 4, 2, result);
    fwrite(chosen[n].data(), 4, chosen[n].size(), result);
    fprintf(summary, "%zu,%d,%zu,%zu,%d,%d\n", n, pieces[n].object, pieces[n].index.size() / 3, chosen[n].size() / 3, scores[n].visible, scores[n].holes + scores[n].spill);
  }
  fclose(log);
  fclose(result);
  fclose(summary);
  printf("%zu pieces, %ld trials, %ld kept, %ld rejected\n", pieces.size(), trials.load(), kept.load(), trials.load() - kept.load());
}
