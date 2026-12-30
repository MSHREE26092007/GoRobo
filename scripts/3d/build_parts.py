"""Renders the 3D picture and the turning clip of every type of part into public/images/parts.

    python build_parts.py OUT [--preview] [name ...]

One picture (webp) and one clip (mp4) per name in DRAWINGS in lib/product-picture.ts. They show the
type of part, not one exact product, so each one is marked "3D PICTURE". All geometry is original
work. Units are centimetres, +Z is up and the camera looks along +Y. Needs bpy, pillow and ffmpeg.
"""
import math
import os
import random
import subprocess
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
from bpy_extras.object_utils import world_to_camera_view  # noqa: E402
from mathutils import Vector  # noqa: E402
from PIL import Image, ImageDraw  # noqa: E402
import build_models as M  # noqa: E402
import build_textures as T  # noqa: E402
from build_models import ic, pin_row, smd, usb_shell  # noqa: E402
from build_moments import aim, light  # noqa: E402
from lib_mesh import *  # noqa: E402,F403
from lib_mesh import MATS  # noqa: E402

MATS.update({
    "pcb_green": ((0.01, 0.14, 0.06), 0.1, 0.45), "alu": ((0.5, 0.52, 0.55), 1.0, 0.34), "nylon": ((0.6, 0.6, 0.58), 0.0, 0.4), "steel": ((0.46, 0.48, 0.51), 1.0, 0.25),
    "ceramic": ((0.62, 0.62, 0.6), 0.0, 0.3), "lens": ((0.01, 0.01, 0.035), 0.0, 0.03), "film": ((0.62, 0.34, 0.07), 0.0, 0.25),
    "green": ((0.01, 0.3, 0.09), 0.0, 0.45), "window": ((0.16, 0.0, 0.004), 0.0, 0.08), "dome": ((0.66, 0.66, 0.65), 0.0, 0.28),
    "backdrop": ((0.8, 0.82, 0.84), 0.0, 0.7), "silk": ((0.75, 0.78, 0.8), 0.0, 0.5), "yellowwire": ((0.8, 0.55, 0.02), 0.0, 0.45),
})
PCB = {"blue": ((12, 66, 140), (26, 92, 172), "pcb_blue"), "black": ((18, 21, 26), (38, 45, 54), "pcb_black"),
       "red": ((126, 16, 18), (160, 34, 34), "pcb_red"), "green": ((12, 84, 48), (28, 116, 72), "pcb_green")}
TOP = 0.16  # thickness of a circuit board
TMP = tempfile.mkdtemp()
X, Y = (0, 90, 0), (90, 0, 0)  # lay a cylinder along X, or point it at the camera


def picture(name, im, rough=0.42, glow=0.0):
    """A material that shows an image, for decal()."""
    path = im if isinstance(im, str) else os.path.join(TMP, f"{name}.png")
    if not isinstance(im, str):
        im.save(path)
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    t = m.node_tree.nodes.new("ShaderNodeTexImage")
    t.image = bpy.data.images.load(path)
    uv = m.node_tree.nodes.new("ShaderNodeUVMap")
    uv.uv_map = "UVMap"
    m.node_tree.links.new(uv.outputs[0], t.inputs[0])
    m.node_tree.links.new(t.outputs[0], p.inputs["Base Color"])
    p.inputs["Roughness"].default_value = rough
    if glow:
        m.node_tree.links.new(t.outputs[0], p.inputs["Emission Color"])
        p.inputs["Emission Strength"].default_value = glow
    return name


def pcb(w, h, colour="blue", seed=1, text=(), inset=0.25, hole=0.15, pads=(), frames=(), r=0.12):
    base, trace, edge = PCB[colour]
    b = T.Board(w, h, min(220, 1300 / max(w, h)), base, trace, seed)
    b.pour(round(w * h / 2) + 2)
    b.traces(round(w * h * 2.6))
    for x, y, n in pads:
        b.pads(x + w / 2, y + h / 2, n)
    for x, y, s, size, *rot in text:
        b.text(x + w / 2, y + h / 2, s, size, *rot)
    for x, y, a, c in frames:
        b.frame(x + w / 2, y + h / 2, a, c)
    name = picture(f"board{seed}", b.im)
    holes = [circle_pts(hole, 16, (x, y)) for x in (-w / 2 + inset, w / 2 - inset) for y in (-h / 2 + inset, h / 2 - inset)] if inset else []
    o = rrect_pts(w, h, r)
    return [plate(o, TOP, edge, holes, 0.008, 1, (0, 0, TOP / 2)), decal(o, name, TOP + 0.002, holes=holes)]


def wire(points, colour="red", r=0.07):
    return tube(points, r, colour, 8, 8)


def ball(r, loc, material="steel", squash=1.0):
    return lathe([(r * math.sin(math.pi * i / 14), -r * squash * math.cos(math.pi * i / 14)) for i in range(15)], material, loc, seg=28)


def hexa(r, h, loc, material="steel", rot=(0, 0, 0)):
    return cyl(r, h, loc, material, 0.05, rot, 6)


def thread(r, h, z, material="steel", pitch=0.14):
    return [cyl(r * 0.93, h, (0, 0, z + h / 2), material, seg=28)] + [
        lathe([(r * 0.9, 0), (r, pitch / 2), (r * 0.9, pitch)], material, (0, 0, z + i * pitch), seg=28) for i in range(int(h / pitch))]


def pot(x, y, colour="blue"):
    """Small trimmer with its brass screw."""
    return [box((0.68, 0.68, 0.5), (x, y, TOP + 0.25), colour, 0.03, 1), cyl(0.17, 0.06, (x, y, TOP + 0.52), "brass", 0.01, seg=16), box((0.26, 0.05, 0.01), (x, y, TOP + 0.552), "hole")]


def jst(x, y, n=4, rot=0):
    w = 0.2 * n + 0.25
    return move([box((w, 0.5, 0.45), (0, 0, 0.23), "nylon", 0.03, 1), box((w - 0.14, 0.02, 0.28), (0, -0.25, 0.24), "hole")], (x, y, TOP), (0, 0, rot))


def pins(n, x, y):
    return pin_row(n, 0.254, (x, y, 0), 0.55)


def mesh_cap(r, h, at):
    """Steel can with a woven mesh in its lid."""
    parts = [lathe([(r, 0), (r, h - 0.05), (r - 0.05, h), (r - 0.17, h), (r - 0.19, h - 0.04), (0, h - 0.04)], "steel", seg=40), cyl(r - 0.2, 0.01, (0, 0, h - 0.03), "hole", seg=32)]
    q, n = r - 0.2, 6
    for i in range(-n, n + 1):
        d = i * q / (n + 0.5)
        half = math.sqrt(max(q * q - d * d, 0))
        parts += [box((half * 2, 0.03, 0.02), (0, d, h), "darkmetal"), box((0.03, half * 2, 0.02), (d, 0, h + 0.01), "darkmetal")]
    return move(parts, at)


def rubber_antenna(length, loc, rot=(0, 0, 0), hinge=True):
    parts = [*thread(0.42, 0.7, 0, "gold"), cyl(0.5, 0.5, (0, 0, 0.95), "gold", 0.04, seg=24)]
    body = [cyl(0.5, 0.9, (0, 0, 1.6), "plastic", 0.06), lathe([(0, 0), (0.5, 0), (0.53, 0.3), (0.44, length * 0.6), (0.36, length - 0.3), (0.2, length), (0, length + 0.03)], "plastic", (0, 0, 2.0), (0, 24 if hinge else 0, 0))]
    if hinge:
        body.append(cyl(0.45, 1.05, (0, 0, 2.1), "plastic", 0.08, Y))
    return move(parts + body, loc, rot)


def screen(name, w, h, draw, glow=1.2):
    im = Image.new("RGB", (round(w * 90), round(h * 90)), (4, 18, 34))
    draw(ImageDraw.Draw(im), im.width, im.height)
    return picture(name, im, 0.12, glow)


# ── The parts ────────────────────────────────────────────────────────────────

def actuator():
    return [box((3.0, 3.2, 6.2), (-1.2, 0, 2.2), "graphite", 0.35, 4), cyl(1.25, 13, (6.6, 0, 3.6), "alu", 0.08, X), cyl(1.36, 0.7, (12.9, 0, 3.6), "graphite", 0.08, X),
            cyl(0.68, 5, (15.2, 0, 3.6), "steel", 0.03, X), ring(0.95, 0.42, 0.9, (18.2, 0, 3.6), "steel", 0.06, Y), ring(0.95, 0.42, 1.2, (-3.2, 0, 3.6), "steel", 0.06, Y),
            cyl(1.5, 7.5, (4.1, 0, 0.6), "darkmetal", 0.2, X), cyl(1.52, 0.5, (6.6, 0, 0.6), "steel", 0.05, X), box((9, 0.7, 0.6), (6, 0, 2.2), "graphite", 0.1),
            *[cyl(0.2, 0.1, (x, -1.62, z), "steel", 0.03, Y, 12) for x in (-2.2, -0.2) for z in (0, 4.6)],
            wire([(-1.5, 1.2, 0), (-3.5, 1.5, -0.4), (-6, 0, -0.6), (-8, 1, -0.6)], "red", 0.16), wire([(-1.5, 0.8, 0), (-3.5, 0.9, -0.4), (-6, -0.7, -0.6), (-8, 0.2, -0.6)], "chip", 0.16)]


def antenna():
    return [*rubber_antenna(9, (0, 0, 0)), *rubber_antenna(7, (3.2, -2.6, 0.5), (0, 90, 28), False),
            wire([(-0.6, -2.4, 0.12), (-2.6, -2.8, 0.12), (-4.2, -1.2, 0.12), (-3.2, 0.8, 0.12), (-1.6, 0.6, 0.12), (-1.4, -1.0, 0.12), (-3.0, -1.6, 0.12)], "chip", 0.1),
            *move(thread(0.4, 0.7, 0, "gold"), (-0.7, -2.4, 0.4), X), cyl(0.2, 0.12, (-3.0, -1.6, 0.14), "gold", 0.02)]


def battery():
    return M.battery() + [wire([(3.7, 1, 0.4), (5, 1.2, 0.3), (6, 0, 0.12), (7.6, 0.4, 0.12)], "red", 0.12), wire([(3.7, -1, 0.4), (5, -0.8, 0.3), (6, -0.9, 0.12), (7.6, -0.5, 0.12)], "chip", 0.12)]


def race(ro, ri, h):
    rb = (ro - ri) * 0.2
    m = (ro + ri) / 2
    return [ring(ro, m + rb * 0.75, h, (0, 0, 0), "steel", 0.05, seg=64), ring(m - rb * 0.75, ri, h, (0, 0, 0), "steel", 0.05, seg=64), ring(m + rb * 0.9, m - rb * 0.9, h * 0.25, (0, 0, 0), "brass", 0.02, seg=48),
            *[ball(rb * 1.05, (m * math.cos(math.tau * i / 11), m * math.sin(math.tau * i / 11), 0)) for i in range(11)]]


def bearing():
    return move(race(2.6, 1.2, 1.1), (0, 0, 0.55)) + move(race(1.7, 0.7, 0.9), (2.7, 1.9, 1.7), (78, 0, -24)) + move(
        [ring(1.0, 0.5, 2.6, (0, 0, 0), "steel", 0.06, seg=48), *[ring(1.01, 0.9, 0.09, (0, 0, z), "darkmetal", seg=48) for z in (-0.9, 0.9)]], (-2.6, 2.4, 1.0), (90, 0, 40))


def bracket():
    face = [circle_pts(1.15, 32, (0, 0.4))] + [circle_pts(0.2, 14, (1.75 * math.cos(a), 0.4 + 1.75 * math.sin(a))) for a in [math.pi / 4 + math.pi / 2 * i for i in range(4)]]
    slots = [rrect_pts(0.45, 1.5, 0.22, 6, (x, 0.3)) for x in (-1.9, 0, 1.9)]
    side = [(0, 0), (3.6, 0), (0.35, 3.8), (0, 3.8)]
    return [plate(rrect_pts(5.6, 5.6, 0.35), 0.3, "alu", face, 0.03, 2, (0, 0, 2.8), Y), plate(rrect_pts(5.6, 4.2, 0.3), 0.3, "alu", slots, 0.03, 2, (0, -2.0, 0.15)),
            *[plate(side, 0.28, "alu", (), 0.03, 2, (x, 0, 0.2), (90, 0, -90)) for x in (-2.65, 2.65)],
            *[cyl(0.36, 0.3, (x, -4.9, 0.36), "darkmetal", 0.05, (90, 0, 20 * x), 20) for x in (-1.2, 0.6)], *[cyl(0.18, 1.4, (x, -5.7, 0.3), "steel", 0.02, (90, 0, 20 * x), 14) for x in (-1.5, 0.75)]]


def breadboard():
    w, h, k = 8.3, 5.5, 130
    im = Image.new("RGB", (round(w * k), round(h * k)), (236, 236, 230))
    d = ImageDraw.Draw(im)
    dot = lambda x, y: d.rounded_rectangle((x * k - 8, y * k - 8, x * k + 8, y * k + 8), 2, fill=(26, 26, 28))  # noqa: E731
    for i in range(30):
        x = 0.47 + i * 0.254
        for j in range(5):
            dot(x, 1.27 + j * 0.254)
            dot(x, 3.21 + j * 0.254)
        if i % 5 == 0:
            for y in (1.05, 4.45):
                d.text((x * k, y * k), str(i + 1), (120, 120, 120), T.font(15), anchor="mm")
        if i % 6 != 5:
            for y in (0.35, 0.6, 4.9, 5.15):
                dot(x, y)
    for y, c in ((0.17, (40, 80, 200)), (0.8, (205, 40, 40)), (4.7, (40, 80, 200)), (5.34, (205, 40, 40))):
        d.line((0.4 * k, y * k, 7.9 * k, y * k), c, 4)
    d.rectangle((0, 2.6 * k, w * k, 2.9 * k), fill=(196, 196, 190))
    picture("bread", im)
    parts = [box((w, h, 0.85), (0, 0, 0.43), "nylon", 0.05, 2), decal(rrect_pts(w - 0.06, h - 0.06, 0.05), "bread", 0.86)]
    for x0, y0, x1, y1, c in ((-3.2, 1.0, 0.4, 0.6, "red"), (-1.4, -1.0, 2.0, -0.6, "green"), (1.2, 2.2, 3.0, 0.9, "yellowwire"), (-2.5, -2.2, -0.6, -0.9, "blue")):
        parts.append(wire([(x0, y0, 0.8), (x0, y0, 1.7), ((x0 + x1) / 2, (y0 + y1) / 2, 2.2), (x1, y1, 1.7), (x1, y1, 0.8)], c, 0.08))
    return parts


def cable():
    parts = []
    for i, c in enumerate(("brown", "red", "orange", "yellowwire", "green", "blue", "nylon", "chip")):
        y = (i - 3.5) * 0.27
        parts += [wire([(-5.4, y, 0.14), (-3.6, y, 0.14), (-2.2, y + 1.1, 0.5 + 0.1 * (i % 3)), (0, y * 1.3, 1.1 + 0.12 * (i % 4)), (2.2, y - 1.1, 0.5 + 0.1 * (i % 2)), (3.6, y, 0.14), (5.4, y, 0.14)], c, 0.085),
                  box((1.4, 0.25, 0.25), (-6.0, y, 0.14), "plastic", 0.02, 1), box((1.4, 0.25, 0.25), (6.0, y, 0.14), "plastic", 0.02, 1), box((0.7, 0.064, 0.064), (7.0, y, 0.14), "gold")]
    return parts


def camera():
    return [box((2.1, 1.9, 2.1), (0, 0, 1.35), "plastic", 0.12, 3), cyl(0.92, 0.9, (0, -1.3, 1.35), "darkmetal", 0.05, Y, 40), *[ring(0.96, 0.88, 0.07, (0, -1.15 - i * 0.13, 1.35), "graphite", 0.01, Y, 40) for i in range(5)],
            ring(0.94, 0.66, 0.12, (0, -1.78, 1.35), "graphite", 0.03, Y, 40), lathe([(0.68, 0), (0.6, 0.14), (0.4, 0.26), (0.2, 0.31), (0, 0.32)], "lens", (0, -1.66, 1.35), Y, 36),
            *[plate(rrect_pts(1.5, 2.6, 0.2), 0.14, "orange", [circle_pts(0.18, 14, (0, 0.2))], 0.02, 2, (x, 0, 1.3), (90, 0, 90)) for x in (-1.25, 1.25)], box((2.6, 1.5, 0.14), (0, 0, 0.07), "orange", 0.03),
            *[cyl(0.26, 0.14, (s * 1.38, 0, 1.5), "darkmetal", 0.04, X, 6) for s in (-1, 1)], box((1.4, 0.3, 0.5), (0, 1.05, 0.9), "nylon", 0.04),
            *[wire([(x, 1.1, 0.9), (x, 1.9, 0.8), (x * 1.5 + 0.8, 2.8, 0.1), (x + 2.6, 3.0, 0.1)], c, 0.07) for x, c in ((-0.3, "red"), (0, "chip"), (0.3, "yellowwire"))]]


def chip():
    M.parts()
    at = {"ic": ((0, 0, 0), 20), "capacitor": ((-1.35, 1.0, 0), 0), "resistor": ((1.3, -1.1, 0.02), 34), "led": ((1.5, 0.9, 0.12), 0), "inductor": ((-1.5, -0.8, 0), 12)}
    for name in ("gear", "gear_brass"):
        ob = bpy.data.objects[name]
        bpy.data.objects.remove(ob["mesh"])
        bpy.data.objects.remove(ob)
    for name, (loc, turn) in at.items():
        ob = bpy.data.objects[name]
        ob.location, ob.rotation_euler = loc, (0, 0, math.radians(turn))
        bpy.context.view_layer.update()
        ob.location.z -= min((ob["mesh"].matrix_world @ v.co).z for v in ob["mesh"].data.vertices)
    return None


def climate():
    return [*pcb(2.1, 4.1, "blue", 11, [(0, -1.55, "+  OUT  -", 0.16)], 0.22, 0.1), box((1.6, 2.6, 0.8), (0, 0.45, TOP + 0.42), "nylon", 0.09, 3),
            *[box((0.2, 0.3, 0.05), (-0.48 + i * 0.32, -0.42 + j * 0.44, TOP + 0.81), "hole") for i in range(4) for j in range(5)],
            *smd(random.Random(3), 5, (-0.8, -1.4, 0.8, -1.0), [], TOP), *pins(3, 0, -1.9)]


def computer():
    parts = pcb(8.5, 5.6, "green", 12, [(-1.0, -1.2, "SINGLE BOARD COMPUTER", 0.2), (-2.2, 1.95, "GPIO", 0.18)], 0.35, 0.15, r=0.3)
    parts += [box((1.55, 1.55, 0.2), (-1.4, 0.3, TOP + 0.1), "steel", 0.03, 2), *ic(1.3, 1.0, 0.12, (0.6, 0.4, TOP)), *ic(0.7, 0.7, 0.1, (1.4, -1.0, TOP), 8, 0, True), box((1.5, 1.1, 0.2), (-3.2, 0.9, TOP + 0.12), "steel", 0.04)]
    for y in (1.75, -0.1):  # double USB sockets
        parts += [box((1.7, 1.4, 1.6), (3.6, y, TOP + 0.8), "steel", 0.03), *[box((0.04, 1.15, 0.5), (4.46, y, TOP + z), "hole") for z in (0.42, 1.18)], *[box((0.06, 0.95, 0.14), (4.46, y, TOP + z), "blue") for z in (0.5, 1.26)]]
    parts += [box((2.1, 1.55, 1.35), (3.4, -1.9, TOP + 0.68), "steel", 0.03), box((0.04, 1.2, 0.95), (4.46, -1.9, TOP + 0.62), "hole"),
              *usb_shell(0.9, 0.7, 0.32, (-3.1, -2.6, TOP), 90), *[p for x in (-1.6, -0.1) for p in usb_shell(0.75, 0.75, 0.32, (x, -2.55, TOP), 90)], cyl(0.32, 0.9, (1.4, -2.6, TOP + 0.35), "chip", 0.02, Y)]
    parts.append(box((5.1, 0.51, 0.25), (-0.9, 2.4, TOP + 0.13), "plastic", 0.01, 1))
    parts += [box((0.064, 0.064, 0.85), (-3.33 + i * 0.254, 2.4 + s * 0.127, TOP + 0.42), "gold") for i in range(20) for s in (-1, 1)]
    return parts + smd(random.Random(5), 46, (-3.8, -2.0, 2.4, 2.0), [(-2.3, -0.6, -0.5, 1.2), (-0.1, -0.2, 1.3, 1.0), (1.0, -1.5, 1.8, -0.5), (-4, 0.2, -2.4, 1.5), (-3, -1.4, 1.2, -1.0)], TOP)


def cooling():
    barb = lambda y: move([cyl(0.32, 1.9, (0, 0, 0.9), "brass", seg=24), *[lathe([(0.32, 0), (0.44, 0.02), (0.32, 0.34)], "brass", (0, 0, 0.7 + i * 0.36), seg=24) for i in range(3)], hexa(0.55, 0.4, (0, 0, 0.3), "brass")], (4, y, 0.7), X)  # noqa: E731
    return [box((8, 5, 1.3), (0, 0, 0.65), "alu", 0.08, 3), *[box((6.6, 0.06, 0.03), (-0.2, -1.8 + i * 0.4, 1.3), "darkmetal") for i in range(10)], *barb(-1.2), *barb(1.2),
            *[cyl(0.24, 0.12, (x, y, 1.33), "steel", 0.03, seg=20) for x in (-3.6, 3.6) for y in (-2.1, 2.1)], *[hexa(0.12, 0.02, (x, y, 1.395), "hole") for x in (-3.6, 3.6) for y in (-2.1, 2.1)]]


def coupling():
    one = lambda: [ring(1.25, 0.42, 1.0, (0, 0, z), "alu", 0.05, seg=48) for z in (0.5, 3.1)] + [ring(1.25, 0.6, 0.2, (0, 0, 1.12 + i * 0.27), "alu", 0.03, seg=48) for i in range(6)] + [cyl(0.95, 1.8, (0, 0, 1.8), "darkmetal", seg=32)] + [  # noqa: E731
        q for z in (0.5, 3.1) for q in (cyl(0.2, 0.1, (0, -1.22, z), "darkmetal", 0.02, Y, 16), hexa(0.1, 0.02, (0, -1.28, z), "hole", Y))]
    return one() + move(one(), (4.6, 0.6, 1.25), (0, -90, 20))


def display():
    def lcd(d, w, h):
        d.rectangle((0, 0, w, h), fill=(18, 60, 190))
        for r, line in enumerate(("GoRoBo", "TEMP 25.0 C")):
            for i in range(16):
                x, y = 20 + i * (w - 40) / 16, 18 + r * (h - 24) / 2
                d.rectangle((x, y, x + (w - 40) / 16 - 5, y + (h - 44) / 2), fill=(26, 74, 206))
                if i < len(line):
                    d.text((x + (w - 40) / 32 - 2, y + (h - 44) / 4), line[i], (225, 238, 255), T.font(34), anchor="mm")
    screen("lcd", 6.2, 1.5, lcd, 0.9)
    return [*pcb(8.0, 3.6, "blue", 13, [(-2.4, -1.6, "LCD 16x2", 0.14)], 0.25, 0.15), box((7.1, 2.5, 0.75), (0, -0.05, TOP + 0.38), "chip", 0.05, 2), decal(rrect_pts(6.2, 1.5, 0.05), "lcd", TOP + 0.757),
            *pins(16, -1.3, 1.6), *[box((0.3, 0.1, 0.06), (x, y, TOP + 0.78), "darkmetal") for x in (-2.5, 0, 2.5) for y in (-1.2, 1.1)]]


def drone_motor():
    return M.bldc_stator() + M.bldc_bell()


def encoder():
    body = [cyl(1.95, 3.2, (0, 0, 1.6), "graphite", 0.12, seg=56), cyl(1.95, 0.7, (0, 0, 3.5), "alu", 0.06, seg=56), cyl(1.05, 0.5, (0, 0, 4.1), "steel", 0.04, seg=40), cyl(0.32, 1.8, (0, 0, 5.1), "steel", 0.04, seg=28), box((0.7, 0.2, 1.2), (0, 0.32, 5.4), "steel"),
            *[q for i in range(3) for a in [math.radians(30 + 120 * i)] for q in (cyl(0.2, 0.04, (1.5 * math.cos(a), 1.5 * math.sin(a), 3.86), "hole", seg=16), ring(0.26, 0.2, 0.04, (1.5 * math.cos(a), 1.5 * math.sin(a), 3.86), "steel", seg=20))],
            ring(1.97, 1.9, 1.3, (0, 0, 1.6), "silk", seg=56)]
    return move(body, (0, 0, 1.95), Y) + [cyl(0.42, 0.9, (2.1, -0.9, 1.95), "plastic", 0.06, X), wire([(2.3, -0.9, 1.95), (3.4, -0.9, 1.9), (4.2, 0.4, 0.4), (4.0, 2.2, 0.2), (5.6, 3.0, 0.2)], "chip", 0.24)]


def esc():
    parts = pcb(4.8, 2.5, "black", 14, [(0, 1.08, "BRUSHLESS ESC", 0.14)], 0)
    parts += [q for i in range(3) for y in (-0.62, 0.42) for q in ic(0.72, 0.62, 0.14, (0.5 + i * 0.78 - 0.2, y, TOP), 4)] + ic(0.62, 0.62, 0.1, (-0.75, 0.3, TOP), 7, 0, True)
    parts += [cyl(0.42, 1.6, (-1.75, 0.2, TOP + 0.42), "chip", 0.05, Y, 28), cyl(0.36, 0.02, (-1.75, -0.61, TOP + 0.42), "steel", rot=Y, seg=28)]
    for y, c in ((-0.75, "red"), (0.75, "chip")):
        parts.append(wire([(-2.0, y, 0.3), (-2.7, y, 0.32), (-3.3, y * 1.2, 0.2), (-4.0, y * 0.9, 0.2)], c, 0.2))
    parts += [box((1.2, 1.6, 0.8), (-4.4, 0, 0.4), "yellow", 0.12, 3)]
    for y in (-0.8, 0, 0.8):
        parts += [wire([(2.2, y, 0.3), (2.7, y, 0.3), (3.2, y * 1.3, 0.2), (3.8, y * 1.4, 0.2)], "chip", 0.17), cyl(0.19, 0.95, (4.2, y * 1.4, 0.2), "gold", 0.03, X, 18)]
    parts += [wire([(-0.8, 1.0, 0.3), (-1.0, 1.8, 0.3), (-2.2, 2.4, 0.1), (-3.8 + i * 0.1, 2.3 + i * 0.16, 0.1)], c, 0.06) for i, c in enumerate(("brown", "red", "orange"))] + [box((1.0, 0.76, 0.26), (-4.2, 2.45, 0.14), "plastic", 0.03, 1)]
    return parts + smd(random.Random(8), 16, (-1.2, -1.1, 2.2, 1.0), [(0, -1.05, 2.4, 0.8), (-1.2, -0.1, -0.3, 0.7)], TOP)


def fingerprint():
    im = Image.new("RGB", (420, 320), (2, 26, 40))
    d = ImageDraw.Draw(im)
    for i in range(17):  # ridges
        r = 9 + i * 9
        pts = [(210 + r * 0.78 * math.cos(a) * (1 + 0.05 * math.sin(3 * a + i)), 170 + r * 1.02 * math.sin(a) * (1 + 0.05 * math.cos(2 * a + i * 0.7))) for a in [math.tau * k / 60 for k in range(3 + i % 5, 58 - i % 4)]]
        d.line(pts, fill=(60, 215, 235), width=4, joint="curve")
    picture("finger", im, 0.08, 1.0)
    return [box((5.6, 2.3, 1.5), (0, 0, 0.75), "plastic", 0.12, 3), box((2.6, 1.9, 0.7), (1.2, 0, 1.75), "plastic", 0.12, 3), decal(rrect_pts(2.1, 1.5, 0.1), "finger", 2.112, loc=(1.2, 0, 0)), ring(0.16, 0.08, 0.1, (-2.3, 0, 1.5), "steel"),
            cyl(0.14, 0.06, (-0.9, 0.6, 1.51), "led_cyan"), *[wire([(-2.7, -0.4 + i * 0.16, 0.5), (-3.7, -0.4 + i * 0.16, 0.4), (-4.6, 0.6 + i * 0.16, 0.1), (-6.0, 0.4 + i * 0.16, 0.1)], c, 0.065) for i, c in enumerate(("red", "chip", "yellowwire", "green", "blue"))]]


def flight_controller():
    parts = pcb(3.8, 3.8, "black", 15, [(0.0, -1.0, "FLIGHT CONTROLLER", 0.13), (0, 1.02, "FRONT", 0.13)], 0.36, 0.21, [(-1.5, -0.9, 1), (-1.5, 0.9, 1)], r=0.4)
    parts += ic(0.75, 0.75, 0.1, (0, 0, TOP), 9, 45, True) + ic(0.35, 0.35, 0.09, (0.95, 0.55, TOP), 4, 0, True) + ic(0.5, 0.36, 0.12, (-0.95, -0.55, TOP), 4) + usb_shell(0.78, 0.6, 0.3, (-1.72, 0.25, TOP)) + jst(0, -1.62, 6) + jst(1.62, 0, 5, 90) + jst(0.3, 1.62, 4, 180)
    for x in (-1.54, 1.54):
        for y in (-1.54, 1.54):
            parts += [ring(0.33, 0.13, 0.42, (x, y, TOP / 2), "orange", 0.06, seg=24)]
    return parts + smd(random.Random(6), 26, (-1.3, -1.3, 1.3, 1.3), [(-0.7, -0.7, 0.7, 0.7), (0.7, 0.3, 1.2, 0.8), (-1.3, -0.9, -0.6, -0.2), (-0.8, -1.2, 0.8, -0.85)], TOP)


def flow():
    return [cyl(1.0, 6.4, (0, 0, 1.5), "plastic", 0.05, X), *[ring(1.1, 0.9, 0.12, (s * (2.0 + i * 0.2), 0, 1.5), "plastic", 0.05, X, 36) for s in (-1, 1) for i in range(6)], *[cyl(0.72, 0.02, (s * 3.21, 0, 1.5), "hole", rot=X) for s in (-1, 1)],
            box((3.3, 3.5, 2.7), (0, 0, 1.45), "plastic", 0.3, 3), cyl(1.45, 0.3, (0, 0, 2.9), "graphite", 0.08, seg=40), *[q for x in (-1.3, 1.3) for y in (-1.4, 1.4) for q in (cyl(0.22, 0.12, (x, y, 2.84), "steel", 0.03, seg=18), box((0.3, 0.05, 0.02), (x, y, 2.905), "hole", rot=(0, 0, 40)))],
            plate([(-0.8, 0.16), (0.2, 0.16), (0.2, 0.42), (0.85, 0), (0.2, -0.42), (0.2, -0.16), (-0.8, -0.16)], 0.04, "silk", loc=(0, 0, 3.07)),
            *[wire([(0.2 + i * 0.16, 1.7, 1.2), (0.2 + i * 0.16, 2.7, 1.0), (1.2, 3.6 + i * 0.16, 0.1), (3.6, 3.4 + i * 0.16, 0.1)], c, 0.07) for i, c in enumerate(("red", "chip", "yellowwire"))]]


def force():
    def strip(head, w):
        o = [circle_pts(1.25, 40, (0, 0)), rrect_pts(0.75, 5, 0.1, 5, (0, -3.4))] if head == "round" else [rrect_pts(w, 3.4, 0.2), rrect_pts(0.75, 4, 0.1, 5, (0, -3.4))]
        inner = circle_pts(0.95, 40) if head == "round" else rrect_pts(w - 0.5, 2.9, 0.15)
        return [plate(o[0], 0.05, "film", (), 0.01, 1, (0, 0, 0.03)), plate(o[1], 0.045, "film", (), 0.01, 1, (0, 0, 0.03)), plate(inner, 0.05, "chip", loc=(0, 0, 0.05)),
                *[box((0.12, 4.4, 0.02), (x, -3.2, 0.06), "steel") for x in (-0.18, 0.18)], box((0.7, 0.6, 0.3), (0, -6.0 if head == "round" else -5.4, 0.15), "plastic", 0.03, 1), *[box((0.064, 0.7, 0.064), (x, -6.6 if head == "round" else -6.0, 0.15), "gold") for x in (-0.13, 0.13)]]
    return move(strip("round", 0), (-1.7, 1.8, 0), (0, 0, -8)) + move(strip("square", 3.2), (2.2, 1.6, 0), (0, 0, 10))


def gas():
    return [*pcb(2.1, 4.2, "blue", 16, [(0, -1.72, "VCC GND DO AO", 0.12), (0, 2.0, "GAS SENSOR", 0.12)], 0.2, 0.1), cyl(0.98, 0.35, (0, 0.85, TOP + 0.18), "brown", 0.04, seg=40), *mesh_cap(0.94, 1.15, (0, 0.85, TOP + 0.3)),
            *pot(-0.5, -0.85), *ic(0.5, 0.4, 0.14, (0.5, -0.85, TOP), 4), box((0.16, 0.09, 0.07), (0.8, -0.35, TOP + 0.03), "led_orange"), *smd(random.Random(2), 6, (-0.9, -1.6, 0.9, -1.25), [], TOP), *pins(4, 0, -1.95)]


def gears():
    return [gear(2.7, 34, 0.8, "nylon", 0.4, (0, 0, 0.4), bevel=0.03, spokes=6), ring(0.8, 0.4, 1.3, (0, 0, 0.65), "nylon", 0.05), gear(1.3, 16, 0.9, "red", 0.3, (3.7, 0.9, 0.45), (0, 0, 8), bevel=0.03), ring(0.6, 0.3, 1.4, (3.7, 0.9, 0.7), "red", 0.05),
            gear(1.0, 12, 0.7, "yellow", 0.25, (-2.9, 2.3, 0.35), bevel=0.03), gear(1.7, 22, 0.6, "nylon", 0.3, (1.5, 3.4, 1.72), (80, 0, -12), bevel=0.03, spokes=5), cyl(0.28, 6, (1.5, 3.4, 1.72), "steel", 0.04, (80, 0, -12), 24)]


def goggles():
    return [box((16.5, 8, 9), (0, 0, 4.6), "plastic", 1.7, 6), box((14.5, 1.0, 6.6), (0, -3.9, 4.8), "graphite", 0.45, 4), box((9, 0.1, 1.0), (0, -4.42, 6.3), "glass", 0.04), *[cyl(0.75, 0.3, (x, -4.35, 4.0), "darkmetal", 0.06, Y, 36) for x in (-4.2, 4.2)], *[lathe([(0.5, 0), (0.35, 0.12), (0, 0.18)], "lens", (x, -4.5, 4.0), Y, 28) for x in (-4.2, 4.2)],
            box((15, 2, 8), (0, 4.4, 4.6), "rubber", 0.9, 4), *[box((0.8, 0.1, 0.16), (-1.6 + i * 1.1, -4.42, 3.0), "hole", 0.03) for i in range(4)],
            *[tube([(s * 8.1, 1, 5), (s * 9.4, 4, 5.2), (s * 7.5, 11, 5.6), (0, 14, 5.8)], 0.55, "rubber") for s in (-1, 1)], *move(rubber_antenna(6, (0, 0, 0), hinge=False), (-5.5, 0.5, 8.7)), *move(rubber_antenna(6, (0, 0, 0), hinge=False), (5.5, 0.5, 8.7))]


def gps():
    return [*pcb(2.9, 4.4, "blue", 17, [(0, -1.95, "GPS / GNSS", 0.15)], 0.22, 0.1), box((2.5, 2.5, 0.42), (0, 0.7, TOP + 0.22), "tan", 0.03, 2), box((2.1, 2.1, 0.03), (0, 0.7, TOP + 0.44), "steel", 0.01, 1), cyl(0.12, 0.05, (0.35, 0.95, TOP + 0.47), "silk", 0.02),
            box((1.6, 1.0, 0.24), (-0.3, -1.15, TOP + 0.13), "steel", 0.04, 2), box((0.35, 0.22, 0.16), (0.9, -1.0, TOP + 0.08), "gold", 0.02, 1), box((0.14, 0.08, 0.06), (0.9, -1.4, TOP + 0.03), "led_cyan"), *jst(0.55, -1.9, 4),
            *[wire([(0.25 + i * 0.2, -2.1, 0.4), (0.25 + i * 0.2, -2.8, 0.3), (1.4, -3.3 + i * 0.16, 0.08), (3.4, -2.6 + i * 0.16, 0.08)], c, 0.06) for i, c in enumerate(("red", "chip", "yellowwire", "green"))]]


def hall():
    half = [(0.24 * math.cos(math.radians(a)), 0.24 * math.sin(math.radians(a))) for a in range(-25, 206, 11)]
    return [*pcb(1.6, 3.4, "black", 18, [(0, -1.1, "HALL", 0.18)], 0.2, 0.1), plate(half, 0.5, "chip", (), 0.02, 1, (0, 1.9, 0.42), (90, 0, 0)), *[box((0.05, 0.6, 0.05), (x, 1.5, 0.42), "steel") for x in (-0.13, 0, 0.13)],
            *pot(0, 0.75), *ic(0.5, 0.4, 0.14, (0.1, -0.1, TOP), 4), box((0.16, 0.09, 0.07), (-0.5, -0.55, TOP + 0.03), "led_cyan"), box((0.16, 0.09, 0.07), (0.5, -0.55, TOP + 0.03), "led_orange"), *pins(3, 0, -1.55),
            *[cyl(0.62, 0.26, (2.0, 1.4, 0.14 + i * 0.27), "steel", 0.04, seg=40) for i in range(4)], cyl(0.62, 0.26, (2.3, -0.3, 0.14), "steel", 0.04, seg=40)]


def heart():
    parts = pcb(3.8, 2.9, "red", 19, [(0, 1.15, "HEART RATE MONITOR", 0.16), (-0.9, -1.0, "OUTPUT", 0.13)], 0.22, 0.12)
    parts += ic(0.6, 0.6, 0.1, (-0.2, 0.2, TOP), 6, 0, True) + pins(6, -0.8, -1.3) + [box((1.3, 0.75, 0.6), (1.4, 0.2, TOP + 0.3), "plastic", 0.05), ring(0.3, 0.18, 0.12, (2.1, 0.2, TOP + 0.3), "steel", 0.02, X, 24), box((0.16, 0.09, 0.07), (-1.3, 0.6, TOP + 0.03), "led_orange")]
    parts += smd(random.Random(7), 16, (-1.6, -0.9, 0.7, 0.9), [(-0.7, -0.3, 0.3, 0.7)], TOP) + [cyl(0.24, 1.2, (2.9, 0.2, TOP + 0.3), "chip", 0.05, X)]
    for i, (c, x, y) in enumerate((("red", 3.4, 3.4), ("yellow", 6.2, 1.6), ("green", 5.6, -2.0))):
        parts += [wire([(3.4, 0.2, 0.44), (4.2, 0.2 + 0.1 * i, 0.3), ((4 + x) / 2, (0.6 + y) / 2, 0.12), (x, y, 0.3)], c if c != "yellow" else "yellowwire", 0.09), cyl(1.15, 0.1, (x, y, 0.06), "nylon", 0.03, seg=40), cyl(0.5, 0.3, (x, y, 0.25), c, 0.08, seg=28), cyl(0.2, 0.1, (x, y, 0.43), "steel", 0.04, seg=20)]
    return parts


def level():
    return move([cyl(0.42, 13, (0, 0, 6.5), "steel", 0.05), ball(1.9, (0, 0, 3.6), "steel", 0.85), ring(1.93, 1.86, 0.08, (0, 0, 3.6), "darkmetal", 0.01, seg=40), *[ring(0.62, 0.42, 0.3, (0, 0, z), "steel", 0.04) for z in (0.9, 6.2)], hexa(1.45, 0.9, (0, 0, 13.2)), *thread(0.95, 1.5, 13.7), cyl(0.5, 0.5, (0, 0, 15.3), "plastic", 0.08),
                 wire([(-0.15, 0, 15.4), (-0.2, 0, 17), (-1.6, 0.4, 18.2), (-3.6, 0, 17.4)], "red", 0.12), wire([(0.15, 0, 15.4), (0.2, 0, 17.2), (-1.2, 0.6, 18.7), (-3.4, 0.5, 18.2)], "chip", 0.12)], (0, 0, 2.2), (0, 62, 0))


def lidar():
    return [plate(rrect_pts(7.6, 7.6, 1.6), 1.6, "plastic", (), 0.2, 3, (0, 0, 0.9)), cyl(3.3, 0.4, (0, 0, 1.9), "darkmetal", 0.05, seg=64), ring(3.42, 3.2, 0.12, (0, 0, 2.15), "orange", 0.03, seg=64), cyl(3.35, 2.3, (0, 0, 3.4), "plastic", 0.25, seg=72), cyl(2.3, 0.1, (0, 0, 4.57), "graphite", 0.04, seg=56),
            *[q for x in (-1.05, 1.05) for q in (cyl(0.86, 0.5, (x, -3.1, 3.4), "graphite", 0.05, Y, 40), ring(0.78, 0.6, 0.1, (x, -3.36, 3.4), "darkmetal", 0.02, Y, 40), lathe([(0.62, 0), (0.45, 0.12), (0, 0.2)], "lens" if x < 0 else "window", (x, -3.32, 3.4), Y, 32))],
            *[cyl(0.24, 0.1, (x, y, 1.72), "steel", 0.03, seg=18) for x in (-3.2, 3.2) for y in (-3.2, 3.2)], *[wire([(3.6, 1 + i * 0.2, 0.6), (4.8, 1 + i * 0.2, 0.5), (5.6, 2.4 + i * 0.2, 0.15), (7.4, 2.6 + i * 0.2, 0.15)], c, 0.09) for i, c in enumerate(("red", "chip", "green", "yellowwire"))]]


def light_curtain():
    one = lambda: [box((2.6, 2.8, 17), (0, 0, 9.5), "yellow", 0.18, 3), box((1.6, 0.1, 15.4), (0, -1.4, 9.5), "window", 0.03), *[box((2.8, 3.0, 1.2), (0, 0, z), "plastic", 0.2, 3) for z in (0.6, 18.4)], *[box((0.12, 0.06, 16.4), (x, -1.41, 9.5), "graphite") for x in (-0.95, 0.95)],  # noqa: E731
                   *[cyl(0.28, 0.05, (0, -1.44, 2.6 + i * 1.15), "lens", rot=Y, seg=20) for i in range(13)], box((0.3, 0.08, 0.16), (0, -1.55, 18.4), "led_cyan"), wire([(0, 1.2, 0.5), (0.4, 2.8, 0.4), (2.4, 4.0, 0.25), (5, 3.4, 0.25)], "chip", 0.25)]
    return one() + move(one(), (8, 0, 0))


def loadcell():
    o = rrect_pts(8, 1.3, 0.05)
    body = plate(o, 1.27, "alu", [circle_pts(0.44, 28, (x, 0)) for x in (-0.62, 0.62)], 0.03, 2, (0, 0, 0.75), Y)
    return [body, box((0.9, 1.29, 0.16), (0, 0, 0.75), "hole"), box((2.8, 1.05, 0.16), (0, 0, 1.42), "nylon", 0.07, 3), *[q for x in (-3.5, -2.5, 2.5, 3.5) for q in (cyl(0.2, 0.01, (x, 0, 1.402), "hole", seg=20), ring(0.27, 0.2, 0.02, (x, 0, 1.4), "steel", seg=24))],
            *[wire([(1.2, 0.2 - i * 0.14, 1.42), (2.0, 0.9 - i * 0.05, 1.5), (3.2, 1.7 + i * 0.16, 0.2), (5.0, 1.6 + i * 0.16, 0.08), (7.0, 2.4 + i * 0.16, 0.08)], c, 0.06) for i, c in enumerate(("red", "chip", "nylon", "green"))]]


def meter():
    def scope(d, w, h):
        for i in range(1, 10):
            d.line((i * w / 10, 0, i * w / 10, h), (22, 56, 76), 2)
        for i in range(1, 8):
            d.line((0, i * h / 8, w, i * h / 8), (22, 56, 76), 2)
        d.line([(x, h * 0.36 - math.sin(x / w * math.tau * 3) * h * 0.22) for x in range(w)], (255, 214, 40), 7)
        d.line([(x, h * 0.78 - (h * 0.1 if int(x / w * 6) % 2 else -h * 0.1)) for x in range(w)], (50, 220, 240), 7)
    screen("scope", 7.2, 5.0, scope, 1.0)
    parts = [box((16, 6, 9.4), (0, 0, 5.2), "shell", 0.5, 4), box((15, 0.2, 8.4), (0, -3.0, 5.2), "graphite", 0.08), box((7.9, 0.2, 5.7), (-2.9, -3.1, 5.9), "chip", 0.08), decal(rrect_pts(7.2, 5.0, 0.1), "scope", 0, loc=(-2.9, -3.21, 5.9), rot=Y), *[box((1.6, 2, 0.6), (x, 0, 0.3), "rubber", 0.15) for x in (-6, 6)]]
    for x in (2.6, 4.6, 6.4):
        parts += [cyl(0.72, 0.9, (x, -3.5, 7.8), "darkmetal", 0.12, Y, 28), box((0.08, 0.04, 0.5), (x, -3.97, 8.1), "silk")]
    parts += [box((0.95, 0.3, 0.42), (2.4 + i * 1.35, -3.2, 5.9 - j * 0.8), m, 0.08) for j, row in enumerate((("shell", "shell", "shell", "led_orange"), ("shell",) * 4, ("yellow", "led_cyan", "shell", "shell"))) for i, m in enumerate(row)]
    for x in (-5.4, -2.9, 3.2, 5.6):
        parts += [cyl(0.62, 0.3, (x, -3.2, 2.1), "steel", 0.05, Y), ring(0.52, 0.36, 1.0, (x, -3.7, 2.1), "steel", 0.04, Y, 28), cyl(0.12, 0.7, (x, -3.6, 2.1), "gold", 0.02, Y, 12), *[cyl(0.1, 0.3, (x + s * 0.6, -3.8, 2.1), "steel", 0.03, X, 10) for s in (-1, 1)]]
    return parts


def module():
    parts = [*pcb(3.2, 2.3, "blue", 20, [(-0.95, -0.72, "WIRELESS", 0.12)], 0), box((2.5, 1.75, 0.09), (0.25, 0.05, TOP + 0.05), "pcb_black", 0.01, 1), box((1.55, 1.5, 0.22), (-0.1, 0.05, TOP + 0.2), "steel", 0.045, 3)]
    for i in range(5):  # antenna on the board
        y = -0.62 + i * 0.32
        parts += [box((0.42, 0.055, 0.012), (1.12, y, TOP + 0.1), "gold")] + ([box((0.055, 0.32, 0.012), (1.32 if i % 2 == 0 else 0.92, y + 0.16, TOP + 0.1), "gold")] if i < 4 else [])
    return parts + smd(random.Random(4), 7, (-1.5, -0.6, -1.1, 0.9), [], TOP) + [q for y in (-1.02, 1.02) for q in pins(8, 0, y)] + [box((0.14, 0.08, 0.06), (-1.35, 0.95, TOP + 0.03), "led_cyan")]


def motion():
    parts = pcb(2.6, 2.1, "blue", 21, [(0.82, 0.55, "X", 0.16), (0.5, 0.85, "Y", 0.16), (-0.7, 0.82, "GYRO + ACCEL", 0.1)], 0.22, 0.12)
    parts += ic(0.52, 0.52, 0.11, (0, 0.1, TOP), 6, 0, True) + ic(0.32, 0.18, 0.12, (-0.85, 0.2, TOP), 3) + [box((0.62, 0.035, 0.006), (0.5, 0.42, TOP + 0.004), "silk"), box((0.035, 0.62, 0.006), (0.3, 0.62, TOP + 0.004), "silk"), box((0.14, 0.08, 0.06), (0.95, 0.0, TOP + 0.03), "led_orange")]
    return parts + smd(random.Random(9), 12, (-1.1, -0.5, 1.1, 0.7), [(-0.45, -0.35, 0.45, 0.55), (-1.1, 0.0, -0.6, 0.4), (0.2, 0.3, 1.2, 0.9)], TOP) + pins(8, 0, -0.85)


def optical():
    facet = []
    for i, (r, z) in enumerate(((1.15, 0), (1.14, 0.35), (1.02, 0.7), (0.78, 1.0), (0.42, 1.2))):
        facet.append((r, z))
    parts = [*pcb(3.4, 2.6, "green", 22, [], 0.22, 0.12), box((2.4, 2.4, 0.25), (0, 0, TOP + 0.13), "dome", 0.04, 2), lathe(facet + [(0, 1.27)], "dome", (0, 0, TOP + 0.25), seg=18)]
    for k, (r, z) in enumerate(facet[1:]):  # the lens is divided into fields
        parts.append(lathe([(r + 0.012, z - 0.02), (r + 0.012, z + 0.02), (r - 0.03, z + 0.02), (r - 0.03, z - 0.02), (r + 0.012, z - 0.02)], "silk", (0, 0, TOP + 0.25), seg=18))
    for i in range(9):
        parts.append(tube([(r * 1.004 * math.cos(math.tau * i / 9), r * 1.004 * math.sin(math.tau * i / 9), TOP + 0.25 + z) for r, z in facet], 0.013, "silk", 6, 3))
    return parts + [cyl(0.2, 0.5, (x, -1.12, TOP + 0.2), "orange", 0.03, seg=20) for x in (1.45, -1.45)] + [cyl(0.2, 0.6, (1.45, 0.75, TOP + 0.3), "chip", 0.03, seg=20)] + pins(3, 0, -1.4) + ic(0.4, 0.3, 0.12, (-1.45, 0.5, TOP), 4)


def peltier():
    parts = [box((4, 4, 0.12), (0, 0, z), "ceramic", 0.02, 2) for z in (0.06, 0.46)] + [box((0.24, 0.24, 0.28), (-1.75 + i * 0.44, -1.75 + j * 0.44, 0.26), "darkmetal" if (i + j) % 2 else "steel") for i in range(9) for j in range(9) if i in (0, 8) or j in (0, 8)]
    parts += [box((3.2, 3.2, 0.26), (0, 0, 0.26), "darkmetal")] + [wire([(1.8, s * 1.75, 0.26), (2.8, s * 1.9, 0.26), (4.2, s * 1.0, 0.12), (6.6, s * 1.5, 0.12)], c, 0.12) for s, c in ((1, "red"), (-1, "chip"))]
    return parts


def position():
    return [box((13, 1.8, 1.8), (0, 0, 1.3), "alu", 0.12, 3), *[box((13.02, 0.03, 0.18), (0, s * 0.9, 1.3), "darkmetal") for s in (-1, 1)], *[box((13.02, 0.18, 0.02), (0, y, 2.2), "darkmetal") for y in (-0.35, 0.35)], *[box((0.7, 2.1, 2.1), (x, 0, 1.3), "plastic", 0.12, 3) for x in (-6.6, 6.6)],
            cyl(0.3, 6, (9.4, 0, 1.3), "steel", 0.03, X), ring(0.55, 0.26, 0.5, (12.7, 0, 1.3), "steel", 0.04, Y), cyl(0.7, 1.3, (-7.5, 0, 1.3), "plastic", 0.1, X), wire([(-8, 0, 1.3), (-9.4, 0, 1.1), (-10.6, 1.4, 0.3), (-9, 3.2, 0.25), (-6, 3.4, 0.25)], "chip", 0.26),
            *[q for x in (-3.6, 3.6) for q in (box((1.6, 3.6, 0.3), (x, 0, 0.25), "steel", 0.05), *[hexa(0.28, 0.25, (x, y, 0.5), "darkmetal") for y in (-1.4, 1.4)])]]


def pressure():
    return [*thread(0.65, 1.3, 0), hexa(1.45, 0.95, (0, 0, 1.75)), cyl(1.2, 2.9, (0, 0, 3.65), "steel", 0.1, seg=48), ring(1.215, 1.1, 1.5, (0, 0, 3.6), "silk", 0.02, seg=48), *[box((0.9, 0.02, 0.09), (0, -1.225, 3.2 + i * 0.26), "chip") for i in range(4)], cyl(0.95, 0.5, (0, 0, 5.3), "plastic", 0.06, seg=40),
            box((1.7, 1.9, 1.9), (0, 0, 6.4), "plastic", 0.15, 3), cyl(0.2, 0.1, (0, 0, 7.4), "steel", 0.03, seg=18), cyl(0.55, 1.2, (1.3, 0, 6.3), "plastic", 0.08, X, 8), wire([(1.8, 0, 6.3), (3.2, 0, 6.2), (3.9, 0.4, 3.4), (3.2, 1.6, 0.4), (5.4, 2.4, 0.25)], "chip", 0.26)]


def printer():
    return [box((23, 21, 2.4), (0, 0, 1.6), "graphite", 0.3, 3), *[box((1.7, 1.7, 24), (x, 2, 14.4), "darkmetal", 0.15, 2) for x in (-10.4, 10.4)], box((22.5, 1.7, 1.7), (0, 2, 26.6), "darkmetal", 0.15, 2), box((22.6, 1.5, 1.5), (0, 0.4, 14.5), "alu", 0.12, 2), *[box((2.8, 2.6, 3.4), (x, 0.6, 14.5), "graphite", 0.3) for x in (-10.4, 10.4)],
            *[cyl(0.32, 23, (x, 3.6, 14.4), "steel", seg=16) for x in (-9.0, 9.0)], box((16.5, 16.5, 0.5), (0, -1, 4.4), "alu", 0.08), box((16, 16, 0.12), (0, -1, 4.72), "graphite", 0.03), box((3, 18, 0.8), (0, -1, 3.4), "alu", 0.08),
            box((3.6, 3.0, 4.4), (1.2, -0.9, 14.0), "graphite", 0.35, 3), cyl(1.3, 0.3, (1.2, -2.5, 14.4), "plastic", 0.05, Y), ring(1.36, 1.2, 0.36, (1.2, -2.5, 14.4), "orange", 0.03, Y), cyl(0.5, 1.4, (1.2, -0.9, 11.3), "steel", 0.05), cyl(0.36, 0.7, (1.2, -0.9, 10.4), "brass", 0.03, r2=0.36), cyl(0.12, 0.5, (1.2, -0.9, 9.85), "brass", r2=0.3),
            *move([gear(3.2, 22, 3.6, "orange", 0.9, (0, 0, 1.8), bevel=0.05, spokes=5)], (1.2, -0.9, 4.8)), *move([ring(3.7, 1.2, 0.3, (0, 0, z), "plastic", 0.05, seg=48) for z in (-1.4, 1.4)] + [ring(3.1, 1.2, 2.6, (0, 0, 0), "orange", 0.1, seg=48)], (-3.5, 2.4, 30.8), Y), box((4.6, 0.5, 2.6), (6.6, -10.6, 2.4), "plastic", 0.15, rot=(-20, 0, 0)), box((3.2, 0.1, 1.8), (6.0, -10.93, 2.5), "screen", rot=(-20, 0, 0))]


def propellers():
    return move(M.propeller(6.4, 1.6, 0, "plastic", 3, 0.6), (0, 0, 0.6), (0, 0, 20)) + [cyl(0.25, 0.34, (0, 0, 0.6), "hole", seg=20), cyl(0.26, 0.34, (5, 7.5, 1.6), "hole", rot=(24, 0, 0), seg=20)] + move(M.propeller(6.4, 1.6, 0, "orange", 3, 0.6), (5, 7.5, 1.6), (24, 0, 55))


def pump():
    barb = lambda y: move([cyl(0.3, 1.9, (0, 0, 0.95), "plastic"), *[lathe([(0.3, 0), (0.42, 0.02), (0.3, 0.34)], "plastic", (0, 0, 0.7 + i * 0.36), seg=24) for i in range(3)]], (4.2, y, 1.9), X)  # noqa: E731
    return [cyl(1.4, 4.4, (-2.4, 0, 1.6), "steel", 0.15, X, 48), cyl(1.25, 0.3, (-4.7, 0, 1.6), "plastic", 0.05, X, 40), box((2.0, 3.1, 3.1), (0.6, 0, 1.6), "plastic", 0.3, 4), cyl(1.6, 1.3, (2.2, 0, 1.6), "plastic", 0.12, X, 40), cyl(1.68, 0.5, (3.1, 0, 1.6), "graphite", 0.08, X, 40), box((1.2, 2.6, 1.6), (3.7, 0, 1.8), "plastic", 0.2, 3), *barb(-0.75), *barb(0.75),
            *[cyl(0.2, 0.2, (1.64, y, z), "steel", 0.04, X, 14) for y in (-1.25, 1.25) for z in (0.35, 2.85)], box((3.6, 3.4, 0.2), (-1.8, 0, 0.1), "steel", 0.04), wire([(-4.8, 0.5, 1.8), (-6, 0.6, 1.6), (-7, 1.6, 0.14), (-5.2, 3.2, 0.14)], "red", 0.13), wire([(-4.8, -0.5, 1.8), (-6.2, -0.5, 1.6), (-7.6, 1.2, 0.14), (-5.6, 3.6, 0.14)], "chip", 0.13)]


def radar():
    parts = pcb(3.8, 4.6, "black", 23, [(0, -0.35, "mmWave RADAR", 0.15)], 0.22, 0.12)
    for i in range(4):
        x = -1.2 + i * 0.8
        parts += [box((0.42, 0.34, 0.02), (x, 0.55 + j * 0.5, TOP + 0.01), "gold") for j in range(3)] + [box((0.05, 1.5, 0.016), (x, 0.95, TOP + 0.008), "gold")]
    parts += [box((2.45, 0.05, 0.016), (0, 0.2, TOP + 0.008), "gold")] + ic(0.95, 0.95, 0.1, (0, -1.05, TOP), 10, 0, True) + jst(1.1, -1.95, 4) + pins(5, -0.8, -2.1)
    return parts + smd(random.Random(12), 22, (-1.6, -1.8, 1.6, -0.5), [(-0.65, -1.7, 0.65, -0.5), (0.5, -2.3, 1.9, -1.6)], TOP)


def radio():
    return [box((5.4, 3.3, 1.0), (0, 0, 0.6), "graphite", 0.12, 3), *[box((4.2, 0.12, 0.5), (0.2, -1.3 + i * 0.29, 1.3), "graphite", 0.02, 1) for i in range(10)], box((0.05, 2.2, 0.5), (-2.72, 0, 0.6), "hole"), *move(rubber_antenna(5, (0, 0, 0)), (2.6, 0, 0.6), X), box((0.3, 0.12, 0.08), (2.0, -1.66, 0.8), "led_cyan"),
            *[wire([(-2.7, -0.8 + i * 0.27, 0.6), (-3.3, -0.8 + i * 0.27, 0.5), (-3.8, -0.5 + i * 0.22, 0.1), (-4.8, -0.3 + i * 0.22, 0.1)], c, 0.08) for i, c in enumerate(("red", "chip", "yellowwire", "nylon", "green", "blue"))], *[cyl(0.18, 0.06, (x, y, 1.12), "steel", 0.02, seg=16) for x in (-2.4, 2.45) for y in (-1.4, 1.4)]]


def router():
    ant = lambda: [cyl(0.5, 1.2, (0, 0, 0.5), "nylon", 0.08), box((1.3, 0.55, 12), (0, 0, 7), "nylon", 0.25, 4, taper=0.8)]  # noqa: E731
    return [box((19, 12, 2.8), (0, 0, 1.7), "nylon", 0.9, 5), box((17.6, 0.1, 0.7), (0, -6.0, 1.6), "chip", 0.04), *[box((0.4, 0.06, 0.16), (-3.4 + i * 1.1, -6.07, 1.6), "led_cyan" if i != 4 else "led_orange") for i in range(6)], *[box((5.2, 0.24, 0.05), (s * 4.4, -2.4 + i * 0.75, 3.1), "darkmetal", 0.02) for s in (-1, 1) for i in range(8)],
            *move(ant(), (-8, 5.8, 1.8), (0, -14, 0)), *move(ant(), (-2.8, 5.8, 1.8), (0, -5, 0)), *move(ant(), (2.8, 5.8, 1.8), (0, 5, 0)), *move(ant(), (8, 5.8, 1.8), (0, 14, 0))]


def scanner():
    head = [box((6.4, 10.5, 4.0), (0, 0, 0), "graphite", 1.1, 5), box((5.4, 0.3, 2.7), (0, -5.15, -0.1), "plastic", 0.25, 3), box((4.7, 0.12, 2.0), (0, -5.32, -0.1), "window", 0.1), box((3.4, 6.5, 0.4), (0, 0.6, 1.95), "yellow", 0.18, 3), box((0.8, 0.4, 0.08), (0, -2.4, 2.17), "led_cyan")]
    return move(head, (0, 0, 13), (12, 0, 0)) + [box((3.6, 4.0, 11), (0, 2.4, 6.4), "graphite", 1.1, 5, (-10, 0, 0)), box((1.8, 1.0, 2.8), (0, -0.1, 9.6), "yellow", 0.4, 4, (-8, 0, 0)), box((4.4, 5.6, 1.4), (0, 3.4, 0.9), "plastic", 0.5, 4), wire([(0, 5.8, 0.9), (0.4, 8, 0.6), (3, 9.6, 0.4), (7, 8, 0.4)], "chip", 0.35)]


def smart_switch():
    return [box((8.8, 4.0, 2.3), (0, 0, 1.2), "nylon", 0.35, 4), *[box((1.7, 3.7, 0.12), (s * 3.45, 0, 2.38), "shell", 0.05) for s in (-1, 1)], cyl(0.62, 0.16, (0, 0, 2.4), "nylon", 0.06, seg=36), ring(0.76, 0.64, 0.05, (0, 0, 2.36), "darkmetal", 0.01, seg=40), cyl(0.12, 0.06, (0, 1.05, 2.36), "led_cyan"), *[cyl(0.2, 0.06, (s * 3.9, y, 2.45), "steel", 0.02, seg=16) for s in (-1, 1) for y in (-1.4, 1.4)],
            *[wire([(s * 4.2, y, 1.1), (s * 4.9, y, 1.0), (s * 5.5, y * 1.3, 0.25), (s * 6.4, y * 1.1, 0.22)], c, 0.2) for s in (-1, 1) for y, c in ((-0.7, "blue"), (0.7, "brown"))], *[cyl(0.1, 0.7, (s * 6.7, y * 1.1, 0.22), "copper", 0.02, X, 12) for s in (-1, 1) for y in (-0.7, 0.7)]]


def solenoid():
    return [box((5.4, 3.0, 0.25), (0, 0, 0.13), "steel", 0.05), *[box((0.25, 3.0, 2.9), (x, 0, 1.45), "steel", 0.05) for x in (-2.6, 2.6)], cyl(1.32, 4.7, (0, 0, 1.6), "copper", 0.05, X, 48), *[ring(1.42, 0.5, 0.18, (x, 0, 1.6), "nylon", 0.03, X, 40) for x in (-2.35, 2.35)], cyl(1.35, 2.8, (0, 0, 1.6), "yellow", 0.03, X, 48),
            cyl(0.55, 4.6, (4.6, 0, 1.6), "steel", 0.06, X, 32), cyl(0.85, 0.3, (6.8, 0, 1.6), "steel", 0.05, X, 32), tube([(2.85 + 3.7 * i / 96, 0.72 * math.cos(math.tau * i / 12), 1.6 + 0.72 * math.sin(math.tau * i / 12)) for i in range(97)], 0.06, "steel", 8, 2), cyl(0.32, 0.9, (-3.1, 0, 1.6), "steel", 0.1, X),
            wire([(-2.2, 1.1, 0.6), (-3, 1.8, 0.4), (-4.4, 2.2, 0.12), (-6, 1.6, 0.12)], "red", 0.1), wire([(-2.2, 1.3, 0.5), (-2.8, 2.3, 0.3), (-4.4, 2.8, 0.12), (-6, 2.3, 0.12)], "chip", 0.1)]


def tools():
    def driver(c, tip):
        grip = lathe([(0, 0), (0.9, 0.1), (1.25, 0.6), (1.3, 3.4), (1.1, 6.2), (0.8, 7.2), (0.95, 8.2), (0.9, 8.8), (0, 8.9)], c, seg=12)
        return [grip, ring(1.32, 1.1, 2.6, (0, 0, 2.6), "plastic", 0.08, seg=12), cyl(0.34, 9, (0, 0, 13.2), "steel", 0.03, seg=20), box((0.8 if tip else 0.4, 0.16 if tip else 0.4, 1.4), (0, 0, 18.1), "darkmetal", 0.04)]
    spanner = [(-7, -0.8), (5.2, -0.8), (6.2, -1.9), (8.6, -2.1), (9.6, -1.2), (7.8, -0.75), (7.4, 0), (7.8, 0.75), (9.6, 1.2), (8.6, 2.1), (6.2, 1.9), (5.2, 0.8), (-7, 0.8), (-8.4, 1.9), (-10.2, 1.7), (-11, 0), (-10.2, -1.7), (-8.4, -1.9)]
    return move(driver("red", True), (-9, -3.2, 1.3), (0, 90, 8)) + move(driver("yellow", False), (-8, 0.6, 1.2), (0, 90, 14)) + [plate(spanner, 0.8, "steel", [circle_pts(0.95, 6, (-9.4, 0))], 0.08, 2, (1.5, 7.2, 0.45), (0, 0, 10))]


def vibration():
    return [*pcb(1.9, 4.0, "blue", 24, [(0, -1.35, "DO GND VCC", 0.12)], 0.2, 0.1), cyl(0.36, 1.25, (0, 1.15, TOP + 0.42), "chip", 0.05, X, 28), *[cyl(0.37, 0.14, (s * 0.55, 1.15, TOP + 0.42), "steel", 0.02, X, 28) for s in (-1, 1)], *pot(0.15, 0.1, "blue"), *ic(0.5, 0.4, 0.14, (-0.1, -0.75, TOP), 4),
            box((0.16, 0.09, 0.07), (0.6, -0.55, TOP + 0.03), "led_cyan"), box((0.16, 0.09, 0.07), (0.6, -0.85, TOP + 0.03), "led_orange"), *smd(random.Random(14), 5, (-0.8, -1.1, -0.45, 1.0), [], TOP), *pins(3, 0, -1.8),
            *move([hexa(1.05, 0.7, (0, 0, 0.35)), cyl(0.85, 1.9, (0, 0, 1.6), "steel", 0.1, seg=40), ring(0.87, 0.8, 0.8, (0, 0, 1.6), "silk", 0.01, seg=40), cyl(0.4, 0.6, (0, 0, 2.8), "gold", 0.04)], (2.9, 1.0, 0)), wire([(2.9, 1.0, 3.0), (2.9, 1.1, 4.0), (4.2, 1.8, 3.4), (4.8, 2.6, 0.4), (3.6, 3.6, 0.15)], "chip", 0.16)]


#          builder, turn at rest (degrees), camera height above the table (degrees)
PARTS = {
    "actuator": (actuator, 44, 26), "antenna": (antenna, -18, 24), "arm": (M.build_arm, 35, 16), "battery": (battery, 32, 36), "bearing": (bearing, -12, 40), "board": (M.esp32, 26, 44), "bracket": (bracket, -30, 26),
    "breadboard": (breadboard, 24, 44), "cable": (cable, 48, 36), "camera": (camera, -28, 18), "chassis": (M.rover, 32, 24), "chip": (chip, 14, 38), "climate": (climate, 40, 40), "computer": (computer, -38, 40), "cooling": (cooling, 26, 36),
    "coupling": (coupling, -20, 28), "display": (display, 18, 46), "drone": (M.drone, 24, 30), "drone-motor": (drone_motor, -24, 28), "encoder": (encoder, 34, 24), "esc": (esc, 46, 42), "fingerprint": (fingerprint, 36, 40), "flight-controller": (flight_controller, 28, 46),
    "flow": (flow, 28, 32), "force": (force, 20, 52), "gas": (gas, 38, 38), "gear": (gears, -14, 36), "goggles": (goggles, -26, 18), "gps": (gps, 34, 42), "hall": (hall, 32, 40), "heart": (heart, 30, 44), "level": (level, 44, 20), "lidar": (lidar, -24, 28),
    "light-curtain": (light_curtain, -24, 14), "loadcell": (loadcell, 44, 34), "meter": (meter, -20, 18), "module": (module, 28, 44), "motion": (motion, 24, 46), "motor": (M.n20, 32, 28), "optical": (optical, 26, 36), "peltier": (peltier, 34, 36), "position": (position, 50, 28),
    "pressure": (pressure, -22, 20), "printer": (printer, -28, 18), "propeller": (propellers, 10, 42), "pump": (pump, 30, 28), "radar": (radar, 28, 46), "radio": (radio, 44, 28), "router": (router, 24, 26), "scanner": (scanner, -36, 18), "smart-switch": (smart_switch, 44, 36),
    "solenoid": (solenoid, 36, 28), "tools": (tools, 14, 42), "vibration": (vibration, 26, 36),
}
SWING, POSES, FPS = 26, 26, 18
STILL, CLIP = 640, 400


def stage(height, size, samples):
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.samples, s.cycles.use_denoising = samples, True
    s.cycles.use_adaptive_sampling, s.cycles.adaptive_threshold = True, 0.03
    s.cycles.max_bounces, s.cycles.diffuse_bounces, s.cycles.glossy_bounces = 5, 2, 3
    s.render.use_persistent_data = True
    s.render.threads_mode, s.render.threads = "FIXED", int(os.environ.get("THREADS", "4"))
    s.render.resolution_x = s.render.resolution_y = size
    s.render.image_settings.file_format, s.render.image_settings.color_mode = "PNG", "RGB"
    s.view_settings.view_transform, s.view_settings.look, s.view_settings.exposure = "AgX", "AgX - Medium High Contrast", 0.2
    s.world = bpy.data.worlds.new("w")
    s.world.use_nodes = True
    s.world.node_tree.nodes["Background"].inputs[0].default_value = (0.75, 0.85, 1, 1)
    s.world.node_tree.nodes["Background"].inputs[1].default_value = 0.35
    e = math.radians(height)
    cam = bpy.data.cameras.new("c")
    cam.angle = math.radians(20)
    o = bpy.data.objects.new("c", cam)
    bpy.context.collection.objects.link(o)
    o.location = (0, -9 * math.cos(e), 9 * math.sin(e) + 0.5)
    aim(o, (0, 0, 0.5))
    s.camera = o
    # A sweep of paper, the way small products are photographed.
    n = 24
    curve = [(-14, 0)] + [(5 + 4 * math.sin(math.pi / 2 * i / n), 4 - 4 * math.cos(math.pi / 2 * i / n)) for i in range(n + 1)] + [(9, 16)]
    bm = __import__("bmesh").new()
    rows = [[bm.verts.new((x, y, z)) for x in (-16, 16)] for y, z in curve]
    for a, b in zip(rows, rows[1:]):
        bm.faces.new((a[0], a[1], b[1], b[0]))
    me = bpy.data.meshes.new("paper")
    bm.to_mesh(me)
    me.materials.append(mat("backdrop"))
    me.shade_smooth()
    bpy.context.collection.objects.link(bpy.data.objects.new("paper", me))
    light((-3.2, -2.2, 4.6), (0, 0, 0.3), 2.4, 210, (1, 0.97, 0.93))
    light((4.2, -3.0, 2.6), (0, 0, 0.4), 2.2, 85, (0.86, 0.94, 1))
    light((1.5, 3.8, 3.6), (0, 0, 0.5), 2.0, 130, (1, 1, 1))
    return o


def build(name):
    maker, turn, height = PARTS[name]
    reset()
    for key, draw in (("esp32", T.esp32), ("uno", T.uno), ("sensor", T.sensor), ("driver", T.driver)):
        if not os.path.exists(f"{TMP}/pcb-{key}.webp"):
            draw(TMP)
        picture(f"tex_{key}", f"{TMP}/pcb-{key}.webp")
    made = maker()
    if isinstance(made, list):
        node("part", flat(made))
    root = bpy.data.objects.new("turntable", None)
    bpy.context.collection.objects.link(root)
    for ob in list(bpy.data.objects):
        if ob is not root and ob.parent is None:
            ob.parent = root
    bpy.context.view_layer.update()
    # The other models carry colours that only the site's own shader draws.
    pts = [root.matrix_world.inverted() @ ob.matrix_world @ v.co for ob in bpy.data.objects if ob.type == "MESH" for v in list(ob.data.vertices)[:: max(1, len(ob.data.vertices) // 1500)]]
    lo, hi = [min(p[i] for p in pts) for i in range(3)], [max(p[i] for p in pts) for i in range(3)]
    middle = Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]))
    for ob in root.children:
        ob.location -= middle
    pts = [p - middle for p in pts]
    return root, pts, turn, height


def fit(root, pts, cam, turn, swing):
    """Largest size at which the part stays in the picture through the whole swing."""
    k, scene = 1.6 / max(max(p[i] for p in pts) - min(p[i] for p in pts) for i in range(3)), bpy.context.scene
    for _ in range(4):
        box_ = [9, 9, -9, -9]
        for a in (turn - swing, turn, turn + swing):
            root.scale, root.rotation_euler = (k, k, k), (0, 0, math.radians(a))
            bpy.context.view_layer.update()
            for p in pts:
                q = world_to_camera_view(scene, cam, root.matrix_world @ p)
                box_ = [min(box_[0], q.x), min(box_[1], q.y), max(box_[2], q.x), max(box_[3], q.y)]
        cam.data.shift_x += (box_[0] + box_[2]) / 2 - 0.5
        cam.data.shift_y += (box_[1] + box_[3]) / 2 - 0.5
        k *= 0.86 / max(box_[2] - box_[0], box_[3] - box_[1])
    root.scale = (k, k, k)


def label(path):
    """Says in the picture itself that it is not a photo of the product."""
    im = Image.open(path).convert("RGB")
    s = im.width / 640
    ImageDraw.Draw(im).text((24 * s, im.height - 20 * s), "3D PICTURE", (112, 120, 128), T.font(round(21 * s)), anchor="ls")
    return im


def main():
    args = sys.argv[1:]
    preview = "--preview" in args
    out, *names = [a for a in args if a != "--preview"]
    os.makedirs(out, exist_ok=True)
    for name in names or PARTS:
        root, pts, turn, height = build(name)
        scene = bpy.context.scene
        cam = stage(height, 300 if preview else STILL, 14 if preview else 72)
        fit(root, pts, cam, turn, SWING)

        def shoot(angle, path):
            root.rotation_euler = (0, 0, math.radians(angle))
            scene.render.filepath = path
            bpy.ops.render.render(write_still=True)
            return label(path)

        shoot(turn, f"{TMP}/still.png").save(f"{out}/{name}.webp", quality=84, method=6)
        if preview:
            continue
        scene.render.resolution_x = scene.render.resolution_y = CLIP
        scene.cycles.samples = 16
        # The clip starts at rest, so it takes over from the picture without a jump.
        half = [turn + SWING * math.sin(-math.pi / 2 + math.pi * i / (POSES - 1)) for i in range(POSES)]
        for i, a in enumerate(half):
            shoot(a, f"{TMP}/r.png").save(f"{TMP}/pose{i:02d}.png")
        order = list(range(POSES // 2, POSES)) + list(range(POSES - 2, 0, -1)) + list(range(0, POSES // 2))
        for i, k in enumerate(order):
            os.replace(f"{TMP}/pose{k:02d}.png", f"{TMP}/f{i:03d}.png") if order.count(k) == 1 else __import__("shutil").copy(f"{TMP}/pose{k:02d}.png", f"{TMP}/f{i:03d}.png")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(FPS), "-i", f"{TMP}/f%03d.png", "-frames:v", str(len(order)), "-c:v", "libx264", "-preset", "veryslow", "-crf", "26", "-pix_fmt", "yuv420p", "-an", "-movflags", "+faststart", f"{out}/{name}.mp4"], check=True)
        print("PART", name, os.path.getsize(f"{out}/{name}.webp") // 1024, "KB", os.path.getsize(f"{out}/{name}.mp4") // 1024, "KB", flush=True)


if __name__ == "__main__":
    main()
