#include <algorithm>
// Check the return camera in double precision before measuring the GPU.
#include <cmath>
#include <fstream>
#include <iostream>
#include <vector>
using namespace std;
constexpr double pi = 3.141592653589793;
double F = tan(pi / 10), k = 6.2 / (2 * F), D = k / .32, Q = k / (.32 + .68 * .08),
       N = k / (.32 + .68 * .32);
struct box {
  double l = 1e5, b = 1e5, r = -1e5, t = -1e5;
  void item(double x, double y) {
    l = min(l, x);
    b = min(b, y);
    r = max(r, x);
    t = max(t, y);
  }
  void add(box p) {
    item(p.l, p.b);
    item(p.r, p.t);
  }
  void report() { cout << l << " " << b << " " << r << " " << t << "\n"; }
};
double dist(int i) { return .96 * N + (1.12 * D - .96 * N) * (.5 + .5 * cos(2 * pi * i / 719)); }
struct V {
  float x, y, z, r, g, b;
};
int main(int argc, char **argv) {
  if (argc != 3)
    return 1;
  vector<V> mesh;
  for (int arg = 1; arg < argc; arg++) {
    ifstream f(argv[arg], ios::binary);
    int size = 0, corners = 0;
    f.read((char *)&size, 4);
    f.read((char *)&corners, 4);
    if (!f || size < 1 || size > 1000000 || corners < size)
      return 1;
    int i = mesh.size();
    mesh.resize(i + size);
    f.read((char *)&mesh[i], size * sizeof(V));
    if (!f || !size)
      return 1;
  }
  cout.precision(12);
  cout << "N Q D " << N << " " << Q << " " << D << "\n";
  vector<int> windows;
  for (int i = 1; i < 720; i++)
    for (double d : {D, Q})
      if ((dist(i) - d) * (dist(i - 1) - d) < 0) {
        cout << i << " " << dist(i) << "\n";
        windows.push_back(i);
      }
  box path[3];
  if (windows != vector<int>{112, 177, 543, 608})
    return 2;
  for (int j = -1; j <= 1; ++j) {
    double cx = j * 6.8, yaw = cx * 6 * pi / 180, r = cos(yaw), s = sin(yaw);
    for (int i = 0; i < 720; i++) {
      double u = 2 * pi * i / 719, d = dist(i), a = 16 * pi / 180 * sin(u),
             e = 4 * pi / 180 * sin(2 * u);
      double ca = cos(a), sa = sin(a), ce = cos(e), se = sin(e), p = 2.375 + i / 60. + cx * .23;
      box hit;
      for (auto v : mesh) {
        double y = max(0., (double)v.y), t = clamp((y - 1.3) / 2.3, 0., 1.);
        double bend = y * y * .015;
        double X =
            v.x + bend * sin(p + y * .5) + t * t * (3 - 2 * t) * .042 * sin(p * 4 + v.z * 2.5 + y);
        double Z = v.z + bend * .3 * cos(p * 1.31 + X * .65);
        double x = r * X + s * Z + cx, z = r * Z - s * X, Y = v.y - 2.1;
        double Xs = ca * x + sa * z, Zs = -sa * x + ca * z, Ys = ce * Y + se * Zs;
        double unit = 270. / ((d + ce * Zs - se * Y) * F);
        hit.item(640 + unit * Xs, 270 - unit * Ys);
      }
      path[j + 1].add(hit);
    }
    cout << "path ";
    path[j + 1].report();
    auto b = path[j + 1];
    if (b.l < 0 || b.r > 1280 || b.b < 0 || b.t > 540)
      return 3;
    cout << "pixel bounds " << floor(b.l) - 2 << " " << floor(b.b) - 2 << " " << ceil(b.r) + 2 << " "
         << ceil(b.t) + 2 << "\n";
  }
}
