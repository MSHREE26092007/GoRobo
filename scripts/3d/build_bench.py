"""Renders the distance test of the homepage's project simulator.

    python build_bench.py ../../public/images/bench wide-rover wide-radar wide-box tall-rover tall-radar tall-box

The bench with the rover, the bench with only the sensor on its servo, and a sheet with the
cardboard box and its shadow at every STEP centimetres. wide.json and tall.json hold the
camera and the places on the sheet, see docs/simulator-preview.md. Units are centimetres: the
sensor's face is at x = 0, the box stands at x = its distance, the bench top is at z = 0.
Needs bpy 5.3 and pillow, like the other scripts here.
"""
import json
import math
import os
import random
import sys
import tempfile

import bpy
from mathutils import Matrix
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_models as models  # noqa: E402
from build_moments import aim, cardboard, light  # noqa: E402
from lib_mesh import box, cyl, mat, move, node, plate, reset, rrect_pts  # noqa: E402

FACE = 8.2  # x of the sensor's face in the rover model
GROUND = 4.2  # wheels to deck
BOX = (15, 21, 18)
NEAR, FAR, STEP = 5, 100, 5
# A long strip for computers, and for phones a view past the rover along the rule.
VIEWS = {
    "wide": dict(size=(1600, 500), loc=(74, -124, 50), target=(53, 0, 4), fov=60, digits=1.55),
    "tall": dict(size=(900, 720), loc=(-64, -66, 60), target=(33, 6, 0), fov=41, digits=2.1),
}


def studio(view, samples):
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    s.render.resolution_x, s.render.resolution_y = view["size"]
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_mode = "RGBA"
    s.view_settings.view_transform = "AgX"
    s.view_settings.look = "AgX - Medium High Contrast"
    s.view_settings.exposure = 0.2
    w = bpy.data.worlds.new("w")
    s.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.25, 0.42, 0.7, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.1
    cam = bpy.data.cameras.new("c")
    cam.angle = math.radians(view["fov"])
    o = bpy.data.objects.new("c", cam)
    bpy.context.collection.objects.link(o)
    o.location = view["loc"]
    aim(o, view["target"])
    s.camera = o
    light((25, 60, 105), (35, 0, 0), 70, 105000, (1, 0.96, 0.9))
    light((-45, -90, 70), (-4, 0, 6), 34, 60000, (0.85, 0.93, 1))
    light((-60, 45, 40), (-8, 0, 8), 26, 38000, (0.7, 0.86, 1))
    light((150, -40, 60), (60, 0, 6), 46, 42000, (0.8, 0.92, 1))
    return o


def noisy(name, scale, dark, bright, rough, bump):
    """Uneven colour and shine, so that no surface looks like plain computer paint."""
    m = mat(name)
    t = m.node_tree
    p = t.nodes["Principled BSDF"]
    where = t.nodes.new("ShaderNodeTexCoord")
    n = t.nodes.new("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = scale
    n.inputs["Detail"].default_value = 9
    t.links.new(where.outputs["Object"], n.inputs["Vector"])
    for out, stops in (("Base Color", (dark, bright)), ("Roughness", ((rough[0],) * 3 + (1,), (rough[1],) * 3 + (1,)))):
        r = t.nodes.new("ShaderNodeValToRGB")
        r.color_ramp.elements[0].position, r.color_ramp.elements[1].position = 0.32, 0.7
        r.color_ramp.elements[0].color, r.color_ramp.elements[1].color = stops
        t.links.new(n.outputs[0], r.inputs[0])
        t.links.new(r.outputs[0], p.inputs[out])
    b = t.nodes.new("ShaderNodeBump")
    b.inputs["Strength"].default_value = bump
    t.links.new(n.outputs[0], b.inputs["Height"])
    t.links.new(b.outputs[0], p.inputs["Normal"])


def ruler(tmp, digits):
    """A one metre aluminium rule with its zero under the sensor."""
    k, w, length = 40, 3.4, 104  # pixels per centimetre
    im = Image.new("RGB", (length * k, int(w * k)), (196, 199, 203))
    d = ImageDraw.Draw(im)
    rng = random.Random(3)
    for _ in range(5000):  # brushed
        x, y, g = rng.randrange(im.width), rng.randrange(im.height), rng.randrange(180, 214)
        d.line((x, y, x + rng.randrange(40, 400), y), (g, g + 2, g + 5))
    font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", int(digits * k))
    for mm in range(0, 1001):
        x = (2 + mm / 10) * k
        long = 1.25 if mm % 100 == 0 else 0.95 if mm % 50 == 0 else 0.75 if mm % 10 == 0 else 0.4
        if mm % 10 == 0 or mm % 5 == 0:
            d.line((x, 0, x, long * k), (18, 20, 24), 6 if mm % 100 == 0 else 4)
        if mm % 100 == 0:
            d.text((x, 3.3 * k), str(mm // 10), (18, 20, 24), font, anchor="ms")
    path = os.path.join(tmp, "ruler.png")
    im.save(path)
    body = box((length, w, 0.18), (length / 2 - 2, 0, 0.09), "steel", 0.04, 2)
    bpy.ops.mesh.primitive_plane_add(size=1)
    top = bpy.context.object
    top.data.transform(Matrix.Translation((length / 2 - 2, 0, 0.184)) @ Matrix.Diagonal((length - 0.1, w - 0.1, 1, 1)))
    m = bpy.data.materials.new("scale")
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    t = m.node_tree.nodes.new("ShaderNodeTexImage")
    t.image = bpy.data.images.load(path)
    m.node_tree.links.new(t.outputs[0], p.inputs["Base Color"])
    p.inputs["Metallic"].default_value, p.inputs["Roughness"].default_value = 0.55, 0.38
    top.data.materials.append(m)
    for ob in (body, top):
        ob.location = (0, -14.5, 0)
    return [body, top]


def bench():
    top = box((900, 700, 4), (60, 60, -2), "floor", 0.3, 2)
    noisy("floor", 0.9, (0.014, 0.018, 0.026, 1), (0.021, 0.027, 0.038, 1), (0.5, 0.6), 0.03)
    return top


def rover():
    models.rover()
    bpy.data.objects["deck_lower"].location = (-FACE, 0, GROUND)


def radar():
    """The same sensor on the same servo, on a small base plate."""
    models.rover()
    keep = {"servo", "sensor"}

    def part_of(o):
        while o.parent and o.name not in keep:
            o = o.parent
        return o.name
    for o in [o for o in bpy.data.objects if o.type == "MESH" and part_of(o) not in keep]:
        bpy.data.objects.remove(o)
    bpy.data.objects["deck_lower"].location = (-FACE, 0, 0.5 - 3.9)
    plate(rrect_pts(11, 8, 0.9, 8), 0.5, "graphite", [], 0.06, 2, (-3.2, 0, 0.25))
    for x in (-7.9, 1.5):
        for y in (-3.2, 3.2):
            cyl(0.32, 0.14, (x, y, 0.56), "steel", 0.05, seg=20)


def carton():
    """A taped parcel box. Its near side stands at the distance."""
    w, d, h = BOX
    cardboard()
    parts = [box((w, d, h), (0, 0, h / 2), "card", 0.18, 3), box((w + 0.05, 4.2, 0.04), (0, 0, h + 0.02), "tape", 0.01, 1),
             *[box((0.04, 4.2, 5), (s * (w / 2 + 0.02), 0, h - 2.5), "tape", 0.01, 1) for s in (-1, 1)]]
    return node("carton", parts)


def render(path):
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return Image.open(path).convert("RGBA")


def projection(cam):
    """Three rows that turn (x, y, z, 1) into (u w, v w, w); u and v run from 0 to 1 over the picture, v downwards."""
    s = bpy.context.scene
    bpy.context.view_layer.update()
    m = cam.calc_matrix_camera(bpy.context.evaluated_depsgraph_get(), x=s.render.resolution_x, y=s.render.resolution_y) @ cam.matrix_world.inverted()
    rows = [[(m[0][i] + m[3][i]) / 2 for i in range(4)], [(m[3][i] - m[1][i]) / 2 for i in range(4)], [m[3][i] for i in range(4)]]
    return [[round(v, 6) for v in r] for r in rows]


def around(rows, at):
    """The part of the picture that the box and its shadow can touch, as left, right, top, bottom from 0 to 1."""
    seen = []
    for x in (at - 12, at + BOX[0] + 20):
        for y in (-34, 20):
            for z in (0, BOX[2] + 1):
                u, v, w = (r[0] * x + r[1] * y + r[2] * z + r[3] for r in rows)
                seen.append((u / w, v / w))
    clamp = lambda v: min(1, max(0, v))  # noqa: E731
    return [clamp(f(p[i] for p in seen)) for i in (0, 1) for f in (min, max)]


def soften(im, box, edge=22):
    """Lets the shadow run out before the edge of the rendered part."""
    x0, x1, y0, y1 = (round(v * n) for v, n in zip(box, (im.width, im.width, im.height, im.height)))
    m = Image.new("L", im.size)
    ImageDraw.Draw(m).rectangle((x0 + edge if x0 else 0, y0 + edge if y0 else 0, x1 - edge if x1 < im.width else im.width, y1 - edge if y1 < im.height else im.height), fill=255)
    return ImageChops.multiply(im.getchannel("A"), m.filter(ImageFilter.GaussianBlur(edge / 3)))


def sheet(tmp, cam, view, behind):
    """The box on a transparent ground at every distance, each cut to the same size."""
    s = bpy.context.scene
    s.render.film_transparent = True
    for o in behind:
        o.is_shadow_catcher = True
    e = carton()
    shots = []
    rows = projection(cam)
    s.render.use_border = True
    s.render.use_persistent_data = True
    for i, at in enumerate(range(NEAR, FAR + 1, STEP) if not os.environ.get("ENDS") else (NEAR, 32, FAR)):
        e.location = (at + BOX[0] / 2, 0, 0)
        part = around(rows, at)
        s.render.border_min_x, s.render.border_max_x = part[0], part[1]
        s.render.border_min_y, s.render.border_max_y = 1 - part[3], 1 - part[2]
        im = render(os.path.join(tmp, f"box-{i}.png"))
        shots.append((im, part))
    return join(shots, view, rows)


def join(shots, view, rows):
    """All pictures of the box on one sheet, and where each belongs."""
    cut = []
    for im, part in shots:
        # Shade too faint to see would only make the sheet larger. Taken off everywhere, so that no edge shows.
        a = soften(im, part).point(lambda v: max(0, round((v - 10) * 255 / 245)))
        im.putalpha(a)
        cut.append((im, a.getbbox()))
    shots = cut
    w = max(b[2] - b[0] for _, b in shots) + 4
    h = max(b[3] - b[1] for _, b in shots) + 4
    out = Image.new("RGBA", (w * 5, h * math.ceil(len(shots) / 5)))
    places = []
    for i, (im, b) in enumerate(shots):
        out.paste(im.crop((b[0] - 2, b[1] - 2, b[0] - 2 + w, b[1] - 2 + h)), (i % 5 * w, i // 5 * h))
        places.append([b[0] - 2, b[1] - 2])
    return out, {"size": view["size"], "camera": rows, "cell": [w, h], "places": places}


if __name__ == "__main__":
    out = os.path.abspath(sys.argv[1])
    os.makedirs(out, exist_ok=True)
    draft = "draft" in sys.argv
    for name in [n for n in sys.argv[2:] if n != "draft"]:
        shape, what = name.split("-")
        view = VIEWS[shape]
        tmp = tempfile.mkdtemp()
        reset()
        if what != "box":
            (radar if what == "radar" else rover)()
        behind = [bench(), *ruler(tmp, view["digits"])]
        cam = studio(view, 24 if draft else 16 if what == "box" else 200)
        if what == "box":
            im, info = sheet(tmp, cam, view, behind)
            with open(os.path.join(out, f"{shape}.json"), "w") as f:
                json.dump(info, f)
        else:
            im = render(os.path.join(tmp, "a.png")).convert("RGB")
            if shape == "tall":  # what stands before the box, drawn over it
                bpy.context.scene.render.film_transparent = True
                for o in behind:
                    o.hide_render = True
                front = render(os.path.join(tmp, "b.png"))
                front.save(os.path.join(out, f"tall-{what}-front.webp"), quality=86, method=6)
        im.save(os.path.join(out, f"{name}.webp"), quality=80 if what == "box" else 84, method=6)
        print("PICTURE", name, im.size, os.path.getsize(os.path.join(out, f"{name}.webp")) // 1024, "KB")
