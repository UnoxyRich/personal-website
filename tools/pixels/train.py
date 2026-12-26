"""Train the network that rebuilds a frame from a quarter of its pixels.

  python tools/pixels/train.py .work/pixels public/scene/pixels.json [steps]

Input: the half resolution frame. Output: what plain stretching misses, for each of
the four pixels under every drawn one. The test views are the seat itself, which
the training views leave out.
"""

import base64
import json
import sys
import time
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

data, out = Path(sys.argv[1]), Path(sys.argv[2])
steps = int(sys.argv[3]) if len(sys.argv) > 3 else 40000
WIDTH, DEPTH = 16, 5
device = "mps" if torch.backends.mps.is_available() else "cpu"
torch.manual_seed(7)
np.random.seed(7)


def load(name):
    info = json.loads((data / f"{name}.json").read_text())
    n, s = info["count"], info["size"]
    read = lambda kind, size: torch.from_numpy(np.fromfile(data / f"{name}.{kind}.u16", "<u2").reshape(n, size, size, 3).astype("f4") / info["scale"]).half()
    return read("full", s).permute(0, 3, 1, 2), read("small", s // 2).permute(0, 3, 1, 2)


class Net(nn.Module):
    def __init__(self):
        super().__init__()
        sizes = [3] + [WIDTH] * (DEPTH - 1) + [12]
        self.layers = nn.ModuleList(nn.Conv2d(a, b, 3, padding=1, padding_mode="replicate") for a, b in zip(sizes, sizes[1:]))
        for layer in self.layers:
            nn.init.kaiming_normal_(layer.weight, a=0.2)
            nn.init.zeros_(layer.bias)
        nn.init.normal_(self.layers[-1].weight, std=0.005)

    def forward(self, x):
        y = x
        for layer in self.layers[:-1]:
            y = F.relu(layer(y))
        # Channels: red, green, blue, each for the pixels (0,0) (1,0) (0,1) (1,1).
        return F.pixel_shuffle(self.layers[-1](y), 2) + stretch(x)


def stretch(x):
    """Bilinear, with every drawn pixel sitting on the first of its four."""
    right = torch.cat([x[..., 1:], x[..., -1:]], -1)
    down = torch.cat([x[..., 1:, :], x[..., -1:, :]], -2)
    both = torch.cat([down[..., 1:], down[..., -1:]], -1)
    return F.pixel_shuffle(torch.stack([x, (x + right) / 2, (x + down) / 2, (x + right + down + both) / 4], 2).flatten(1, 2), 2)


def bicubic(x):
    """Catmull-Rom, the usual sharper stretch, on the same sample positions."""
    k = torch.tensor([-1.0, 9.0, 9.0, -1.0], device=x.device, dtype=x.dtype) / 16

    def between(v, dim):
        pad = (1, 2, 0, 0) if dim == 3 else (0, 0, 1, 2)
        p = F.pad(v, pad, mode="replicate")
        n = v.shape[dim]
        return sum(k[i] * p.narrow(dim, i, n) for i in range(4))

    right = between(x, 3)
    down = between(x, 2)
    return F.pixel_shuffle(torch.stack([x, right, down, between(right, 2)], 2).flatten(1, 2), 2)


def score(a, b):
    a, b = a.clamp(0, 1), b.clamp(0, 1)
    d = (a - b).float()
    return dict(levels=float(d.abs().mean() * 255), psnr=float(-10 * torch.log10((d**2).mean())))


full, small = load("train")
test_full, test_small = (t.float().to(device) for t in load("test"))
full, small = full.to(device), small.to(device)
net = Net().to(device)
count = sum(p.numel() for p in net.parameters())
print("weights", count, "device", device, "views", len(full), flush=True)
opt = torch.optim.Adam(net.parameters(), lr=2e-3, betas=(0.9, 0.99))
plan = torch.optim.lr_scheduler.LambdaLR(opt, lambda i: min(1, i / 400) * (0.01 + 0.99 * 0.5 * (1 + np.cos(np.pi * i / steps))))


@torch.no_grad()
def test(f):
    parts = torch.cat([f(test_small[i : i + 6]) for i in range(0, len(test_small), 6)])
    return score(parts, test_full)


plain = dict(bilinear=test(stretch), bicubic=test(bicubic))
print(json.dumps(plain), flush=True)
crop, batch = 56, 40
n, _, h, w = small.shape
begin = time.time()
for step in range(steps):
    pick = torch.randint(0, n, (batch,)).tolist()
    ys, xs = np.random.randint(0, h - crop + 1, batch), np.random.randint(0, w - crop + 1, batch)
    x = torch.stack([small[i, :, y : y + crop, z : z + crop] for i, y, z in zip(pick, ys, xs)]).float()
    t = torch.stack([full[i, :, 2 * y : 2 * (y + crop), 2 * z : 2 * (z + crop)] for i, y, z in zip(pick, ys, xs)]).float()
    p = net(x)
    t, p = t.clamp(max=1.3), p.clamp(max=1.3)
    d = p - t
    edges = (d[..., 1:] - d[..., :-1]).abs().mean() + (d[..., 1:, :] - d[..., :-1, :]).abs().mean()
    loss = torch.sqrt(d * d + 1e-6).mean() + 0.35 * edges
    opt.zero_grad(set_to_none=True)
    loss.backward()
    opt.step()
    plan.step()
    if step % 2000 == 1999 or step == steps - 1:
        print(step + 1, json.dumps(test(net)), round(time.time() - begin), "s", flush=True)

# Half floats are what the shader reads, so score the rounded weights.
with torch.no_grad():
    for p in net.parameters():
        p.copy_(p.half().float())
result = test(net)
values = np.concatenate([np.concatenate([l.weight.detach().cpu().numpy().ravel(), l.bias.detach().cpu().numpy().ravel()]) for l in net.layers]).astype("<f2")
report = dict(
    sizes=[[l.in_channels, l.out_channels] for l in net.layers],
    weights=count,
    trained=dict(views=len(full), steps=steps, seconds=round(time.time() - begin)),
    test=dict(views=len(test_full), network={k: round(v, 4) for k, v in result.items()}, **{k: {a: round(b, 4) for a, b in v.items()} for k, v in plain.items()}),
    data=base64.b64encode(values.tobytes()).decode(),
)
out.write_text(json.dumps(report))
torch.save(net.state_dict(), data / "net.pt")
print("saved", out, len(values) * 2, "bytes", json.dumps(report["test"]))
