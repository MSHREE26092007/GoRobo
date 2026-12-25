"""Renders the pictures for the cart and order animations into public/moments.

    python build_moments.py OUT LOGO.png [gripper box drone]

LOGO.png is public/gorobodark.svg drawn 1200 pixels wide on a transparent ground.
Needs bpy and pillow, like the other scripts here. The site only moves these
pictures, so shop pages need no 3D engine.
"""
import math
import os
import sys
import tempfile

import bpy
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_models as models  # noqa: E402
from lib_mesh import MATS, box, cyl, mat, move, node, plate, reset, ring, rrect_pts, tube  # noqa: E402

LID_FRAMES = 12
BOX = 520  # pixels per frame


def studio(size, samples=56):
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    s.render.film_transparent = True
    s.render.resolution_x, s.render.resolution_y = size
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_mode = "RGBA"
    s.view_settings.view_transform = "Khronos PBR Neutral"
    s.view_settings.exposure = -0.35
    w = bpy.data.worlds.new("w")
    s.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.5, 0.6, 0.75, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.45


def light(loc, target, size, power, color=(1, 1, 1)):
    d = bpy.data.lights.new("l", "AREA")
    d.size, d.energy, d.color = size, power, color
    o = bpy.data.objects.new("l", d)
    bpy.context.collection.objects.link(o)
    o.location = loc
    aim(o, target)


def aim(o, target):
    from mathutils import Vector
    o.rotation_euler = (Vector(target) - Vector(o.location)).to_track_quat("-Z", "Y").to_euler()


def camera(loc, target, ortho=None, fov=20):
    d = bpy.data.cameras.new("c")
    if ortho:
        d.type, d.ortho_scale = "ORTHO", ortho
    else:
        d.angle = math.radians(fov)
    o = bpy.data.objects.new("c", d)
    bpy.context.collection.objects.link(o)
    o.location = loc
    aim(o, target)
    bpy.context.scene.camera = o


def shoot(path):
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return Image.open(path).convert("RGBA")


def save(im, out, name, q=82):
    path = os.path.join(out, f"{name}.webp")
    im.save(path, quality=q, method=6)
    print("PICTURE", name, im.size, os.path.getsize(path) // 1024, "KB")


# ── Gripper ─────────────────────────────────────────────────────────────────

def gripper(out, tmp, _logo):
    """Parallel gripper seen from the front, 5 x 5 units. Jaws are drawn closed."""
    reset()
    body = [cyl(0.62, 0.34, (0, 0, 2.28), "steel", 0.05), ring(0.8, 0.5, 0.16, (0, 0, 2.05), "darkmetal", 0.04),
            cyl(0.56, 0.5, (0, 0, 1.75), "graphite", 0.06), box((2.5, 1.1, 0.95), (0, 0, 1.1), "orange", 0.16, 4),
            box((1.5, 0.06, 0.5), (0, -0.55, 1.12), "graphite", 0.05, 2), box((0.5, 0.05, 0.07), (0, -0.6, 1.24), "led_cyan", 0.02, 1),
            box((3.5, 0.8, 0.3), (0, 0, 0.5), "darkmetal", 0.05, 2), box((3.3, 0.1, 0.09), (0, -0.4, 0.5), "steel", 0.02, 1)]
    body += [cyl(0.075, 0.08, (x, -0.56, z), "steel", 0.02, (90, 0, 0), 12) for x in (-1.03, 1.03) for z in (0.82, 1.4)]
    body += [cyl(0.06, 0.05, (x, -0.59, 1.0), "steel", 0.015, (90, 0, 0), 12) for x in (-0.55, 0.55)]
    body += [tube([(0.5, 0.3, 2.3), (1.0, 0.3, 2.2), (1.25, 0.2, 1.75), (1.05, 0.1, 1.4)], 0.07, "rubber")]
    parts = {"body": node("body", body)}
    for side, name in ((-1, "left"), (1, "right")):
        jaw = [box((0.72, 0.86, 0.36), (side * 1.32, -0.05, 0.42), "graphite", 0.06, 2),
               plate([(1.1, 0.3), (1.66, 0.3), (1.6, -0.5), (1.42, -1.9), (1.16, -1.95), (1.16, -0.4)], 0.5, "steel", (), 0.05, 2, rot=(90, 0, 0)),
               box((0.13, 0.62, 1.2), (1.08, 0, -1.2), "rubber", 0.04, 2)]
        jaw[1:] = [j if side > 0 else models.move([j], rot=(0, 0, 180))[0] for j in jaw[1:]]
        jaw += [box((0.15, 0.64, 0.05), (side * 1.08, 0, -0.75 - 0.22 * i), "darkmetal") for i in range(5)]
        jaw += [cyl(0.08, 0.08, (side * 1.32, -0.5, 0.42), "steel", 0.02, (90, 0, 0), 12)]
        parts[name] = node(name, jaw)
    studio((400, 400))
    camera((0, -20, 0.05), (0, 0, 0.05), ortho=5)
    light((-5, -7, 6), (0, 0, 0), 4, 900)
    light((6, -4, 2), (0, 0, 0), 3, 420, (0.6, 0.8, 1))
    light((0, 3, 7), (0, 0, 0), 3, 500)
    for name in parts:
        for other, e in parts.items():
            e["mesh"].hide_render = other != name
        save(shoot(os.path.join(tmp, f"g-{name}.png")), out, f"gripper-{name}")


# ── Box and drone share one camera direction ────────────────────────────────

VIEW = (5.2, -13.5, 7.6)


def cardboard():
    m = mat("card")
    t = m.node_tree
    p = t.nodes["Principled BSDF"]
    n = t.nodes.new("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = 26
    n.inputs["Detail"].default_value = 8
    r = t.nodes.new("ShaderNodeValToRGB")
    r.color_ramp.elements[0].color, r.color_ramp.elements[1].color = (0.36, 0.215, 0.11, 1), (0.47, 0.295, 0.16, 1)
    b = t.nodes.new("ShaderNodeBump")
    b.inputs["Strength"].default_value = 0.12
    t.links.new(n.outputs[0], r.inputs[0])
    t.links.new(r.outputs[0], p.inputs["Base Color"])
    t.links.new(n.outputs[0], b.inputs["Height"])
    t.links.new(b.outputs[0], p.inputs["Normal"])


def logo_plane(path, width, loc):
    im = bpy.data.images.load(path)
    h = width * im.size[1] / im.size[0]
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc, rotation=(math.radians(90), 0, 0))
    o = bpy.context.object
    o.scale = (width, h, 1)
    m = bpy.data.materials.new("logo")
    m.use_nodes = True
    t = m.node_tree
    i = t.nodes.new("ShaderNodeTexImage")
    i.image = im
    p = t.nodes["Principled BSDF"]
    p.inputs["Roughness"].default_value = 0.8
    t.links.new(i.outputs[0], p.inputs["Base Color"])
    t.links.new(i.outputs[1], p.inputs["Alpha"])
    o.data.materials.append(m)
    return o


def lights():
    light((-7, -9, 11), (0, 0, 1), 6, 2600)
    light((9, -5, 5), (0, 0, 1), 5, 900, (0.65, 0.82, 1))
    light((0, 8, 9), (0, 0, 1), 5, 1300)


def ease(t):
    t = max(0, min(1, t))
    return t * t * (3 - 2 * t)


def parcel(out, tmp, logo):
    reset()
    cardboard()
    w, d, h, t = 3.4, 2.5, 2.1, 0.06
    front = [box((w, t, h), (0, -d / 2, h / 2), "card", 0.012, 1), box((t, d, h), (w / 2, 0, h / 2), "card", 0.012, 1)]
    back = [box((w, t, h), (0, d / 2, h / 2), "card", 0.012, 1), box((t, d, h), (-w / 2, 0, h / 2), "card", 0.012, 1), box((w, d, t), (0, 0, t / 2), "card")]
    ink = logo_plane(logo, 2.0, (0, -d / 2 - t / 2 - 0.004, 0.8))
    front_names = {o.name for o in front} | {ink.name}

    def flap(width, depth, at, turn):
        """Hinged on the box edge at `at`; angle 0 lies flat over the opening."""
        o = box((width, depth, t * 0.8), (0, depth / 2, 0), "card", 0.012, 1)
        e = bpy.data.objects.new("hinge", None)
        bpy.context.collection.objects.link(e)
        e.location, e.rotation_mode = at, "ZXY"
        o.parent = e
        return e, o, turn

    flaps = {"front": flap(w - 0.04, d / 2 - 0.02, (0, -d / 2, h + 0.055), 0), "back": flap(w - 0.04, d / 2 - 0.02, (0, d / 2, h + 0.055), 180),
             "right": flap(d - 0.06, 1.15, (w / 2, 0, h + 0.01), 90), "left": flap(d - 0.06, 1.15, (-w / 2, 0, h + 0.01), -90)}
    front_names |= {flaps["front"][1].name, flaps["right"][1].name}
    strip = [box((w * 1.0, 0.34, 0.012), (0, 0, h + 0.095), "tape"), box((0.012, 0.34, 0.6), (w / 2 + t / 2 + 0.008, 0, h - 0.205), "tape")]
    MATS["tape_orange"] = ((0.95, 0.3, 0.04), 0.0, 0.35)
    for s in strip:
        s.data.materials.clear()
        s.data.materials.append(mat("tape_orange"))

    def pose(i):
        k = i / (LID_FRAMES - 2)
        side, long = ease(k / 0.55), ease((k - 0.38) / 0.62)
        for name, (e, _o, turn) in flaps.items():
            opened = 138 if name in ("front", "back") else 142
            a = opened * (1 - (long if name in ("front", "back") else side))
            e.rotation_euler = (math.radians(a), 0, math.radians(turn))
        for s in strip:
            s.hide_render = i < LID_FRAMES - 1

    studio((BOX, BOX))
    camera(VIEW, (0, 0, 1.25), fov=22)
    lights()
    pose(0)
    everything = [o for o in bpy.data.objects if o.type == "MESH"]
    for o in everything:
        o.visible_camera = o.name in front_names
    save(shoot(os.path.join(tmp, "b-front.png")), out, "box-front")
    for o in everything:
        o.visible_camera = True
    sheet = Image.new("RGBA", (BOX * LID_FRAMES, BOX))
    for i in range(LID_FRAMES):
        pose(i)
        sheet.paste(shoot(os.path.join(tmp, f"b-{i}.png")), (BOX * i, 0))
    save(sheet, out, "box-lid", 78)


def drone(out, tmp, _logo):
    reset()
    models.drone()
    root = bpy.data.objects["body"]
    root.rotation_euler = (0, 0, math.radians(-90))
    k = 0.2
    root.scale = (k, k, k)
    m = bpy.data.materials.new("blur")
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (0.12, 0.16, 0.22, 1)
    p.inputs["Roughness"].default_value = 0.4
    p.inputs["Alpha"].default_value = 0.13
    blades = []
    for i in range(4):
        prop = bpy.data.objects[f"prop_{i}"]
        blades.append(prop)
        bpy.ops.mesh.primitive_circle_add(vertices=64, radius=6.6, fill_type="NGON")
        disc = bpy.context.object
        disc.data.materials.append(m)
        disc.parent = root
        disc.location = (prop.location[0], prop.location[1], prop.location[2] + 1.6)
    # Clamp under the body that holds the box (2.5 deep, 3.4 wide).
    clamp = [box((3.7, 0.3, 0.16), (0, 0, -0.42), "darkmetal", 0.04, 2), cyl(0.22, 0.45, (0, 0, -0.2), "steel", 0.04)]
    for s in (-1, 1):
        clamp += [box((0.13, 0.42, 1.15), (s * 1.84, 0, -0.95), "orange", 0.04, 2), box((0.1, 0.46, 0.34), (s * 1.8, 0, -1.42), "rubber", 0.03, 2)]
    node("clamp", clamp)
    studio((720, 440))
    camera((VIEW[0], VIEW[1], VIEW[2] - 1.25), (0, 0, -0.1), fov=26)
    lights()
    sheet = Image.new("RGBA", (1440, 440))
    for i in range(2):
        for j, prop in enumerate(blades):
            prop.rotation_euler = (0, 0, math.radians(20 + 31 * j + 60 * i))
        sheet.paste(shoot(os.path.join(tmp, f"d-{i}.png")), (720 * i, 0))
    save(sheet, out, "drone", 80)


JOBS = {"gripper": gripper, "box": parcel, "drone": drone}

if __name__ == "__main__":
    out = os.path.abspath(sys.argv[1])
    os.makedirs(out, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        for job in sys.argv[3:] or JOBS:
            JOBS[job](out, tmp, os.path.abspath(sys.argv[2]))
