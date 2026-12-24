"""Builds the light probes, photographic backdrops and ground surfaces in public/models/env.

    python build_environments.py SOURCE_DIR OUT_DIR

SOURCE_DIR holds these panoramas, all CC0 from Poly Haven (polyhaven.com):
    empty_warehouse_01_1k.hdr  aircraft_workshop_01_1k.hdr  kiara_1_dawn_1k.hdr
    spruit_sunrise_1k.hdr      spruit_sunrise_4k.jpg

Light probes are stored log-encoded in WebP: about 30 KB instead of 1.5 MB, and
decoded on the GPU by components/3d/Environment.tsx. PEAK and LIFT must match it.
"""
import math
import os
import sys

import bpy
import numpy as np
from PIL import Image, ImageFilter

PEAK, LIFT = 48.0, 16.0
src, out = (os.path.abspath(p) for p in sys.argv[1:3])
os.makedirs(out, exist_ok=True)
rng = np.random.default_rng(7)


def hdr(name):
    im = bpy.data.images.load(os.path.join(src, name))
    w, h = im.size
    a = np.empty(w * h * 4, dtype=np.float32)
    im.pixels.foreach_get(a)
    return a.reshape(h, w, 4)[::-1, :, :3]


def save(a, name, q=86):
    path = os.path.join(out, name + ".webp")
    Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype("uint8")).save(path, quality=q, method=6)
    print(name, a.shape[1], "x", a.shape[0], os.path.getsize(path) // 1024, "KB")


def probe(a, name, gain=1.0):
    a = a.reshape(256, 2, 512, 2, 3).mean((1, 3)) * gain
    a = np.minimum(a, np.median(a) * 90)  # a tiny sun would only make fireflies
    a = np.minimum(a * 0.55 / a.mean(), PEAK)  # same overall level for every setting
    save(np.log2(1 + a * LIFT) / math.log2(1 + PEAK * LIFT), name, 93)


def srgb(a):
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * np.maximum(a, 1e-6) ** (1 / 2.4) - 0.055)


def crop(a, lon, lat, size, blur=0):
    """Part of a panorama: lon and lat are (from, to) in degrees; longitude may wrap."""
    h, w = a.shape[:2]
    x0, x1 = lon[0] / 360 * w, lon[1] / 360 * w
    a = np.concatenate([a, a], 1)
    y0, y1 = (90 - lat[1]) / 180 * h, (90 - lat[0]) / 180 * h
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype("uint8")).resize(size, Image.LANCZOS, (x0, y0, x1, y1))
    return np.asarray(im.filter(ImageFilter.GaussianBlur(blur)) if blur else im, dtype=np.float32) / 255


def noise(n, power, lo=1, hi=None, aniso=(1, 1)):
    """Seamless fractal noise, 0 to 1."""
    f = np.fft.fftfreq(n) * n
    r = np.hypot(f[:, None] * aniso[0], f[None] * aniso[1])
    s = np.where((r >= lo) & (r <= (hi or n)), 1 / np.maximum(r, 1e-6) ** power, 0)
    v = np.fft.ifft2(s * np.exp(2j * np.pi * rng.random((n, n)))).real
    v = (v - v.mean()) / v.std()
    return np.clip(v / 6 + 0.5, 0, 1)


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def normals(height, strength, rough):
    """Normal in red and green, roughness in blue."""
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
    k = 1 / np.sqrt(dx * dx + dy * dy + 1)
    return np.dstack([-dx * k * 0.5 + 0.5, dy * k * 0.5 + 0.5, rough])


def tint(v, dark, light):
    return np.array(dark)[None, None] * (1 - v[..., None]) + np.array(light)[None, None] * v[..., None]


def cells(n, count):
    """Distance to the nearest of `count` scattered points (seamless), and that point's index."""
    pts = rng.random((count, 2)) * n
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    best, idx = np.full((n, n), 1e9, np.float32), np.zeros((n, n), int)
    for i, (px, py) in enumerate(pts):
        dx, dy = np.abs(x - px), np.abs(y - py)
        d = np.minimum(dx, n - dx) ** 2 + np.minimum(dy, n - dy) ** 2
        m = d < best
        best[m], idx[m] = d[m], i
    return np.sqrt(best), idx


# ── Light and backdrops ──────────────────────────────────────────────────────
warehouse, workshop, dawn, field = (hdr(f) for f in ("empty_warehouse_01_1k.hdr", "aircraft_workshop_01_1k.hdr", "kiara_1_dawn_1k.hdr", "spruit_sunrise_1k.hdr"))
probe(warehouse, "light-indoor")
grey = dawn.mean(-1, keepdims=True)
probe(grey + (dawn - grey) * 0.5, "light-dawn")
probe(field, "light-field")

look = 1 - np.exp(-workshop / workshop.mean() * 0.62)
save(crop(srgb(look), (150, 330), (-14, 52), (1600, 588), 1.6), "backdrop-indoor", 80)
look = 1 - np.exp(-dawn / dawn.mean() * 0.42)
save(crop(srgb(look), (135, 285), (-10, 42), (1600, 556), 2.6), "backdrop-dawn", 82)
photo = np.asarray(Image.open(os.path.join(src, "spruit_sunrise_4k.jpg")).convert("RGB"), dtype=np.float32) / 255
save(crop(photo, (190, 340), (-10, 42), (1704, 592)), "backdrop-field", 84)

# ── Concrete: 4 m tile with cast joints, stains, hairline cracks and tyre marks ──
n = 1024
broad, mid, fine = noise(n, 1.7, 1, 40), noise(n, 1.1, 6, 200), noise(n, 0.35, 40)
v = 0.5 + (broad - 0.5) * 0.7 + (mid - 0.5) * 0.35 + (fine - 0.5) * 0.3
stain = step(0.6, 0.78, noise(n, 1.9, 2, 60))
tyre = step(0.56, 0.72, noise(n, 1.4, 1, 120, (1, 14))) * step(0.45, 0.65, noise(n, 1.8, 1, 12))
d1, a = cells(n, 26)
edge = np.maximum.reduce([(a != np.roll(a, 1, 0)), (a != np.roll(a, 1, 1))]).astype(np.float32)
warp = (noise(n, 1.8, 2, 80) - 0.5) * 90
yy, xx = np.mgrid[0:n, 0:n]
crack = edge[(yy + warp.astype(int)) % n, (xx + np.roll(warp, 300, 1).astype(int)) % n] * step(0.52, 0.6, np.roll(broad, 200, 0))
dist = np.minimum(np.minimum(xx, n - xx), np.minimum(yy, n - yy))
joint = 1 - step(2.0, 4.5, dist)
worn = 1 - step(4, 26, dist)
c = tint(np.clip(v, 0, 1), (0.30, 0.31, 0.32), (0.62, 0.62, 0.61))
for mask, k in ((stain, 0.2), (tyre, 0.16), (crack, 0.5), (worn, 0.12), (joint, 0.82)):
    c *= (1 - mask * k)[..., None]
save(c, "concrete", 80)
rough = np.clip(0.76 + (mid - 0.5) * 0.4 - stain * 0.14 - tyre * 0.08 + joint * 0.2, 0.3, 1)
save(normals(fine * 0.5 + mid * 0.8 - crack * 0.5 - joint * 1.6, 1.5, rough)[::2, ::2], "concrete-n", 84)

# ── Stony soil: 3 m tile ─────────────────────────────────────────────────────
broad, mid, fine = noise(n, 1.6, 1, 30), noise(n, 1.0, 5, 200), noise(n, 0.3, 40)
height, shade = (broad - 0.5) * 1.2 + (mid - 0.5) * 0.9 + (fine - 0.5) * 0.25, np.zeros((n, n))
tone = np.zeros((n, n))
for count, r in ((1500, 7), (320, 15), (46, 30)):
    d, idx = cells(n // 2, count)
    d, idx = (np.kron(q, np.ones((2, 2))) for q in (d * 2, idx))
    idx = idx.astype(int)
    wy, wx = (noise(n, 1.5, 3, 90) - 0.5) * r * 2.6, (noise(n, 1.5, 3, 90) - 0.5) * r * 2.6
    yy, xx = np.mgrid[0:n, 0:n]
    wy, wx = (yy + wy.astype(int)) % n, (xx + wx.astype(int)) % n
    d, idx = d[wy, wx], idx[wy, wx]
    size = r * (0.35 + rng.random(count)[idx]) * (0.8 + 0.5 * mid)
    stone = np.sqrt(np.clip(1 - (d / size) ** 2, 0, 1)) * (rng.random(count)[idx] < 0.42)
    height = np.maximum(height, height * 0.4 + stone * r / 22)
    shade = np.maximum(shade, step(0.05, 0.4, stone))
    tone = np.where(stone > 0.1, rng.random(count)[idx], tone)
c = tint(np.clip(0.5 + (broad - 0.5) * 0.9 + (mid - 0.5) * 0.6 + (fine - 0.5) * 0.5, 0, 1), (0.33, 0.235, 0.19), (0.62, 0.485, 0.40))
c = c * (1 - shade[..., None]) + tint(tone, (0.34, 0.265, 0.23), (0.58, 0.475, 0.41)) * shade[..., None] * (0.8 + 0.4 * fine[..., None])
save(c, "soil", 78)
save(normals(height, 3.4, np.clip(0.86 + (fine - 0.5) * 0.3, 0, 1))[::2, ::2], "soil-n", 82)

# ── Grass: the photographed field seen from above, made seamless ─────────────
g, eye, span = 1024, 1.7, 3.4
yy, xx = np.mgrid[0:g, 0:g] / g * span
px, py = xx - span / 2, yy + 0.75
lon = np.arctan2(px, py) / (2 * np.pi) + 0.16
lat = np.arctan2(eye, np.hypot(px, py))
h, w = photo.shape[:2]
u, t = (lon % 1) * w, (0.5 + lat / np.pi) * h
x0, y0 = u.astype(int), t.astype(int)
fu, fv = (u - x0)[..., None], (t - y0)[..., None]
at = lambda y, x: photo[np.minimum(y, h - 1), x % w]  # noqa: E731
top = (at(y0, x0) * (1 - fu) + at(y0, x0 + 1) * fu) * (1 - fv) + (at(y0 + 1, x0) * (1 - fu) + at(y0 + 1, x0 + 1) * fu) * fv
low = np.asarray(Image.fromarray((top * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(34)), dtype=np.float32) / 255
top = top - low + top.mean((0, 1))
for axis in (0, 1):  # cross-fade the borders with a half-tile shift
    ramp = np.abs(np.linspace(-1, 1, g))
    m = step(0.55, 0.95, ramp)
    m = m[:, None, None] if axis == 0 else m[None, :, None]
    top = top * (1 - m) + np.roll(top, g // 2, axis) * m
save(np.clip(top, 0, 1), "grass", 76)

# ── Solar module: 6 by 10 monocrystalline cells with busbars ─────────────────
W, H = 420, 700
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
cu, cv = (xx - 6) / ((W - 12) / 6), (yy - 6) / ((H - 12) / 10)
fu, fv = np.abs(cu % 1 - 0.5), np.abs(cv % 1 - 0.5)
inside = (cu > 0) & (cu < 6) & (cv > 0) & (cv < 10) & (fu < 0.482) & (fv < 0.482) & (fu + fv < 0.88)
cell = rng.random((11, 7))[np.clip(cv.astype(int), 0, 10), np.clip(cu.astype(int), 0, 6)]
c = tint(cell, (0.035, 0.055, 0.13), (0.055, 0.085, 0.19))
c = np.where(inside[..., None], c, np.array([0.55, 0.58, 0.62]))
bus = inside & (np.abs((cu % 1) * 4 % 1 - 0.5) < 0.03)
c = np.where(bus[..., None], np.array([0.42, 0.45, 0.5]), c)
c = c + ((yy % 4 < 1) & inside)[..., None] * 0.03
save(c, "solar", 80)
