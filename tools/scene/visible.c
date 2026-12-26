// Which triangles can the player actually see?
//
// Rasterizes the raw export into a 64-bit depth + triangle-id buffer from a set
// of eye positions and records every triangle that owns at least one pixel.
//
//   clang -O3 -march=native -o visible visible.c -lpthread
//   visible <raw dir> <vertex count> <triangle count> <width> <height> <focal> <shiftY> \
//           <skip.u8 | -> <out.u8> [--image id.u32] x y z [x y z ...]
//
// focal is in units of the image width. shiftY is Blender's lens shift. A negative
// eye.w is not needed: pass the mirrored eye as an ordinary position with --mirror y.
#include <fcntl.h>
#include <math.h>
#include <pthread.h>
#include <stdatomic.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/mman.h>
#include <sys/stat.h>

#define THREADS 14
#define NEAR .02f

static const float *P;
static const uint32_t *T;
static const uint8_t *skip;
static size_t tris;
static int W, H;
static float focal, shiftY, eye[3];
static int flip;
static float plane;
static _Atomic uint64_t *zbuf;
static atomic_size_t cursor;

static void *map(const char *path, size_t *size) {
  int f = open(path, O_RDONLY);
  struct stat s;
  if (f < 0 || fstat(f, &s)) { perror(path); exit(1); }
  *size = s.st_size;
  return mmap(0, s.st_size, PROT_READ, MAP_PRIVATE, f, 0);
}

static void put(int x, int y, float z, uint32_t id) {
  union { float f; uint32_t u; } d = {z};
  uint64_t v = ((uint64_t)d.u << 32) | id;
  _Atomic uint64_t *p = zbuf + (size_t)y * W + x;
  uint64_t old = atomic_load_explicit(p, memory_order_relaxed);
  while (v < old && !atomic_compare_exchange_weak_explicit(p, &old, v, memory_order_relaxed, memory_order_relaxed)) {}
}

static void raster(const float a[3], const float b[3], const float c[3], uint32_t id) {
  float x[3], y[3], w[3];
  const float *v[3] = {a, b, c};
  for (int i = 0; i < 3; i++) {
    float d = -v[i][2];
    w[i] = 1.f / d;
    x[i] = (.5f + focal * v[i][0] * w[i]) * W;
    y[i] = .5f * H - (focal * v[i][1] * w[i] - shiftY) * W;
  }
  float area = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]);
  if (area == 0.f || !isfinite(area)) return;
  float lx = fminf(x[0], fminf(x[1], x[2])), hx = fmaxf(x[0], fmaxf(x[1], x[2]));
  float ly = fminf(y[0], fminf(y[1], y[2])), hy = fmaxf(y[0], fmaxf(y[1], y[2]));
  if (hx < 0 || hy < 0 || lx > W || ly > H) return;
  int x0 = (int)fmaxf(0, ceilf(lx - .5f)), x1 = (int)fminf(W - 1, floorf(hx - .5f));
  int y0 = (int)fmaxf(0, ceilf(ly - .5f)), y1 = (int)fminf(H - 1, floorf(hy - .5f));
  double inv = 1. / area;
  for (int j = y0; j <= y1; j++)
    for (int i = x0; i <= x1; i++) {
      double px = i + .5, py = j + .5;
      double u = ((px - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (py - y[0])) * inv;
      double t = ((x[1] - x[0]) * (py - y[0]) - (px - x[0]) * (y[1] - y[0])) * inv;
      double s = 1 - u - t;
      if (u < 0 || t < 0 || s < 0) continue;
      put(i, j, (float)(1. / (s * w[0] + u * w[1] + t * w[2])), id);
    }
}

static void *work(void *unused) {
  (void)unused;
  const size_t step = 4096;
  for (;;) {
    size_t from = atomic_fetch_add(&cursor, step);
    if (from >= tris) return 0;
    size_t to = from + step < tris ? from + step : tris;
    for (size_t t = from; t < to; t++) {
      if (skip && skip[t]) continue;
      float v[3][3];
      int behind = 0;
      for (int k = 0; k < 3; k++) {
        const float *p = P + 3 * (size_t)T[3 * t + k];
        v[k][0] = p[0] - eye[0];
        v[k][1] = p[1] - eye[1];
        v[k][2] = p[2] - eye[2];
        if (v[k][2] > -NEAR) behind++;
      }
      if (behind == 3) continue;
      // The mirrored eye only sees what stands above the table.
      if (flip && P[3 * (size_t)T[3 * t] + 1] < plane && P[3 * (size_t)T[3 * t + 1] + 1] < plane &&
          P[3 * (size_t)T[3 * t + 2] + 1] < plane)
        continue;
      if (!behind) { raster(v[0], v[1], v[2], (uint32_t)t); continue; }
      float o[4][3];
      int n = 0;
      for (int k = 0; k < 3; k++) {
        const float *p = v[k], *q = v[(k + 1) % 3];
        int pi = p[2] <= -NEAR, qi = q[2] <= -NEAR;
        if (pi) memcpy(o[n++], p, 12);
        if (pi != qi) {
          float s = (-NEAR - p[2]) / (q[2] - p[2]);
          for (int m = 0; m < 3; m++) o[n][m] = p[m] + s * (q[m] - p[m]);
          n++;
        }
      }
      for (int k = 2; k < n; k++) raster(o[0], o[k - 1], o[k], (uint32_t)t);
    }
  }
}

int main(int argc, char **argv) {
  char path[1024];
  size_t bytes;
  snprintf(path, sizeof path, "%s/positions.f32", argv[1]);
  P = map(path, &bytes);
  snprintf(path, sizeof path, "%s/triangles.u32", argv[1]);
  T = map(path, &bytes);
  tris = strtoull(argv[3], 0, 10);
  W = atoi(argv[4]);
  H = atoi(argv[5]);
  focal = atof(argv[6]);
  shiftY = atof(argv[7]);
  if (strcmp(argv[8], "-")) skip = map(argv[8], &bytes);
  uint8_t *seen = calloc(tris, 1);
  zbuf = malloc((size_t)W * H * 8);
  int a = 10;
  const char *image = 0;
  int bit = 1;
  for (; a < argc;) {
    if (!strcmp(argv[a], "--image")) { image = argv[a + 1]; a += 2; continue; }
    if (!strcmp(argv[a], "--bit")) { bit = atoi(argv[a + 1]); a += 2; continue; }
    if (!strcmp(argv[a], "--mirror")) { flip = 1; plane = atof(argv[a + 1]); a += 2; continue; }
    eye[0] = atof(argv[a]);
    eye[1] = atof(argv[a + 1]);
    eye[2] = atof(argv[a + 2]);
    a += 3;
    memset(zbuf, 0xff, (size_t)W * H * 8);
    atomic_store(&cursor, 0);
    pthread_t th[THREADS];
    for (int i = 0; i < THREADS; i++) pthread_create(th + i, 0, work, 0);
    for (int i = 0; i < THREADS; i++) pthread_join(th[i], 0);
    size_t fresh = 0, any = 0;
    for (size_t i = 0; i < (size_t)W * H; i++) {
      uint64_t z = atomic_load_explicit(zbuf + i, memory_order_relaxed);
      if (z == UINT64_MAX) continue;
      uint32_t id = (uint32_t)z;
      if (!(seen[id] & 0x80)) { seen[id] |= 0x80; fresh++; }
      if (!(seen[id] & bit)) { seen[id] |= bit; any++; }
    }
    if (image) {
      FILE *f = fopen(image, "wb");
      for (size_t i = 0; i < (size_t)W * H; i++) {
        uint64_t z = atomic_load_explicit(zbuf + i, memory_order_relaxed);
        fwrite(&z, 8, 1, f);
      }
      fclose(f);
      image = 0;
    }
    fprintf(stderr, "eye %.3f %.3f %.3f  +%zu new, %zu new for bit %d\n", eye[0], eye[1], eye[2], fresh, any, bit);
  }
  FILE *f = fopen(argv[9], "wb");
  for (size_t i = 0; i < tris; i++) seen[i] &= 0x7f;
  fwrite(seen, 1, tris, f);
  fclose(f);
  return 0;
}
