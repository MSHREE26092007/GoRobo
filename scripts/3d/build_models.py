"""Builds every GoRoBo homepage model with Blender and writes GLB files.

    python build_models.py OUT_DIR [model ...]

All geometry is original work authored here; no third-party assets are used.
Products are in centimetres. The arm and the lab use their own scene units.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
from mathutils import Matrix  # noqa: E402
from lib_mesh import *  # noqa: E402,F403


# ── Robot arm ────────────────────────────────────────────────────────────────

def joint_cap(r, y, side, accent=True):
    """Side cover of a robot joint: stepped cap, bolt circle and accent ring."""
    d = side
    rot = (90 * -d, 0, 0)
    parts = [
        lathe([(0, 0.10), (r * 0.5, 0.10), (r * 0.56, 0.085), (r * 0.62, 0.05), (r * 0.94, 0.05),
               (r, 0.02), (r, -0.06)], "graphite", (0, y, 0), rot, 40),
    ]
    b = bolts(r * 0.78, 8, 0.055, r * 0.062, 0.035, "steel")
    parts += [place(x, (0, y, 0), rot) for x in b]
    if accent:
        parts.append(ring(r * 1.035, r * 0.9, 0.05, (0, y - d * 0.035, 0), "orange", 0.012, (90, 0, 0), 40))
    parts.append(cyl(r * 0.2, 0.03, (0, y + d * 0.105, 0), "steel", 0.008, (90, 0, 0), 20))
    return parts


def shifted_cap(r, y, side, z, x=0.0, accent=True):
    return move(joint_cap(r, y, side, accent), (x, 0, z))


def build_arm():
    base = [
        plate(rrect_pts(1.9, 1.9, 0.32), 0.1, "darkmetal", [circle_pts(0.07, 14, (x, y)) for x in (-0.76, 0.76) for y in (-0.76, 0.76)], 0.02, 2, (0, 0, 0.05)),
        *[cyl(0.105, 0.07, (x, y, 0.13), "steel", 0.02, seg=6) for x in (-0.76, 0.76) for y in (-0.76, 0.76)],
        lathe([(0.82, 0.1), (0.82, 0.17), (0.76, 0.2), (0.7, 0.26), (0.66, 0.44), (0.66, 0.5), (0, 0.5)], "paint", seg=48),
        ring(0.68, 0.6, 0.045, (0, 0, 0.5), "darkmetal", 0.01, seg=48),
        box((0.5, 0.36, 0.26), (-0.72, 0, 0.32), "graphite", 0.05, 3),
        *[cyl(0.07, 0.14, (-1.0, y, 0.32), "steel", 0.015, (0, 90, 0), 16) for y in (0.09, -0.09)],
        tube([(-1.05, 0.09, 0.32), (-1.4, 0.1, 0.3), (-1.55, 0.2, 0.06), (-2.0, 0.34, 0.05), (-2.5, 0.3, 0.05)], 0.045, "rubber"),
        tube([(-1.05, -0.09, 0.32), (-1.35, -0.1, 0.3), (-1.5, -0.12, 0.06), (-2.0, 0.1, 0.05), (-2.5, 0.14, 0.05)], 0.045, "rubber"),
    ]
    n0 = node("base", base)

    cheek = [(-0.46, 0), (0.46, 0), (0.45, 0.3)] + [(0.42 * math.cos(math.radians(a)), 0.62 + 0.42 * math.sin(math.radians(a))) for a in range(0, 181, 12)] + [(-0.45, 0.3)]
    turret = [
        lathe([(0.6, 0), (0.63, 0.03), (0.63, 0.13), (0.58, 0.18), (0.5, 0.2), (0, 0.2)], "paint", seg=48),
        ring(0.642, 0.6, 0.03, (0, 0, 0.08), "steel", 0.008, seg=48),
        *[plate(cheek, 0.17, "paint", (), 0.035, 3, (0, y, 0.1), (90, 0, 0)) for y in (-0.42, 0.42)],
        *shifted_cap(0.36, 0.52, 1, 0.72), *shifted_cap(0.36, -0.52, -1, 0.72),
        cyl(0.2, 0.66, (-0.52, 0, 0.5), "graphite", 0.03),
        *[ring(0.216, 0.19, 0.03, (-0.52, 0, 0.3 + 0.075 * i), "darkmetal", 0.006, seg=24) for i in range(6)],
        cyl(0.13, 0.05, (-0.52, 0, 0.85), "steel", 0.015, seg=24),
        box((0.42, 0.62, 0.22), (-0.3, 0, 0.24), "graphite", 0.04),
    ]
    n1 = node("j1", turret, n0, (0, 0, 0.52))

    # Upper arm: cast link along +Z, pitches around Y.
    up = lambda pts: [(y, x) for x, y in pts]  # noqa: E731  lay the hull along +Z after rotation
    link = up(tangent_hull(0.37, 0.27, 1.7))
    pocket = up([(0.5 + (x * 0.62), y * 0.55) for x, y in tangent_hull(0.3, 0.24, 1.1, 10)])
    upper = [
        plate(link, 0.44, "paint", (), 0.06, 4, (0, 0, 0), (90, 0, 0)),
        *[plate(pocket, 0.02, "graphite", (), 0.008, 1, (0, y, 0), (90, 0, 0)) for y in (-0.222, 0.222)],
        *shifted_cap(0.25, 0.27, 1, 1.7), *shifted_cap(0.25, -0.27, -1, 1.7),
        cyl(0.33, 0.68, (0, 0, 0), "darkmetal", 0.02, (90, 0, 0)),
        tube([(-0.42, 0.1, 0.1), (-0.52, 0.1, 0.5), (-0.44, 0.1, 1.1), (-0.46, 0.1, 1.5), (-0.3, 0.1, 1.95)], 0.05, "rubber"),
        *[box((0.16, 0.18, 0.09), (-0.4, 0.1, z), "darkmetal", 0.02) for z in (0.55, 1.15)],
    ]
    n2 = node("j2", upper, n1, (0, 0, 0.72))

    # Forearm along +X, pitches around Y at the elbow.
    fore = [
        cyl(0.27, 0.42, (0, 0, 0.0), "paint", 0.05, (90, 0, 0)),
        box((0.52, 0.4, 0.42), (-0.04, 0, 0.16), "paint", 0.09, 4),
        cyl(0.17, 0.42, (-0.42, 0, 0.17), "graphite", 0.03, (0, 90, 0)),
        *[ring(0.182, 0.16, 0.025, (-0.33 - 0.06 * i, 0, 0.17), "darkmetal", 0.005, (0, 90, 0), 24) for i in range(5)],
        cyl(0.11, 0.04, (-0.64, 0, 0.17), "steel", 0.012, (0, 90, 0), 24),
        lathe([(0, 0), (0.215, 0), (0.225, 0.05), (0.215, 0.12), (0.16, 1.02), (0.175, 1.06), (0.175, 1.14), (0, 1.14)], "paint", (0.18, 0, 0.17), (0, 90, 0), 40),
        ring(0.229, 0.2, 0.05, (0.3, 0, 0.17), "graphite", 0.012, (0, 90, 0), 40),
        ring(0.182, 0.15, 0.04, (1.24, 0, 0.17), "darkmetal", 0.01, (0, 90, 0), 32),
        box((0.6, 0.12, 0.05), (0.72, 0, 0.365), "graphite", 0.02, 2, (0, 3.5, 0)),
        tube([(-0.2, 0.1, 0.4), (0.2, 0.12, 0.5), (0.6, 0.1, 0.4), (1.0, 0.1, 0.42), (1.3, 0.08, 0.3)], 0.032, "rubber"),
        # Wrist fork.
        *[plate(tangent_hull(0.17, 0.15, 0.24, 14), 0.075, "paint", (), 0.02, 2, (1.32, y, 0.17), (90, 0, 0)) for y in (-0.15, 0.15)],
        cyl(0.17, 0.3, (1.36, 0, 0.17), "darkmetal", 0.02, (0, 90, 0), 28),
        *move(joint_cap(0.125, 0.19, 1), (1.56, 0, 0.17)), *move(joint_cap(0.125, -0.19, -1), (1.56, 0, 0.17)),
    ]
    n3 = node("j3", fore, n2, (0, 0, 1.7))

    wrist = [
        cyl(0.13, 0.22, (0, 0, 0), "graphite", 0.02, (90, 0, 0), 28),
        lathe([(0, 0), (0.12, 0), (0.125, 0.05), (0.11, 0.22), (0.13, 0.25), (0.13, 0.3), (0, 0.3)], "paint", (0.02, 0, 0), (0, 90, 0), 28),
        ring(0.134, 0.1, 0.02, (0.3, 0, 0), "steel", 0.004, (0, 90, 0), 28),
    ]
    n5 = node("j5", wrist, n3, (1.56, 0, 0.17))

    grip = [
        cyl(0.14, 0.06, (0.03, 0, 0), "steel", 0.012, (0, 90, 0), 28),
        *[place(b, (0.03, 0, 0), (0, 90, 0)) for b in bolts(0.1, 6, 0.035, 0.014, 0.02)],
        box((0.2, 0.44, 0.2), (0.16, 0, 0), "graphite", 0.03, 3),
        box((0.05, 0.5, 0.11), (0.28, 0, 0), "steel", 0.012),
        box((0.1, 0.12, 0.012), (0.16, 0, 0.102), "yellow", 0.004, 1),
        cyl(0.03, 0.08, (0.14, 0.24, 0), "brass", 0.008, (90, 0, 0), 12),
    ]
    n6 = node("j6", grip, n5, (0.33, 0, 0))
    for name, s in (("finger_l", 1), ("finger_r", -1)):
        f = [
            box((0.07, 0.09, 0.13), (0.03, 0, 0), "darkmetal", 0.012),
            box((0.3, 0.045, 0.1), (0.18, s * 0.022, 0), "steel", 0.014, 2),
            box((0.13, 0.022, 0.09), (0.27, -s * 0.01, 0), "rubber", 0.006, 1),
        ]
        node(name, f, n6, (0.3, s * 0.13, 0))


# ── Circuit boards ───────────────────────────────────────────────────────────

def smd(rng, n, area, avoid, z, sizes=((0.1, 0.055, 0.045), (0.16, 0.09, 0.06))):
    """Scatters small two-terminal parts, skipping rectangles already in use."""
    out, tries = [], 0
    placed = list(avoid)
    while n and tries < 600:
        tries += 1
        s = rng.choice(sizes)
        x, y = rng.uniform(area[0], area[2]), rng.uniform(area[1], area[3])
        if any(a[0] - 0.12 < x < a[2] + 0.12 and a[1] - 0.12 < y < a[3] + 0.12 for a in placed):
            continue
        rot = rng.choice((0, 90))
        w, h = (s[0], s[1]) if rot == 0 else (s[1], s[0])
        placed.append((x - w / 2, y - h / 2, x + w / 2, y + h / 2))
        out.append(box((s[0] * 0.6, s[1], s[2]), (x, y, z + s[2] / 2), rng.choice(("chip", "tan", "chip")), rot=(0, 0, rot)))
        d = s[0] * 0.38
        for k in (-1, 1):
            out.append(box((s[0] * 0.26, s[1] * 1.02, s[2] * 1.02), (x + (k * d if rot == 0 else 0), y + (k * d if rot else 0), z + s[2] / 2), "steel", rot=(0, 0, rot)))
        n -= 1
    return out


def ic(w, h, t, loc, pins=0, rot=0, both=False):
    parts = [box((w, h, t), (0, 0, t / 2 + 0.02), "chip", 0.012, 1),
             cyl(0.03, 0.004, (-w / 2 + 0.08, h / 2 - 0.08, t + 0.021), "plastic", seg=10)]
    for side in ((0, 1) if both else (0,)):
        L, W = (w, h) if side == 0 else (h, w)
        for i in range(pins):
            x = -L / 2 + L * (i + 0.5) / pins
            for s in (-1, 1):
                p = box((L / pins * 0.45, 0.1, 0.03), (x, s * (W / 2 + 0.045), 0.03), "steel")
                parts.append(place(p, rot=(0, 0, 90 if side else 0)))
    return move(parts, loc, (0, 0, rot))


def pin_row(n, pitch, loc, down=0.7, up=0.0, rot=0, plastic="plastic"):
    L = n * pitch
    parts = [box((L, 0.25, 0.25), (0, 0, -0.125), plastic, 0.015, 1)]
    for i in range(n):
        x = -L / 2 + pitch * (i + 0.5)
        parts.append(box((0.064, 0.064, 0.25 + down + up), (x, 0, (up - down - 0.25) / 2), "gold"))
        if up <= 0.05:
            parts.append(cyl(0.075, 0.05, (x, 0, 0.185), "steel", 0.0, seg=8, r2=0.035))
    return move(parts, loc, (0, 0, rot))


def socket_row(n, loc, h=0.85, pitch=0.254):
    L = n * pitch
    parts = [box((L, 0.25, h), (0, 0, h / 2), "plastic", 0.012, 1)]
    for i in range(n):
        x = -L / 2 + pitch * (i + 0.5)
        parts.append(box((0.1, 0.1, 0.004), (x, 0, h), "gold"))
        parts.append(box((0.07, 0.07, 0.004), (x, 0, h + 0.002), "hole"))
    return move(parts, loc)


def usb_shell(w, d, h, loc, rot=0, inner="plastic"):
    t = 0.05
    parts = [
        box((d, w, t), (0, 0, t / 2), "steel", 0.012, 1), box((d, w, t), (0, 0, h - t / 2), "steel", 0.012, 1),
        box((d, t, h), (0, w / 2 - t / 2, h / 2), "steel", 0.012, 1), box((d, t, h), (0, -w / 2 + t / 2, h / 2), "steel", 0.012, 1),
        box((0.04, w * 0.96, h * 0.96), (d / 2 - 0.03, 0, h / 2), "steel"),
        box((d * 0.8, w * 0.55, h * 0.28), (0.03, 0, h * 0.5), inner, 0.01, 1),
    ]
    return move(parts, loc, (0, 0, rot))


def esp32(z=0.0, detail=True):
    rng = random.Random(32)
    T, W, H = 0.16, 5.15, 2.83
    top = z + T
    outline = rrect_pts(W, H, 0.12)
    holes = [circle_pts(0.15, 16, (x, y)) for x in (-W / 2 + 0.25, W / 2 - 0.25) for y in (-H / 2 + 0.25, H / 2 - 0.25)]
    parts = [plate(outline, T, "pcb_black", holes, 0.008, 1, (0, 0, z + T / 2)),
             decal(outline, "tex_esp32", top + 0.002, holes=holes)]
    # Radio module with its metal can and exposed antenna.
    mx = 1.2
    parts += [box((2.55, 1.8, 0.09), (mx, 0, top + 0.05), "pcb_black", 0.008, 1),
              box((1.78, 1.6, 0.2), (mx - 0.28, 0, top + 0.19), "steel", 0.045, 3)]
    ax, az = mx + 0.72, top + 0.1
    for i in range(5):
        y = -0.7 + i * 0.35
        parts.append(box((0.42, 0.055, 0.012), (ax + 0.25, y, az), "gold"))
        if i < 4:
            parts.append(box((0.055, 0.35, 0.012), (ax + (0.46 if i % 2 == 0 else 0.04), y + 0.175, az), "gold"))
    if detail:
        for i in range(12):
            for s in (-1, 1):
                parts.append(box((0.07, 0.08, 0.03), (mx - 1.05 + i * 0.127, s * 0.91, top + 0.035), "gold"))
    parts += usb_shell(0.78, 0.58, 0.28, (-W / 2 + 0.2, 0, top))
    for y in (-0.75, 0.75):
        parts += [box((0.32, 0.42, 0.16), (-W / 2 + 0.3, y, top + 0.08), "steel", 0.02, 1),
                  cyl(0.08, 0.08, (-W / 2 + 0.3, y, top + 0.19), "chip", 0.015, seg=14)]
    parts += ic(0.5, 0.5, 0.09, (-1.45, 0.05, top), 6, 0, True)
    parts += ic(0.62, 0.34, 0.15, (-0.7, 0.62, top), 3)
    parts += [box((0.12, 0.07, 0.06), (-1.55, -0.72, top + 0.03), "led_cyan"), box((0.12, 0.07, 0.06), (-1.55, 0.75, top + 0.03), "led_orange"),
              box((0.3, 0.2, 0.17), (-0.95, -0.5, top + 0.085), "brass", 0.02, 1)]
    if detail:
        parts += smd(rng, 16, (-2.0, -0.85, 0.0, 0.85), [(-3, -1, -1.95, 1), (-1.8, -0.35, -1.1, 0.4), (-1.05, 0.35, -0.3, 0.9), (-1.2, -0.7, -0.7, -0.3), (-0.2, -0.95, 3, 0.95), (-1.7, 0.6, -1.4, 0.9), (-1.7, -0.9, -1.4, -0.6)], top)
    for s in (-1, 1):
        parts += pin_row(15, 0.254, (0, s * 1.24, z), 0.75)
    return parts


UNO = [(0, 0), (6.46, 0), (6.6, 0.13), (6.6, 1.14), (6.86, 1.4), (6.86, 4.67), (6.6, 4.93), (6.6, 5.21), (6.48, 5.33), (0, 5.33)]


def uno(z=0.0, detail=True):
    rng = random.Random(328)
    T = 0.16
    top = z + T
    o = [(x - 3.43, y - 2.67) for x, y in UNO]
    at = lambda x, y: (x - 3.43, y - 2.67)  # noqa: E731
    holes = [circle_pts(0.16, 16, at(*p)) for p in ((1.4, 0.25), (1.52, 5.08), (6.6 - 0.25, 1.78), (6.6 - 0.25, 3.55))]
    parts = [plate(o, T, "pcb_blue", holes, 0.008, 1, (0, 0, z + T / 2)), decal(o, "tex_uno", top + 0.002, holes=holes)]
    # USB-B port and barrel jack hang over the left edge.
    x, y = at(0.55, 3.8)
    parts += [*usb_shell(1.2, 1.6, 1.08, (x, y, top), 0, "white")]
    x, y = at(0.5, 0.78)
    parts += [box((1.35, 0.9, 1.08), (x, y, top + 0.54), "plastic", 0.05, 2),
              ring(0.4, 0.3, 0.05, (x - 0.68, y, top + 0.6), "darkmetal", 0.01, (0, 90, 0), 24),
              cyl(0.3, 0.02, (x - 0.675, y, top + 0.6), "hole", rot=(0, 90, 0), seg=24),
              cyl(0.07, 0.1, (x - 0.66, y, top + 0.6), "steel", 0.02, (0, 90, 0), 12)]
    # Microcontroller in its socket.
    x, y = at(4.55, 1.45)
    parts += [box((3.7, 1.0, 0.3), (x, y, top + 0.15), "plastic", 0.02, 1), box((3.5, 0.72, 0.32), (x, y, top + 0.46), "chip", 0.035, 2),
              cyl(0.09, 0.01, (x - 1.62, y, top + 0.62), "plastic", seg=14)]
    for i in range(14):
        for s in (-1, 1):
            parts.append(box((0.07, 0.05, 0.2), (x - 1.65 + i * 0.254, y + s * 0.385, top + 0.38), "steel"))
    for n, hx, hy in ((10, 3.05, 5.08), (8, 5.52, 5.08), (8, 3.65, 0.25), (6, 5.7, 0.25)):
        hx, hy = at(hx, hy)
        parts += socket_row(n, (hx, hy, top))
    for hx, hy in (at(6.35, 2.75), at(1.9, 4.6)):
        for i in range(2):
            parts.append(box((0.5, 0.25, 0.25), (hx, hy + i * 0.254 - 0.127, top + 0.125), "plastic", 0.01, 1))
        for i in range(3):
            for j in range(2):
                parts.append(box((0.064, 0.064, 0.85), (hx - 0.17 + i * 0.17, hy + j * 0.254 - 0.127, top + 0.42), "gold"))
    for cx, cy in (at(1.75, 1.15), at(1.75, 1.95)):
        parts += [cyl(0.32, 0.07, (cx, cy, top + 0.035), "plastic", 0.01, seg=24),
                  lathe([(0.31, 0.07), (0.31, 0.12), (0.29, 0.15), (0.31, 0.18), (0.31, 0.55), (0.28, 0.58), (0, 0.58)], "steel", (cx, cy, top), seg=28),
                  plate([(0.26 * math.cos(math.radians(a)), 0.26 * math.sin(math.radians(a))) for a in range(110, 251, 14)], 0.004, "chip", loc=(cx, cy, top + 0.583))]
    x, y = at(2.55, 3.25)
    parts += [plate([(x2 * 1.0, y2) for x2, y2 in rrect_pts(1.05, 0.42, 0.2, 8)], 0.34, "steel", (), 0.03, 2, (x, y, top + 0.18))]
    x, y = at(0.62, 5.0)
    parts += [box((0.6, 0.6, 0.32), (x, y, top + 0.16), "steel", 0.03, 1), cyl(0.17, 0.14, (x, y, top + 0.39), "orange", 0.03, seg=20)]
    x, y = at(2.7, 2.35)
    parts += ic(0.62, 0.34, 0.15, (x, y, top), 3)
    x, y = at(3.55, 3.7)
    parts += ic(0.7, 0.7, 0.1, (x, y, top), 8, 45, True)
    for lx, ly, m in ((2.65, 4.2, "led_orange"), (6.05, 3.6, "led_cyan"), (2.65, 4.45, "led_cyan")):
        lx, ly = at(lx, ly)
        parts.append(box((0.16, 0.08, 0.06), (lx, ly, top + 0.03), m))
    if detail:
        used = [(1.0, 0.2, 2.2, 2.4), (2.6, 0.8, 6.5, 2.1), (-1, 3.0, 1.6, 4.5), (1.4, 4.2, 2.4, 5.0), (2.0, 3.0, 3.1, 3.5), (3.0, 3.1, 4.1, 4.3), (5.95, 2.3, 6.8, 3.7), (2.3, 2.1, 3.1, 2.6), (2.5, 4.1, 2.8, 4.6), (0, 0, 1.4, 1.4)]
        parts += smd(rng, 34, (*at(1.7, 2.1), *at(6.0, 4.7)), [(*at(a, b), *at(c, d)) for a, b, c, d in used], top)
        for n, hx in ((8, 3.65), (6, 5.7), (10, 3.05), (8, 5.52)):
            hx, hy = at(hx, 0.25 if n in (6,) or hx == 3.65 else 5.08)
            for i in range(n):
                parts.append(cyl(0.05, 0.12, (hx - n * 0.127 + 0.127 + i * 0.254, hy, z - 0.06), "steel", seg=6, r2=0.08))
    return parts


def hcsr04(z=0.0):
    rng = random.Random(4)
    T = 0.16
    top = z + T
    o = rrect_pts(4.5, 2.05, 0.06)
    holes = [circle_pts(0.1, 14, (x, y)) for x in (-2.08, 2.08) for y in (-0.86, 0.86)]
    parts = [plate(o, T, "pcb_blue", holes, 0.008, 1, (0, 0, z + T / 2)), decal(o, "tex_sensor", top + 0.002, holes=holes)]
    for x in (-1.3, 1.3):
        parts += [lathe([(0.82, 0), (0.82, 0.12), (0.8, 0.14), (0.8, 1.16), (0.77, 1.2), (0.68, 1.2), (0.66, 1.17), (0.66, 1.05), (0, 1.05)], "steel", (x, 0, top), seg=40),
                  cyl(0.655, 0.01, (x, 0, top + 1.06), "hole", seg=32)]
        for i in range(-5, 6):  # woven mesh over the transducer
            half = math.sqrt(max(0.655 ** 2 - (i * 0.11) ** 2, 0))
            parts += [box((half * 2, 0.022, 0.012), (x, i * 0.11, top + 1.1), "darkmetal"), box((0.022, half * 2, 0.012), (x + i * 0.11, 0, top + 1.11), "darkmetal")]
    parts += [plate(rrect_pts(0.42, 1.05, 0.2, 8), 0.34, "steel", (), 0.03, 2, (0, 0.3, top + 0.18))]
    parts += smd(rng, 5, (-0.35, -0.95, 0.35, -0.35), [], top)
    for i in range(4):
        x = -0.381 + i * 0.254
        parts += [box((0.064, 0.064, 0.3), (x, -0.86, z - 0.1), "gold"), box((0.064, 1.0, 0.064), (x, -1.3, z - 0.22), "gold")]
    parts.append(box((1.016, 0.25, 0.25), (0, -1.12, z - 0.22), "plastic", 0.012, 1))
    for x in (-1.2, 0.2, 1.4):
        parts += move(ic(0.85, 0.39, 0.15, (0, 0, 0), 7), (x, 0.25, z), (180, 0, 0))
    return parts


def l298n(z=0.0):
    T = 0.16
    top = z + T
    o = rrect_pts(4.3, 4.3, 0.15)
    holes = [circle_pts(0.15, 14, (x, y)) for x in (-1.85, 1.85) for y in (-1.85, 1.85)]
    parts = [plate(o, T, "pcb_red", holes, 0.008, 1, (0, 0, z + T / 2)), decal(o, "tex_driver", top + 0.002, holes=holes)]
    parts += [box((2.3, 0.16, 2.3), (0, 1.35, top + 1.15), "graphite", 0.02, 1)]
    for i in range(9):
        parts.append(box((0.09, 0.7, 2.3), (-1.1 + i * 0.275, 1.72, top + 1.15), "graphite", 0.01, 1))
    parts += [box((1.95, 0.45, 1.65), (0, 1.02, top + 1.0), "chip", 0.03, 1)]
    for i in range(15):
        parts.append(box((0.05, 0.05, 0.3), (-0.84 + i * 0.12, 0.98 - 0.12 * (i % 2), top + 0.12), "steel"))
    for x, y, r, n in ((-1.85, 0, 90, 2), (1.85, 0, 90, 2), (-0.95, -1.8, 0, 3)):
        L = n * 0.5
        t = [box((L, 0.75, 0.95), (0, 0, 0.475), "blue", 0.03, 1)]
        for i in range(n):
            cx = -L / 2 + 0.25 + i * 0.5
            t += [cyl(0.16, 0.03, (cx, 0.03, 0.95), "steel", 0.008, seg=16), box((0.26, 0.04, 0.01), (cx, 0.03, 0.968), "hole"), box((0.3, 0.02, 0.34), (cx, -0.375, 0.32), "hole")]
        parts += move(t, (x, y, top), (0, 0, r if x > 0 else -r))
    parts += [cyl(0.4, 1.0, (0.75, -0.35, top + 0.5), "chip", 0.04, seg=24), cyl(0.33, 0.01, (0.75, -0.35, top + 1.0), "steel", seg=24),
              cyl(0.3, 0.8, (-0.75, -0.45, top + 0.4), "chip", 0.04, seg=24), cyl(0.24, 0.01, (-0.75, -0.45, top + 0.8), "steel", seg=24),
              box((0.12, 0.08, 0.06), (0.2, -0.9, top + 0.03), "led_orange")]
    for i in range(6):
        parts.append(box((0.064, 0.064, 0.95), (0.55 + i * 0.2, -1.85, top + 0.45), "gold"))
    parts.append(box((1.25, 0.25, 0.25), (1.05, -1.85, top + 0.125), "plastic", 0.01, 1))
    return parts


# ── Motors and mechanics ─────────────────────────────────────────────────────

def n20(gears=True):
    """N20 gear motor along +X, gearbox face at the origin side."""
    o = rrect_pts(1.2, 1.0, 0.08)
    side = (90, 0, 90)
    parts = [plate(o, 0.07, "brass", (), 0.01, 1, (x, 0, 0), side) for x in (0.0, -0.32, -0.9)]
    parts += [cyl(0.06, 0.92, (-0.45, y, z), "steel", rot=(0, 90, 0), seg=10) for y, z in ((-0.5, 0.39), (0.5, -0.39), (0.5, 0.39), (-0.5, -0.39))]
    parts += [cyl(0.075, 0.06, (0.05, y, z), "darkmetal", 0.015, (0, 90, 0), 8) for y, z in ((-0.5, 0.39), (0.5, -0.39))]
    if not gears:
        parts.append(box((0.8, 1.0, 0.8), (-0.45, 0, 0), "brass", 0.04, 1))
    for x, y, z, r, n in () if not gears else ((-0.16, 0, 0, 0.38, 26), (-0.45, 0.2, 0.1, 0.3, 20), (-0.6, -0.18, -0.12, 0.32, 22), (-0.74, 0.12, 0.06, 0.34, 24), (-0.45, -0.3, 0.2, 0.14, 10)):
        parts.append(gear(r, n, 0.1, "steel" if n % 4 else "brass", 0, (x, y, z), (0, 90, 0), 0.14))
    can = [(max(-0.5, min(0.5, 0.6 * math.sin(a))) * 1.0, 0.6 * math.cos(a)) for a in [2 * math.pi * i / 48 for i in range(48)]]
    parts += [plate([(y, x) for x, y in can], 1.5, "steel", (), 0.05, 3, (-1.68, 0, 0), side),
              plate([(y * 0.92, x * 0.92) for x, y in can], 0.12, "plastic", (), 0.02, 1, (-2.46, 0, 0), side),
              cyl(0.13, 0.08, (-2.55, 0, 0), "brass", 0.02, (0, 90, 0), 16)]
    for y in (-0.36, 0.36):
        parts.append(box((0.22, 0.05, 0.2), (-2.6, y, 0), "gold", 0.008, 1))
    d = [(max(-0.15, min(0.09, 0.15 * math.cos(a))), 0.15 * math.sin(a)) for a in [2 * math.pi * i / 28 for i in range(28)]]
    parts += [plate(d, 1.0, "steel", (), 0.02, 1, (0.53, 0, 0), side), cyl(0.23, 0.08, (0.06, 0, 0), "brass", 0.02, (0, 90, 0), 20)]
    return parts


def mg995():
    parts = [
        box((4.05, 1.97, 2.65), (0, 0, 1.33), "plastic", 0.07, 3), box((4.05, 1.97, 0.95), (0, 0, 3.17), "plastic", 0.07, 3),
        plate(rrect_pts(5.45, 1.97, 0.1), 0.26, "plastic", [circle_pts(0.22, 18, (x, y)) for x in (-2.42, 2.42) for y in (-0.5, 0.5)], 0.03, 2, (0, 0, 2.78)),
        box((4.02, 1.94, 0.02), (0, 0, 0.62), "hole"),
        cyl(0.88, 0.22, (1.0, 0, 3.72), "plastic", 0.04, seg=36), cyl(0.5, 0.2, (0.05, 0, 3.7), "plastic", 0.04, seg=28),
        *[cyl(0.13, 0.05, (x, y, 3.66), "steel", 0.02, seg=12) for x in (-1.8, 1.82) for y in (-0.78, 0.78)],
        ring(0.55, 0.3, 0.06, (1.0, 0, 3.85), "brass", 0.015, seg=28),
        decal(rrect_pts(3.0, 1.5, 0.08), "tex_marks", 0, loc=(0, -0.99, 1.6), rot=(90, 0, 0), uv_rect=(0.0, 0.5, 1.0, 1.0)),
    ]
    for i, m in enumerate(("brown", "red", "orange")):
        y = (i - 1) * 0.13
        parts.append(tube([(-2.0, y, 0.4), (-2.5, y, 0.4), (-3.1, y * 1.2, 0.15), (-3.6, y + 0.5, 0.1), (-4.1, y + 0.9, 0.1), (-4.7, y + 0.9, 0.1)], 0.062, m, 8, 8))
    parts += [box((0.3, 0.45, 0.25), (-2.1, 0, 0.42), "rubber", 0.04), box((1.0, 0.76, 0.26), (-5.1, 0.9, 0.13), "plastic", 0.03, 1)]
    horn = [
        gear(0.3, 25, 0.35, "brass", 0, (0, 0, 0.1), depth=0.1),
        plate(circle_pts(1.02, 48), 0.18, "steel", [circle_pts(0.11, 14, (0.72 * math.cos(a), 0.72 * math.sin(a))) for a in [math.pi / 2 * i for i in range(4)]] + [circle_pts(0.07, 10, (0.5 * math.cos(a), 0.5 * math.sin(a))) for a in [math.pi / 4 + math.pi / 2 * i for i in range(4)]], 0.025, 2, (0, 0, 0.3)),
        cyl(0.38, 0.16, (0, 0, 0.42), "steel", 0.03, seg=28), cyl(0.17, 0.12, (0, 0, 0.54), "darkmetal", 0.03, seg=6),
    ]
    return parts, horn


def bldc_stator():
    parts = [
        plate(rrect_pts(1.5, 0.62, 0.3, 8), 0.24, "graphite", [circle_pts(0.1, 12, (x, 0)) for x in (-0.55, 0.55)], 0.03, 2, (0, 0, 0.12)),
        plate(rrect_pts(0.62, 1.5, 0.3, 8), 0.24, "graphite", [circle_pts(0.1, 12, (0, y)) for y in (-0.55, 0.55)], 0.03, 2, (0, 0, 0.12)),
        cyl(1.18, 0.16, (0, 0, 0.32), "graphite", 0.04, seg=40), cyl(0.42, 1.2, (0, 0, 0.9), "darkmetal", seg=24),
    ]
    for i in range(12):
        a = 30 * i
        ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
        parts += [box((0.5, 0.3, 0.8), (0.72 * ca, 0.72 * sa, 0.95), "copper", 0.1, 2, (0, 0, a)), box((0.1, 0.5, 0.62), (1.08 * ca, 1.08 * sa, 0.95), "darkmetal", 0.02, 1, (0, 0, a))]
    for i, m in enumerate(("red", "chip", "orange")):
        y = (i - 1) * 0.2
        parts.append(tube([(-1.0, y, 0.34), (-1.5, y, 0.3), (-2.1, y * 1.3, 0.1), (-2.8, y * 1.8, 0.1)], 0.085, m, 8, 6))
        parts.append(cyl(0.11, 0.6, (-3.05, y * 1.8 * 1.03, 0.1), "gold", 0.03, (0, 90, 0), 12))
    return parts


def bldc_bell(material="graphite"):
    petals = []
    for i in range(6):
        a0 = math.radians(60 * i + 9)
        a1 = math.radians(60 * i + 51)
        arc = [a0 + (a1 - a0) * k / 7 for k in range(8)]
        petals.append([(1.08 * math.cos(a), 1.08 * math.sin(a)) for a in arc] + [(0.5 * math.cos(a), 0.5 * math.sin(a)) for a in arc[::-1]])
    return [
        plate(circle_pts(1.4, 48), 0.16, material, petals, 0.03, 2, (0, 0, 1.72)),
        ring(1.4, 1.27, 1.12, (0, 0, 1.13), material, 0.03, seg=48), ring(1.42, 1.3, 0.1, (0, 0, 0.66), "orange", 0.02, seg=48),
        ring(1.265, 1.2, 0.9, (0, 0, 1.15), "steel", seg=28),
        cyl(0.42, 0.28, (0, 0, 1.86), material, 0.05, seg=28), cyl(0.16, 1.3, (0, 0, 2.3), "steel", 0.03, seg=16),
    ]


def propeller(r, chord, z, material="plastic", n=2, hub=0.42):
    parts = [cyl(hub, 0.32, (0, 0, z), material, 0.06, seg=24)]
    for i in range(n):
        parts.append(blade(r, chord, 24, 8, 0.1, material, hub * 0.5, (0, 0, z), (0, 0, 360 / n * i), 0.12 * chord))
    return parts


def bldc():
    stator = node("stator", bldc_stator())
    rotor = bldc_bell() + propeller(6.4, 1.15, 2.2, "plastic") + [lathe([(0.4, 0), (0.4, 0.08), (0.3, 0.35), (0.12, 0.58), (0, 0.62)], "orange", (0, 0, 2.36), seg=24)]
    node("rotor", rotor, stator, (0, 0, 0))


def wheel():
    """4WD rover wheel, axle along Y."""
    r, w = 3.25, 2.5
    lugs = []
    n = 26
    for i in range(n):
        for f, rr in ((0.0, r - 0.22), (0.12, r), (0.55, r), (0.67, r - 0.22)):
            a = 2 * math.pi * (i + f) / n
            lugs.append((rr * math.cos(a), rr * math.sin(a)))
    windows = []
    for i in range(5):
        a0, a1 = math.radians(72 * i + 13), math.radians(72 * i + 59)
        arc = [a0 + (a1 - a0) * k / 6 for k in range(7)]
        windows.append([(1.75 * math.cos(a), 1.75 * math.sin(a)) for a in arc] + [(0.85 * math.cos(a), 0.85 * math.sin(a)) for a in arc[::-1]])
    rot = (90, 0, 0)
    parts = [plate(lugs, w * 0.44, "rubber", [circle_pts(2.35, 30)], 0.08, 1, (0, y, 0), rot) for y in (-w * 0.25, w * 0.25)]
    parts[1] = place(parts[1], (0, w * 0.25, 0))
    parts[1].data.transform(Matrix.Translation((0, -w * 0.25, 0)))
    parts[1] = place(parts[1], rot=(0, 360 / n / 2, 0))
    parts += [ring(2.4, 2.02, w * 0.96, (0, 0, 0), "graphite", 0.08, rot, 40)]
    for s in (-1, 1):
        parts += [plate(circle_pts(2.05, 40), 0.22, "graphite", windows, 0.04, 2, (0, s * w * 0.3, 0), rot),
                  ring(2.12, 1.98, 0.07, (0, s * w * 0.46, 0), "orange", 0.02, rot, 40),
                  cyl(0.62, 0.3, (0, s * w * 0.37, 0), "steel", 0.05, rot, 24), cyl(0.2, 0.12, (0, s * w * 0.46, 0), "darkmetal", 0.03, rot, 6)]
    return parts


def battery():
    parts = [box((7.6, 4.2, 0.35), (0, 0, 0.18), "plastic", 0.06, 2),
             *[box((0.3, 4.2, 1.5), (s * 3.65, 0, 0.75), "plastic", 0.06, 2) for s in (-1, 1)],
             *[box((7.6, 0.22, 0.9), (0, s * 2.0, 0.45), "plastic", 0.05, 2) for s in (-1, 0, 1)]]
    for y, m in ((-1.0, "blue"), (1.0, "blue")):
        parts += [cyl(0.9, 6.3, (0, y, 1.15), m, 0.06, (0, 90, 0), 32), cyl(0.92, 0.5, (-2.5, y, 1.15), "chip", 0.03, (0, 90, 0), 32),
                  cyl(0.4, 0.16, (3.22, y, 1.15), "steel", 0.03, (0, 90, 0), 20), cyl(0.8, 0.06, (3.15, y, 1.15), "white", 0.01, (0, 90, 0), 28)]
    return parts


def rover():
    """4WD kit split into named nodes so the site can explode and assemble it."""
    L, W = 22.0, 12.0
    deck = [(-L / 2 + 1.6, -W / 2), (L / 2 - 2.4, -W / 2), (L / 2, -W / 2 + 2.6), (L / 2, W / 2 - 2.6), (L / 2 - 2.4, W / 2), (-L / 2 + 1.6, W / 2), (-L / 2, W / 2 - 1.6), (-L / 2, -W / 2 + 1.6)]
    slots = lambda xs, ys, w=2.4, h=0.55: [rrect_pts(w, h, 0.26, 5, (x, y)) for x in xs for y in ys]  # noqa: E731
    posts_xy = [(-8.2, -4.3), (-8.2, 4.3), (7.0, -4.3), (7.0, 4.3)]
    ph = [circle_pts(0.2, 14, p) for p in posts_xy]
    root = node("deck_lower", [
        plate(deck, 0.32, "graphite", ph + slots((-4.2, 0, 4.2), (-1.6, 1.6)) + slots((-6.5, 6.0), (0,), 0.7, 3.6), 0.05, 2),
        *[box((1.6, 0.5, 1.5), (x, y, -0.85), "steel", 0.05, 1) for x in (-6.2, 6.0) for y in (-4.6, 4.6)],
        *[cyl(0.17, 0.1, (x + d, y, 0.2), "steel", 0.04, seg=12) for x in (-6.2, 6.0) for y in (-4.6, 4.6) for d in (-0.5, 0.5)],
    ])
    node("posts", [x for px, py in posts_xy for x in (cyl(0.32, 3.4, (px, py, 1.86), "brass", 0.04, seg=6), cyl(0.3, 0.16, (px, py, 3.98), "steel", 0.05, seg=14))], root)
    top_holes = ph + slots((-5.0, 5.2), (-4.0, 4.0), 3.2) + [rrect_pts(1.2, 2.6, 0.3, 5, (-9.2, 0))]
    node("deck_upper", [plate([(x * 0.93, y * 0.9) for x, y in deck], 0.32, "graphite", top_holes, 0.05, 2),
                        *[ring(0.42, 0.21, 0.06, (px, py, 0.18), "orange", 0.012, seg=20) for px, py in posts_xy]], root, (0, 0, 3.72))
    corners = ((6.0, -4.9), (6.0, 4.9), (-6.2, -4.9), (-6.2, 4.9))
    motor_mesh = wheel_mesh = None
    for i, (x, y) in enumerate(corners):
        s = 1 if y > 0 else -1
        if i == 0:
            motor_mesh = node("motor_0", scale(n20(False), 1.35), root, (x, y - s * 0.2, -0.95))
            motor_mesh.rotation_euler = (0, 0, math.radians(90 * s))
            wheel_mesh = node("wheel_0", wheel(), root, (x, y + s * 2.6, -0.95))
        else:
            pivot(f"motor_{i}", motor_mesh["mesh"], root, (x, y - s * 0.2, -0.95), 90 * s)
            pivot(f"wheel_{i}", wheel_mesh["mesh"], root, (x, y + s * 2.6, -0.95))
    node("board", [*uno(0.45, False), *[cyl(0.24, 0.45, (p[0] - 3.43, p[1] - 2.67, 0.225), "brass", seg=6) for p in ((1.4, 0.25), (1.52, 5.08), (6.35, 1.78), (6.35, 3.55))]], root, (-0.3, 0, 3.9))
    node("driver", [*move(l298n(0.4), rot=(0, 0, 90)), *[cyl(0.24, 0.4, (x, y, 0.2), "brass", seg=6) for x in (-1.85, 1.85) for y in (-1.85, 1.85)]], root, (-7.0, 0, 3.9))
    node("battery", battery(), root, (-0.4, 0, 0.17))
    # Servo pan head carrying the ultrasonic sensor.
    head, horn = mg995()
    for p in [p for p in head if "tube" in p.name]:
        head.remove(p)
        bpy.data.objects.remove(p)
    node("servo", scale(move(head[:9], (-1.0, 0, 0)), 0.62), root, (6.6, 0, 3.9))
    for p in head[9:]:
        bpy.data.objects.remove(p)
    for p in horn:
        bpy.data.objects.remove(p)
    sensor = move(hcsr04(), rot=(90, 0, 90))
    node("sensor", [*move(sensor, (0.35, 0, 1.75)), box((0.12, 4.0, 2.3), (0.22, 0, 1.5), "orange", 0.03, 1), box((1.7, 2.4, 0.14), (-0.55, 0, 0.32), "orange", 0.03, 1), cyl(0.55, 0.26, (-0.3, 0, 0.12), "steel", 0.04, seg=24)], root, (6.6, 0, 6.45))


def drone():
    frame = []
    arm_len = 11.0
    for i in range(4):
        a = 45 + 90 * i
        o = [(1.0, -1.05), (arm_len - 1.6, -0.62), (arm_len, -1.55), (arm_len + 1.5, -0.9), (arm_len + 1.5, 0.9), (arm_len, 1.55), (arm_len - 1.6, 0.62), (1.0, 1.05)]
        frame.append(plate(o, 0.45, "carbon", [circle_pts(0.45, 16, (arm_len, 0))], 0.06, 2, rot=(0, 0, a)))
    body = [(-6.2, -1.5), (-4.6, -2.6), (4.6, -2.6), (6.4, -1.7), (6.4, 1.7), (4.6, 2.6), (-4.6, 2.6), (-6.2, 1.5)]
    cut = [rrect_pts(1.6, 2.4, 0.4, 5, (x, 0)) for x in (-3.4, 3.4)]
    frame += [plate(body, 0.3, "carbon", cut, 0.05, 2, (0, 0, -0.42)), plate(body, 0.3, "carbon", cut, 0.05, 2, (0, 0, 2.9))]
    frame += [cyl(0.26, 3.1, (x, y, 1.3), "darkmetal", 0.04, seg=16) for x in (-4.4, 4.5) for y in (-2.0, 2.0)]
    frame += [cyl(0.2, 0.12, (x, y, 3.1), "steel", 0.05, seg=12) for x in (-4.4, 4.5) for y in (-2.0, 2.0)]
    frame += [box((3.4, 3.4, 0.16), (0, 0, z), "pcb_black", 0.02, 1) for z in (0.7, 1.5)]
    frame += ic(0.9, 0.9, 0.14, (0.3, 0.2, 1.58), 8, 0, True) + smd(random.Random(9), 14, (-1.5, -1.5, 1.5, 1.5), [(-0.4, -0.5, 1.0, 0.9)], 1.58, ((0.2, 0.11, 0.09),))
    frame += [cyl(0.16, 1.9, (x, y, 0.9), "white", seg=10) for x in (-1.45, 1.45) for y in (-1.45, 1.45)]
    frame += [box((7.2, 3.4, 2.1), (-0.4, 0, 4.2), "chip", 0.22, 3), box((4.6, 3.44, 1.2), (-0.4, 0, 4.2), "yellow", 0.1, 1),
              box((1.1, 3.62, 2.32), (1.9, 0, 4.18), "rubber", 0.14, 2), box((1.1, 3.62, 2.32), (-2.9, 0, 4.18), "rubber", 0.14, 2)]
    frame += [tube([(-3.9, 0.5, 4.3), (-4.8, 0.6, 4.4), (-5.6, 0.4, 3.6), (-5.6, 0.3, 2.4)], 0.2, "red"), tube([(-3.9, -0.5, 4.3), (-4.8, -0.6, 4.4), (-5.6, -0.4, 3.6), (-5.6, -0.3, 2.4)], 0.2, "chip"),
              box((0.9, 1.5, 0.8), (-5.7, 0, 2.2), "orange", 0.1, 2)]
    frame += [box((1.7, 2.3, 2.3), (5.7, 0, 1.3), "plastic", 0.2, 3, (0, -18, 0)), lathe([(0.95, 0), (0.95, 0.5), (0.85, 0.62), (0.7, 0.62), (0.62, 0.45), (0, 0.45)], "darkmetal", (6.45, 0, 1.55), (0, 72, 0), 32),
              lathe([(0.62, 0.46), (0.4, 0.56), (0, 0.6)], "glass", (6.45, 0, 1.55), (0, 72, 0), 24)]
    frame += [tube([(-6.0, y, 0.4), (-7.4, y * 1.6, 1.4), (-9.0, y * 2.6, 3.6)], 0.11, "plastic") for y in (-1.0, 1.0)]
    frame += [box((0.3, 2.6, 0.5), (-6.3, 0, 0.3), "led_cyan", 0.06, 1)]
    motors = []
    for i in range(4):
        a = math.radians(45 + 90 * i)
        c = (arm_len * math.cos(a), arm_len * math.sin(a), 0.22)
        motors += move([cyl(1.18, 0.3, (0, 0, 0.15), "graphite", 0.05, seg=28), ring(1.1, 0.7, 0.75, (0, 0, 0.65), "copper", 0.1, seg=24)], c)
        motors.append(box((1.6, 0.28, 0.12), (arm_len * 0.72 * math.cos(a), arm_len * 0.72 * math.sin(a), 0.3), "led_cyan" if i in (1, 2) else "led_orange", 0.03, 1, (0, 0, 45 + 90 * i)))
    root = node("body", frame + motors)
    rotor = None
    for i in range(4):
        a = math.radians(45 + 90 * i)
        at = (arm_len * math.cos(a), arm_len * math.sin(a), 0.22)
        if rotor is None:
            rotor = node("prop_0", [
                ring(1.4, 1.2, 0.95, (0, 0, 0.75), "graphite", 0.05, seg=36), cyl(1.4, 0.2, (0, 0, 1.28), "graphite", 0.07, seg=36),
                ring(1.42, 1.3, 0.1, (0, 0, 0.42), "orange", 0.02, seg=36), cyl(0.36, 0.5, (0, 0, 1.95), "steel", 0.08, seg=6),
                *propeller(6.6, 1.35, 1.6, "plastic", 3, 0.6)], root, at)
        else:
            pivot(f"prop_{i}", rotor["mesh"], root, at)


def parts():
    """Loose components that float around the hero. One node each, roughly unit sized."""
    k = 0.8
    node("capacitor", scale([
        lathe([(0, 0), (0.46, 0), (0.5, 0.04), (0.5, 0.14), (0.45, 0.19), (0.5, 0.24), (0.5, 1.2), (0.46, 1.25), (0, 1.25)], "blue", seg=36),
        cyl(0.42, 0.02, (0, 0, 1.25), "steel", seg=32), *[box((0.8, 0.02, 0.012), (0, 0, 1.262), "darkmetal", rot=(0, 0, a)) for a in (0, 90)],
        plate([(0.505 * math.cos(math.radians(a)), 0.505 * math.sin(math.radians(a))) for a in range(-22, 23, 6)] + [(0.49, 0.17), (0.49, -0.17)], 0.9, "white", loc=(0, 0, 0.72)),
        *[cyl(0.035, 0.9 - s * 0.1, (s * 0.2, 0, -0.42), "steel", seg=8) for s in (-1, 1)]], k))
    node("resistor", scale([
        lathe([(0, -0.62), (0.2, -0.62), (0.25, -0.55), (0.25, -0.38), (0.19, -0.3), (0.19, 0.3), (0.25, 0.38), (0.25, 0.55), (0.2, 0.62), (0, 0.62)], "tan", rot=(0, 90, 0), seg=24),
        *[ring(0.2 if abs(x) < 0.3 else 0.258, 0.15, 0.08, (x, 0, 0), m, rot=(0, 90, 0), seg=24) for x, m in ((-0.46, "brown"), (-0.18, "chip"), (0.04, "orange"), (0.46, "gold"))],
        *[cyl(0.03, 0.9, (s * 1.05, 0, 0), "steel", rot=(0, 90, 0), seg=8) for s in (-1, 1)]], k))
    q = [box((1.3, 1.3, 0.16), (0, 0, 0), "chip", 0.03, 2), cyl(0.07, 0.005, (-0.48, 0.48, 0.081), "plastic", seg=14),
         decal(rrect_pts(1.1, 0.55, 0.02), "tex_marks", 0.083, uv_rect=(0.0, 0.0, 1.0, 0.5))]
    for i in range(12):
        x = -0.55 + i * 0.1
        for s in (-1, 1):
            q += [box((0.05, 0.12, 0.03), (x, s * 0.7, 0), "steel"), box((0.05, 0.03, 0.12), (x, s * 0.76, -0.05), "steel"), box((0.05, 0.1, 0.02), (x, s * 0.81, -0.1), "steel"),
                  box((0.12, 0.05, 0.03), (s * 0.7, x, 0), "steel"), box((0.03, 0.05, 0.12), (s * 0.76, x, -0.05), "steel"), box((0.1, 0.05, 0.02), (s * 0.81, x, -0.1), "steel")]
    node("ic", scale(q, 0.9))
    node("gear", [gear(0.75, 24, 0.24, "steel", 0.14, bevel=0.015, spokes=5), ring(0.26, 0.14, 0.4, (0, 0, 0), "steel", 0.02, seg=24), cyl(0.13, 0.7, (0, 0, 0.1), "darkmetal", 0.03, seg=20)])
    node("gear_brass", [gear(0.42, 14, 0.2, "brass", 0.1, bevel=0.012), ring(0.2, 0.1, 0.36, (0, 0, 0), "brass", 0.02, seg=20)])
    node("led", scale([lathe([(0, 0.95), (0.13, 0.93), (0.27, 0.84), (0.36, 0.7), (0.4, 0.5), (0.4, 0)], "led_cyan", seg=28), cyl(0.47, 0.12, (0, 0, 0), "led_cyan", 0.03, seg=28),
                       *[cyl(0.035, 1.1 - s * 0.1, (s * 0.14, 0, -0.55), "steel", seg=8) for s in (-1, 1)]], 0.62))
    t = [lathe([(0.42 + 0.17 * math.cos(math.radians(a)), 0.2 * math.sin(math.radians(a))) for a in range(0, 361, 30)], "darkmetal", seg=36)]
    for i in range(22):
        a = 360 / 22 * i
        t.append(place(lathe([(0.21 + 0.035 * math.cos(math.radians(b)), 0.035 * math.sin(math.radians(b))) for b in range(0, 361, 60)], "copper", rot=(90, 0, 0), seg=14), (0.42 * math.cos(math.radians(a)), 0.42 * math.sin(math.radians(a)), 0), (0, 0, a)))
    node("inductor", t)


# ── Laboratory diorama ───────────────────────────────────────────────────────

def carton(w, d, h, loc=(0, 0, 0), label=True):
    x, y, z = loc
    out = [box((w, d, h), (x, y, z + h / 2), "card", 0.008, 1), box((w + 0.004, 0.055, h + 0.004), (x, y, z + h / 2), "tape")]
    if label:
        out += [box((0.13, 0.002, 0.09), (x + w * 0.22, y - d / 2 - 0.001, z + h * 0.6), "white"), box((0.09, 0.002, 0.018), (x + w * 0.22, y - d / 2 - 0.003, z + h * 0.6 + 0.012), "chip")]
    return out


def pump_skid(at):
    """Tank, pump and pipework with sensors on it: the kind of plant IoT boards monitor."""
    p = [box((2.0, 1.5, 0.08), (0, 0, 0.05), "graphite", 0.02, 1)]
    p += [lathe([(0, 0), (0.42, 0), (0.48, 0.06), (0.48, 1.35), (0.42, 1.48), (0.2, 1.56), (0, 1.58)], "steel", (-0.45, 0.2, 0.32), seg=40)]
    p += [ring(0.495, 0.47, 0.05, (-0.45, 0.2, z), "darkmetal", 0.01, seg=40) for z in (0.55, 1.1, 1.62)]
    p += [box((0.09, 0.09, 0.3), (-0.45 + x, 0.2 + y, 0.2), "darkmetal", 0.01, 1) for x in (-0.3, 0.3) for y in (-0.3, 0.3)]
    p += [cyl(0.2, 0.55, (0.5, -0.35, 0.36), "steelblue", 0.03, (0, 90, 0), 28), *[box((0.4, 0.012, 0.42), (0.5, -0.35 + 0.03 * i, 0.36), "steelblue") for i in range(-4, 5)],
          lathe([(0, 0), (0.24, 0), (0.27, 0.05), (0.27, 0.16), (0.2, 0.22), (0, 0.22)], "steelblue", (0.02, -0.35, 0.36), (0, 90, 0), 28), box((0.5, 0.36, 0.1), (0.45, -0.35, 0.13), "darkmetal", 0.01, 1)]
    p += [tube([(0.12, -0.35, 0.6), (0.12, -0.35, 1.0), (0.12, -0.3, 1.25), (0.4, 0.2, 1.3), (0.75, 0.45, 1.3), (0.8, 0.5, 0.9), (0.8, 0.5, 0.1)], 0.055, "steel", 10, 8),
          tube([(-0.45, 0.2, 0.33), (-0.45, -0.2, 0.2), (-0.3, -0.35, 0.36), (0.02, -0.35, 0.36)], 0.055, "steel", 10, 8)]
    p += [ring(0.1, 0.05, 0.03, (0.12, -0.35, z), "darkmetal", 0.006, seg=20) for z in (0.62, 0.9)] + [ring(0.13, 0.105, 0.02, (0.12, -0.52, 0.92), "red", 0.006, (90, 0, 0), 20), cyl(0.012, 0.17, (0.12, -0.44, 0.92), "steel", rot=(90, 0, 0), seg=8)]
    p += [cyl(0.085, 0.05, (0.42, 0.1, 1.42), "steel", 0.01, (90, 0, 0), 24), cyl(0.072, 0.052, (0.42, 0.099, 1.42), "white", rot=(90, 0, 0), seg=24)]
    p += [box((0.2, 0.1, 0.26), (-0.45, -0.32, 1.25), "graphite", 0.015, 1), box((0.13, 0.01, 0.08), (-0.45, -0.375, 1.29), "screen"), tube([(-0.45, -0.32, 1.12), (-0.4, -0.45, 0.8), (-0.2, -0.5, 0.4), (0.2, -0.62, 0.12)], 0.016, "rubber", 6, 5)]
    return move(p, at)


# ── Factory and field equipment for the missions ─────────────────────────────

def rack_bay(rng):
    """One loaded bay of pallet racking: 2.8 wide, 1.1 deep, 4.4 high."""
    W, D, H = 2.8, 1.1, 4.4
    p = []
    for x in (-W / 2, W / 2):
        for y in (-D / 2, D / 2):
            p += [box((0.1, 0.08, H), (x, y, H / 2), "steelblue", 0.008, 1), box((0.16, 0.14, 0.012), (x, y, 0.006), "darkmetal")]
            p += [box((0.022, 0.004, 0.05), (x, y - 0.042, 0.25 + 0.2 * i), "hole") for i in range(20)] if y < 0 else []
        for i in range(5):
            z = 0.5 + i * 0.85
            p.append(box((0.03, D, 0.03), (x, 0, z), "steelblue"))
            p.append(box((0.03, math.hypot(D, 0.85), 0.025), (x, 0, z + 0.42), "steelblue", rot=(math.degrees(math.atan2(0.85, D)) * (1 if i % 2 else -1), 0, 0)))
    for lvl, z in enumerate((0.0, 1.35, 2.7)):
        if lvl:
            p += [box((W - 0.1, 0.05, 0.13), (0, y, z), "paint", 0.006, 1) for y in (-D / 2, D / 2)]
            p += [box((0.035, D, 0.02), (-W / 2 + 0.2 + 0.24 * i, 0, z + 0.075), "steel") for i in range(11)]
        for cx in (-0.68, 0.68):
            base = z + (0.09 if lvl else 0)
            p += pallet((cx, 0, base))
            kind = rng.random()
            top = base + 0.145
            if kind < 0.75:
                nx, nz = rng.choice(((2, 2), (3, 2), (2, 3)))
                w, h = 1.1 / nx, rng.uniform(0.62, 0.95) / nz
                for ix in range(nx):
                    for iz in range(nz - (1 if rng.random() < 0.3 and ix == 0 else 0)):
                        p += carton(w - 0.012, 0.82, h - 0.006, (cx - 0.55 + w * (ix + 0.5), 0, top + iz * h), rng.random() < 0.7)
            else:
                for iz in range(3):
                    p += tote((cx, 0, top + iz * 0.27), 1.0, 0.78, 0.26, rng.choice(("graphite", "steelblue")))
    return p


def pallet(at=(0, 0, 0)):
    x, y, z = at
    p = [box((1.2, 0.09, 0.02), (x, y - 0.41 + 0.137 * i, z + 0.134), "wood") for i in range(7)]
    p += [box((0.1, 0.9, 0.02), (x + d, y, z + 0.114), "wood") for d in (-0.52, 0, 0.52)]
    p += [box((0.1, 0.1, 0.08), (x + d, y + e, z + 0.064), "wood") for d in (-0.52, 0, 0.52) for e in (-0.39, 0, 0.39)]
    return p + [box((1.2, 0.1, 0.02), (x, y + e, z + 0.012), "wood") for e in (-0.39, 0, 0.39)]


def tote(at, w, d, h, material):
    x, y, z = at
    p = [box((w, d, h), (x, y, z + h / 2), material, 0.02, 2, taper=1.05), box((w * 1.08, d * 1.08, 0.03), (x, y, z + h - 0.02), material, 0.01, 1)]
    return p + [box((0.2, 0.012, 0.05), (x, y - d * 0.525, z + h * 0.7), "hole"), box((0.14, 0.006, 0.07), (x, y - d * 0.52, z + h * 0.35), "white")]


def factory():
    rng = random.Random(4)
    for i in range(2):
        node(f"rack_{i}", rack_bay(rng))
    # Steel column with a painted crash guard.
    node("column", [box((0.44, 0.035, 6.4), (0, s * 0.2, 3.2), "graphite") for s in (-1, 1)] + [box((0.03, 0.38, 6.4), (0, 0, 3.2), "graphite"), box((0.62, 0.6, 0.03), (0, 0, 0.015), "darkmetal")]
         + bolts(0.27, 4, 0.045, 0.03, 0.04, "steel", 0.785) + [box((0.56, 0.56, 0.12), (0, 0, 0.1 + 0.12 * i), "yellow" if i % 2 == 0 else "rubber", 0.01, 1) for i in range(8)])
    node("lamp", [lathe([(0, 0.32), (0.07, 0.32), (0.1, 0.2), (0.34, 0.02), (0.36, 0), (0.33, 0), (0.09, 0.17), (0, 0.17)], "graphite", seg=28), cyl(0.31, 0.015, (0, 0, 0.012), "lamp", seg=28), cyl(0.012, 1.6, (0, 0, 1.1), "steel", seg=6)])
    # Powered roller conveyor, one 2.0 module. Rollers are separate so they can turn.
    c = [box((2.0, 0.05, 0.17), (0, s * 0.5, 0.79), "steelblue", 0.008, 1) for s in (-1, 1)] + [box((2.0, 0.02, 0.03), (0, s * 0.535, 0.93), "steel", 0.004, 1) for s in (-1, 1)]
    c += [box((0.03, 0.02, 0.1), (x, s * 0.53, 0.88), "darkmetal") for x in (-0.7, 0, 0.7) for s in (-1, 1)]
    c += [box((0.08, 0.06, 0.72), (-0.75, s * 0.48, 0.36), "steelblue", 0.006, 1) for s in (-1, 1)] + [box((0.05, 0.92, 0.05), (-0.75, 0, 0.3), "steelblue"), *[cyl(0.07, 0.02, (-0.75, s * 0.48, 0.01), "darkmetal", seg=14) for s in (-1, 1)]]
    c += [cyl(0.018, 0.02, (-0.96 + 0.16 * i, s * 0.527, 0.8), "steel", rot=(90, 0, 0), seg=6) for i in range(13) for s in (-1, 1)]
    c += [cyl(0.1, 0.34, (0.45, 0.25, 0.6), "graphite", 0.015, (90, 0, 0), 20), box((0.24, 0.16, 0.2), (0.45, 0.02, 0.6), "graphite", 0.02, 1), box((0.07, 0.03, 0.05), (0.1, -0.54, 0.79), "yellow", 0.006, 1), box((0.02, 0.01, 0.02), (0.1, -0.557, 0.8), "led_orange")]
    node("conveyor", c)
    node("roller", [cyl(0.052, 0.92, (0, 0, 0), "steel", 0.006, (90, 0, 0), 14), cyl(0.0535, 0.05, (0, 0.38, 0), "rubber", rot=(90, 0, 0), seg=14)])
    # What the line builds: a carrier plate, and the housing that closes over the electronics.
    node("fixture", [box((1.0, 0.72, 0.05), (0, 0, 0.025), "darkmetal", 0.01, 1), *[cyl(0.028, 0.07, (x, y, 0.08), "brass", 0.008, seg=12) for x in (-0.44, 0.44) for y in (-0.3, 0.3)], box((0.5, 0.03, 0.03), (0, 0.33, 0.06), "steel", 0.004, 1), box((0.07, 0.006, 0.03), (0, -0.362, 0.025), "led_cyan")])
    node("housing", [plate(rrect_pts(0.8, 0.54, 0.07, 6), 0.26, "white", (), 0.025, 3, (0, 0, 0.13)), plate(rrect_pts(0.6, 0.34, 0.03, 4), 0.012, "graphite", (), 0.004, 1, (0, 0, 0.262)), box((0.24, 0.15, 0.006), (-0.12, 0.03, 0.269), "screen"),
         *[cyl(0.02, 0.02, (0.1 + 0.07 * i, 0.03, 0.27), m, 0.004, seg=14) for i, m in enumerate(("steel", "yellow", "red"))], *[cyl(0.018, 0.02, (x, y, 0.262), "steel", 0.004, seg=6) for x in (-0.35, 0.35) for y in (-0.22, 0.22)],
         *[cyl(0.03, 0.06, (0.42, y, 0.1), "darkmetal", 0.006, (0, 90, 0), 14) for y in (-0.12, 0, 0.12)], box((0.12, 0.02, 0.02), (0, -0.275, 0.16), "led_orange"), box((0.12, 0.16, 0.05), (0, 0, 0.29), "graphite", 0.01, 1)])
    node("pallet", pallet())
    node("carton", carton(0.62, 0.6, 0.44))
    node("tote", tote((0, 0, 0), 0.78, 0.6, 0.3, "steelblue"))
    # Safety fence panel, 2.0 wide.
    f = [box((0.07, 0.07, 2.1), (x, 0, 1.05), "yellow", 0.006, 1) for x in (-1.0,)] + [box((1.9, 0.03, 0.035), (0.0, 0, z), "graphite") for z in (0.22, 2.0)]
    f += [box((0.008, 0.008, 1.78), (-0.92 + 0.115 * i, 0, 1.11), "graphite") for i in range(17)] + [box((1.86, 0.008, 0.008), (0, 0, 0.4 + 0.32 * i), "graphite") for i in range(6)]
    node("fence", f + [box((0.2, 0.2, 0.012), (-1.0, 0, 0.006), "darkmetal")])
    # Control cabinet with screen, buttons and stack light.
    k = [box((0.8, 0.5, 1.75), (0, 0, 0.96), "white", 0.015, 1), box((0.8, 0.5, 0.09), (0, 0, 0.045), "graphite"), box((0.72, 0.012, 1.6), (0, -0.252, 0.96), "white", 0.004, 1), box((0.36, 0.02, 0.25), (-0.08, -0.262, 1.4), "graphite", 0.006, 1), box((0.31, 0.01, 0.2), (-0.08, -0.272, 1.4), "screen"),
         cyl(0.05, 0.02, (0.24, -0.266, 1.42), "yellow", rot=(90, 0, 0), seg=20), cyl(0.034, 0.05, (0.24, -0.29, 1.42), "red", 0.01, (90, 0, 0), 20), box((0.03, 0.03, 0.18), (0.33, -0.27, 0.95), "steel", 0.006, 1), *[cyl(0.02, 0.025, (-0.2 + 0.08 * i, -0.265, 1.17), ("steel", "chip", "steelblue", "red")[i], 0.004, (90, 0, 0), 12) for i in range(4)],
         *[box((0.3, 0.004, 0.012), (0, -0.262, 0.4 + 0.035 * i), "hole") for i in range(7)], cyl(0.018, 0.2, (0.28, 0.1, 1.93), "steel", seg=10), *[cyl(0.038, 0.075, (0.28, 0.1, 2.05 + 0.08 * i), m, 0.004, seg=18) for i, m in enumerate(("led_orange", "white", "red"))]]
    node("cabinet", k)
    # Low autonomous mobile robot that slides under pallets and totes.
    g = [plate(rrect_pts(1.5, 0.98, 0.2, 7), 0.2, "white", (), 0.035, 3, (0, 0, 0.23)), plate(rrect_pts(1.54, 1.02, 0.22, 7), 0.07, "rubber", (), 0.015, 1, (0, 0, 0.12)), plate(rrect_pts(1.515, 0.995, 0.205, 7), 0.022, "led_cyan", (), 0, 1, (0, 0, 0.175)),
         plate(rrect_pts(1.2, 0.8, 0.08, 5), 0.03, "graphite", (), 0.008, 1, (0, 0, 0.345)), *[box((1.16, 0.05, 0.012), (0, y, 0.365), "rubber") for y in (-0.3, 0, 0.3)], cyl(0.085, 0.06, (0.66, 0, 0.3), "chip", 0.01, seg=24),
         cyl(0.035, 0.03, (-0.6, 0.4, 0.34), "red", 0.008, seg=16), box((0.13, 0.02, 0.05), (0.5, -0.5, 0.24), "chip", 0.004, 1)]
    g += [cyl(0.1, 0.07, (x, y, 0.1), "rubber", 0.015, (90, 0, 0), 20) for x, y in ((0, 0.4), (0, -0.4), (0.55, 0.3), (0.55, -0.3), (-0.55, 0.3), (-0.55, -0.3))]
    node("amr", g)


def outdoor():
    for i, (seed, sq) in enumerate(((3, (1.0, 0.8, 0.62)), (11, (0.9, 1.05, 0.5)), (23, (1.1, 0.75, 0.8)))):
        node(f"rock_{i}", [rock(seed, sq)], smooth=30)
    # Ground-mounted array: two rows of five modules on a driven-post frame, tilted 24 degrees.
    t, p = 24, []
    for ix in range(5):
        for iy in range(2):
            at = (-2.12 + ix * 1.06, -0.86 + iy * 1.72, 0)
            p += [box((1.03, 1.69, 0.04), at, "steel", 0.004, 1), decal([(-0.495, -0.825), (0.495, -0.825), (0.495, 0.825), (-0.495, 0.825)], "tex_solar", 0.0, loc=(at[0], at[1], 0.0215))]
    p += [box((5.3, 0.06, 0.08), (0, y, -0.07), "steel") for y in (-1.25, -0.4, 0.4, 1.25)] + [box((0.07, 3.0, 0.1), (x, 0, -0.16), "steel") for x in (-1.7, 1.7)]
    p = move(p, (0, 0, 1.45), (t, 0, 0))
    p += [box((0.09, 0.11, 2.0), (x, 0, 0.35), "steel", 0.006, 1) for x in (-1.7, 1.7)] + [box((0.05, 0.05, 1.2), (x, -0.42, 0.85), "steel", rot=(-46, 0, 0)) for x in (-1.7, 1.7)]
    p += [box((0.42, 0.18, 0.55), (1.7, 0.18, 0.85), "white", 0.015, 1), box((0.1, 0.02, 0.05), (1.7, 0.275, 0.95), "chip"), tube([(1.62, 0.18, 0.58), (1.62, 0.18, 0.2), (1.62, 0.2, -0.2)], 0.025, "rubber", 6, 4)]
    node("solar", p)


def lab():
    R = 0.35
    floor = [plate(rrect_pts(15.0, 10.6, 0.9, 8), 0.5, "floor", (), 0.07, 2, (0, 0, -0.25)), plate(rrect_pts(15.2, 10.8, 1.0, 8), 0.08, "darkmetal", (), 0.02, 1, (0, 0, -0.52)),
             plate(rrect_pts(15.08, 10.68, 0.95, 8), 0.035, "led_cyan", (), 0.0, 1, (0, 0, -0.42))]
    pads = {"robotics": (0, 0.1, 3.6, 3.6), "iot": (4.9, 2.7, 4.2, 4.2), "drone": (-4.9, 2.7, 4.2, 4.2), "sensors": (-4.9, -2.75, 4.2, 4.1), "automation": (3.7, -2.95, 6.6, 3.7)}
    for x, y, w, h in pads.values():
        floor.append(plate(rrect_pts(w, h, R), 0.05, "graphite", (), 0.015, 1, (x, y, 0.015)))
    node("floor", floor)

    d = [cyl(1.6, 0.16, (0, 0, 0.12), "graphite", 0.04, seg=48), ring(1.52, 1.42, 0.03, (0, 0, 0.21), "led_orange", 0.008, seg=48), ring(0.86, 0.8, 0.02, (0, 0, 0.21), "white", seg=40)]
    d += [box((0.1, 0.62, 0.02), (x, 0, 0.21), "white") for x in (-0.22, 0.22)] + [box((0.42, 0.1, 0.02), (0, 0, 0.21), "white")]
    for i in range(4):
        a = math.radians(45 + 90 * i)
        x, y = 1.72 * math.cos(a), 1.72 * math.sin(a)
        d += [cyl(0.045, 1.9, (x, y, 0.98), "steel", seg=12), cyl(0.09, 0.12, (x, y, 1.95), "led_cyan", 0.03, seg=14), cyl(0.12, 0.08, (x, y, 0.08), "darkmetal", 0.02, seg=14)]
    node("zone_drone", d, None, (-4.9, 2.7, 0.04))

    h = []  # server rack, gateway mast and connected house
    h += [box((1.0, 0.85, 2.3), (1.15, 1.15, 1.17), "graphite", 0.05, 2)]
    for i in range(7):
        z = 0.38 + i * 0.28
        h += [box((0.84, 0.03, 0.22), (1.15, 0.715, z), "darkmetal", 0.01, 1), box((0.05, 0.02, 0.05), (0.84, 0.695, z), "led_cyan"), box((0.05, 0.02, 0.05), (0.93, 0.695, z), "led_orange" if i % 3 == 0 else "led_cyan"),
              *[box((0.05, 0.02, 0.12), (1.12 + k * 0.09, 0.695, z), "hole") for k in range(4)]]
    h += pump_skid((-0.75, -0.1, 0))
    h += [cyl(0.05, 2.7, (0.05, 1.45, 1.35), "steel", seg=12), *[cyl(0.02, 0.6, (0.05 + x, 1.45, 2.75), "darkmetal", seg=8) for x in (-0.16, 0, 0.16)], box((0.42, 0.14, 0.2), (0.05, 1.45, 2.42), "shell", 0.03, 2), cyl(0.05, 0.08, (0.05, 1.45, 3.08), "led_orange", 0.02, seg=12)]
    h += [box((0.5, 0.36, 0.3), (0.9, -1.2, 0.17), "shell", 0.04, 2), cyl(0.05, 0.9, (0.9, -1.2, 0.7), "steel", seg=10), lathe([(0, 0.1), (0.16, 0.08), (0.2, 0), (0, 0)], "shell", (0.9, -1.2, 1.14), seg=20), box((0.1, 0.02, 0.05), (0.9, -1.39, 0.2), "led_cyan")]
    node("zone_iot", h, None, (4.9, 2.7, 0.04))

    b = [box((3.5, 1.35, 0.1), (0, 0.75, 1.05), "shell", 0.03, 2), *[box((0.1, 1.2, 1.0), (x, 0.75, 0.52), "graphite", 0.02, 1) for x in (-1.6, 1.6)], box((3.2, 0.06, 0.4), (0, 1.3, 0.7), "graphite", 0.02, 1),
         box((3.5, 0.08, 1.15), (0, 1.4, 1.65), "graphite", 0.02, 1), box((3.3, 0.35, 0.05), (0, 1.22, 2.05), "steel", 0.01, 1), box((3.3, 0.05, 0.04), (0, 1.05, 2.0), "led_cyan")]
    b += [box((1.15, 0.5, 0.75), (-0.95, 0.95, 1.48), "graphite", 0.05, 2), box((0.68, 0.02, 0.5), (-1.12, 0.69, 1.52), "screen", 0.01, 1), *[cyl(0.05, 0.05, (-0.62 + 0.13 * (i % 2), 0.69, 1.68 - 0.13 * (i // 2)), "steel", 0.01, (90, 0, 0), 14) for i in range(6)]]
    b += [cyl(0.07, 0.04, (0.95, 0.95, 1.12), "darkmetal", 0.01, seg=20), tube([(1.45, 1.1, 1.1), (1.45, 1.1, 1.7), (1.2, 0.9, 1.95), (0.9, 0.75, 1.8)], 0.03, "steel"), lathe([(0.06, 0.1), (0.16, 0), (0.14, 0), (0.05, 0.08)], "orange", (0.9, 0.75, 1.72), seg=20)]
    for i, m in enumerate(("steelblue", "steelblue", "graphite", "yellow", "steelblue", "graphite", "steelblue", "yellow")):
        b.append(box((0.32, 0.26, 0.24), (-1.4 + i * 0.4, 1.22, 2.2), m, 0.03, 1))
    node("zone_sensors", b, None, (-4.9, -2.75, 0.04))
    node("bench_sensor", scale(hcsr04(), 0.13), None, (-4.1, -2.3, 1.16))
    node("bench_board", scale(uno(0, False), 0.13), None, (-5.1, -2.45, 1.15))
    node("sensor_mast", [cyl(0.34, 0.06, (0, 0, 0.04), "darkmetal", 0.02, seg=28), cyl(0.045, 1.25, (0, 0, 0.65), "steel", seg=12),
                         cyl(0.24, 0.34, (0, 0, 1.42), "graphite", 0.05, seg=32), ring(0.245, 0.22, 0.08, (0, 0, 1.44), "led_cyan", 0.01, seg=32), cyl(0.2, 0.06, (0, 0, 1.62), "shell", 0.02, seg=28)], None, (-6.2, -4.0, 0.04))

    c = [box((6.0, 0.9, 0.14), (0, 0, 0.72), "darkmetal", 0.03, 1), box((5.86, 0.74, 0.03), (0, 0, 0.8), "rubber", 0.01, 1), *[box((6.1, 0.07, 0.2), (0, s * 0.47, 0.74), "shell", 0.02, 2) for s in (-1, 1)],
         *[cyl(0.1, 0.84, (s * 2.98, 0, 0.72), "steel", 0.02, (90, 0, 0), 20) for s in (-1, 1)], *[box((0.09, 0.09, 0.66), (x, y, 0.35), "steel", 0.01, 1) for x in (-2.6, 0, 2.6) for y in (-0.4, 0.4)]]
    c += [*[box((0.11, 0.11, 1.7), (x, s * 0.75, 0.87), "shell", 0.02, 1) for x in (-0.95,) for s in (-1, 1)], box((0.3, 1.75, 0.24), (-0.95, 0, 1.76), "graphite", 0.04, 2), box((0.06, 1.1, 0.04), (-0.95, 0, 1.63), "led_orange"), box((0.24, 0.3, 0.22), (-0.95, -0.3, 1.98), "orange", 0.03, 2)]
    c += [box((0.6, 0.34, 1.15), (2.2, 1.15, 0.6), "graphite", 0.04, 2), box((0.42, 0.02, 0.28), (2.2, 0.975, 0.92), "screen", 0.01, 1), cyl(0.045, 0.3, (2.2, 1.15, 1.32), "led_orange", 0.01, seg=12)]
    node("zone_automation", c, None, (3.7, -3.2, 0.04))
    node("crate", carton(0.5, 0.5, 0.42), None, (0, 0, 0))


def single(name, parts_fn):
    return lambda: node(name, parts_fn())


def servo():
    body, horn = mg995()
    root = node("body", body)
    node("horn", horn, root, (1.0, 0, 3.86))


def motor():
    root = node("body", scale(n20(), 1.0))
    # Separate output gear so the shaft can turn.
    node("rotor", [gear(0.62, 20, 0.22, "steel", 0.15, (0, 0, 0), (0, 90, 0), bevel=0.012, spokes=5), ring(0.27, 0.15, 0.34, (0, 0, 0), "steel", 0.02, (0, 90, 0), 24)], root, (0.78, 0, 0))


MODELS = {
    "robot-arm": build_arm, "esp32": single("board", esp32), "arduino-uno": single("board", uno), "gear-motor": motor, "servo": servo,
    "ultrasonic": single("sensor", hcsr04), "bldc": bldc, "drone": drone, "rover": rover, "components": parts, "lab": lab, "factory": factory, "outdoor": outdoor,
}

# Root nodes the site places one by one. See bake_surface.
LOOSE = {"factory": "*", "outdoor": "*", "components": "*", "lab": {"crate"}}

if __name__ == "__main__":
    out = os.path.abspath(sys.argv[1])
    os.makedirs(out, exist_ok=True)
    for name in sys.argv[2:] or MODELS:
        reset()
        MODELS[name]()
        tris = sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == "MESH" for p in o.data.polygons)
        path = os.path.join(out, f"{name}.glb")
        export(path, LOOSE.get(name, ()))
        print(f"MODEL {name}: {tris} tris, {os.path.getsize(path) // 1024} KB, {len(bpy.data.objects)} nodes")
