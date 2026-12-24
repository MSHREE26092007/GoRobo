"""Small modelling toolkit on top of Blender's Python API (bpy).

Every primitive is authored in node-local coordinates, Z up. The glTF exporter
converts to Y up, so Blender (x, y, z) becomes three.js (x, z, -y).
"""
import math
import random
import bmesh
import bpy
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

# Preview colours only. The site swaps every material by name for a shared,
# tuned three.js material (components/3d/materials.ts).
MATS = {
    "shell": ((0.72, 0.74, 0.77), 0.1, 0.38), "graphite": ((0.045, 0.05, 0.06), 0.6, 0.42),
    "steel": ((0.62, 0.64, 0.67), 1.0, 0.28), "darkmetal": ((0.12, 0.13, 0.15), 0.9, 0.38),
    "orange": ((0.9, 0.24, 0.03), 0.1, 0.4), "rubber": ((0.02, 0.02, 0.022), 0.0, 0.85),
    "plastic": ((0.025, 0.027, 0.03), 0.0, 0.5), "white": ((0.8, 0.8, 0.78), 0.0, 0.5),
    "gold": ((0.95, 0.65, 0.25), 1.0, 0.3), "copper": ((0.75, 0.3, 0.12), 1.0, 0.35),
    "brass": ((0.75, 0.55, 0.25), 1.0, 0.32), "chip": ((0.018, 0.018, 0.02), 0.0, 0.42),
    "pcb_black": ((0.02, 0.025, 0.03), 0.1, 0.5), "pcb_blue": ((0.01, 0.1, 0.3), 0.1, 0.45),
    "pcb_red": ((0.4, 0.02, 0.02), 0.1, 0.45), "blue": ((0.03, 0.2, 0.75), 0.0, 0.45),
    "carbon": ((0.03, 0.032, 0.035), 0.3, 0.45), "red": ((0.6, 0.03, 0.02), 0.0, 0.5),
    "brown": ((0.12, 0.05, 0.02), 0.0, 0.6), "tan": ((0.72, 0.55, 0.35), 0.0, 0.6),
    "led_cyan": ((0.1, 0.8, 1.0), 0.0, 0.4), "led_orange": ((1.0, 0.45, 0.1), 0.0, 0.4),
    "screen": ((0.02, 0.25, 0.35), 0.0, 0.2), "glass": ((0.02, 0.03, 0.05), 0.2, 0.05),
    "floor": ((0.05, 0.065, 0.09), 0.5, 0.5), "hole": ((0.004, 0.004, 0.005), 0.0, 0.9),
    "tex_esp32": ((0.02, 0.03, 0.04), 0, 0.5), "tex_uno": ((0.01, 0.12, 0.33), 0, 0.5),
    "tex_sensor": ((0.01, 0.12, 0.33), 0, 0.5), "tex_driver": ((0.4, 0.02, 0.02), 0, 0.5),
    "tex_marks": ((0.5, 0.5, 0.5), 0, 0.5),
    "paint": ((0.8, 0.2, 0.03), 0.0, 0.45), "yellow": ((0.85, 0.5, 0.02), 0.0, 0.5), "steelblue": ((0.05, 0.16, 0.35), 0.0, 0.5),
    "wood": ((0.5, 0.36, 0.22), 0.0, 0.8), "card": ((0.5, 0.34, 0.2), 0.0, 0.85), "tape": ((0.6, 0.5, 0.36), 0.0, 0.4),
    "rock": ((0.35, 0.26, 0.21), 0.0, 0.9), "tex_solar": ((0.02, 0.04, 0.12), 0.3, 0.2), "lamp": ((1, 1, 1), 0.0, 0.4),
}


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def mat(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    color, metallic, rough = MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Metallic"].default_value = metallic
    p.inputs["Roughness"].default_value = rough
    if name.startswith("led") or name == "screen":
        p.inputs["Emission Color"].default_value = (*color, 1)
        p.inputs["Emission Strength"].default_value = 3
    return m


def _obj(bm, material, name="part"):
    for layer in list(bm.loops.layers.uv):  # curves arrive with UVs nobody samples
        bm.loops.layers.uv.remove(layer)
    me = bpy.data.meshes.new(name)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat(material))
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


def place(ob, loc=(0, 0, 0), rot=(0, 0, 0)):
    """Bakes a transform into the mesh. Rotation in degrees, XYZ order."""
    m = Matrix.Translation(Vector(loc))
    for axis, deg in zip("ZYX", (rot[2], rot[1], rot[0])):
        m = m @ Matrix.Rotation(math.radians(deg), 4, axis)
    ob.data.transform(m)
    return ob


def box(size, loc=(0, 0, 0), material="graphite", bevel=0.0, seg=2, rot=(0, 0, 0), taper=1.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        k = taper if v.co.z > 0 else 1
        v.co = Vector((v.co.x * size[0] * k, v.co.y * size[1] * k, v.co.z * size[2]))
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, min(size) * 0.49),
                        segments=seg, profile=0.5, affect="EDGES", clamp_overlap=True)
    return place(_obj(bm, material), loc, rot)


def lathe(profile, material, loc=(0, 0, 0), rot=(0, 0, 0), seg=32):
    """Revolves (radius, z) points around Z."""
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        if r <= 1e-6:
            rings.append([bm.verts.new((0, 0, z))])
        else:
            rings.append([bm.verts.new((r * math.cos(2 * math.pi * i / seg),
                                        r * math.sin(2 * math.pi * i / seg), z)) for i in range(seg)])
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            if len(a) == 1 and len(b) == 1:
                continue
            if len(a) == 1:
                bm.faces.new((a[0], b[i], b[j]))
            elif len(b) == 1:
                bm.faces.new((a[i], a[j], b[0]))
            else:
                bm.faces.new((a[i], a[j], b[j], b[i]))
    return place(_obj(bm, material), loc, rot)


def cyl(r, h, loc=(0, 0, 0), material="steel", bevel=0.0, rot=(0, 0, 0), seg=32, r2=None):
    """Closed cylinder centred on loc, optionally tapered to r2, with rounded rims."""
    r2 = r if r2 is None else r2
    b = min(bevel, r * 0.6, r2 * 0.6, h * 0.45)
    lo, hi = -h / 2, h / 2
    p = [(0, lo)]
    if b:
        for i in range(4):
            a = math.pi / 2 * i / 3
            p.append((r - b + b * math.sin(a), lo + b - b * math.cos(a)))
        for i in range(4):
            a = math.pi / 2 * i / 3
            p.append((r2 - b + b * math.cos(a), hi - b + b * math.sin(a)))
    else:
        p += [(r, lo), (r2, hi)]
    p.append((0, hi))
    return lathe(p, material, loc, rot, seg)


def ring(r_out, r_in, h, loc=(0, 0, 0), material="steel", bevel=0.0, rot=(0, 0, 0), seg=32):
    b = min(bevel, (r_out - r_in) * 0.45, h * 0.45)
    lo, hi = -h / 2, h / 2
    p = [(r_in, lo + b), (r_in + b, lo), (r_out - b, lo), (r_out, lo + b),
         (r_out, hi - b), (r_out - b, hi), (r_in + b, hi), (r_in, hi - b), (r_in, lo + b)]
    if not b:
        p = [(r_in, lo), (r_out, lo), (r_out, hi), (r_in, hi), (r_in, lo)]
    return lathe(p, material, loc, rot, seg)


def circle_pts(r, n=24, c=(0, 0), start=0.0):
    return [(c[0] + r * math.cos(start + 2 * math.pi * i / n),
             c[1] + r * math.sin(start + 2 * math.pi * i / n)) for i in range(n)]


def rrect_pts(w, h, r, n=5, c=(0, 0)):
    pts = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90),
                       (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(n):
            a = math.radians(a0 + 90 * i / (n - 1))
            pts.append((c[0] + cx + r * math.cos(a), c[1] + cy + r * math.sin(a)))
    return pts


def tangent_hull(r1, r2, length, n=20):
    """Outline of a belt around two circles: r1 at the origin, r2 at (length, 0)."""
    a = math.acos((r1 - r2) / length)
    pts = [(r1 * math.cos(t), r1 * math.sin(t))
           for t in [a + (2 * math.pi - 2 * a) * i / n for i in range(n + 1)]]
    pts += [(length + r2 * math.cos(t), r2 * math.sin(t))
            for t in [-a + 2 * a * i / n for i in range(n + 1)]]
    return pts


def plate(outline, thickness, material, holes=(), bevel=0.0, bevel_seg=2, loc=(0, 0, 0), rot=(0, 0, 0)):
    """Extrudes a 2D outline with holes, centred on Z, using Blender's curve fill."""
    cu = bpy.data.curves.new("plate", "CURVE")
    cu.dimensions = "2D"
    cu.fill_mode = "BOTH"
    cu.extrude = max(thickness / 2 - bevel, 0.0001)
    cu.bevel_depth = bevel
    cu.bevel_resolution = max(bevel_seg - 1, 0)
    cu.offset = -bevel
    for loop in (outline, *holes):
        sp = cu.splines.new("POLY")
        sp.points.add(len(loop) - 1)
        for pt, (x, y) in zip(sp.points, loop):
            pt.co = (x, y, 0, 1)
        sp.use_cyclic_u = True
    tmp = bpy.data.objects.new("plate", cu)
    bpy.context.collection.objects.link(tmp)
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
    bpy.data.objects.remove(tmp)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(1), verts=bm.verts, edges=bm.edges)
    return place(_obj(bm, material), loc, rot)


def gear(r, teeth, thickness, material, hole=0.0, loc=(0, 0, 0), rot=(0, 0, 0), depth=0.16, bevel=0.0, spokes=0):
    pts = []
    for i in range(teeth):
        for f, rr in ((0.0, r * (1 - depth)), (0.28, r * (1 - depth)), (0.42, r), (0.86, r)):
            a = 2 * math.pi * (i + f) / teeth
            pts.append((rr * math.cos(a), rr * math.sin(a)))
    holes = [circle_pts(hole, 20)] if hole else []
    for s in range(spokes):
        a = 2 * math.pi * s / spokes
        d = r * 0.52
        holes.append(circle_pts(r * 0.17, 14, (d * math.cos(a), d * math.sin(a))))
    return plate(pts, thickness, material, holes, bevel, 1, loc, rot)


def tube(points, r, material, seg=8, res=6):
    """Smooth round cable through the given points."""
    cu = bpy.data.curves.new("tube", "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = r
    cu.bevel_resolution = max(seg // 2 - 2, 0)
    cu.resolution_u = res
    cu.use_fill_caps = True
    sp = cu.splines.new("NURBS")
    sp.points.add(len(points) - 1)
    for pt, co in zip(sp.points, points):
        pt.co = (*co, 1)
    sp.use_endpoint_u = True
    sp.order_u = min(4, len(points))
    tmp = bpy.data.objects.new("tube", cu)
    bpy.context.collection.objects.link(tmp)
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
    bpy.data.objects.remove(tmp)
    me.materials.clear()
    me.materials.append(mat(material))
    while me.uv_layers:
        me.uv_layers.remove(me.uv_layers[0])
    ob = bpy.data.objects.new("tube", me)
    bpy.context.collection.objects.link(ob)
    return ob


def decal(outline, material, z, uv_box=None, holes=(), loc=(0, 0, 0), rot=(0, 0, 0), uv_rect=(0, 0, 1, 1)):
    """Flat textured face. UVs map uv_box (x0, y0, x1, y1) onto uv_rect of the texture."""
    ob = plate(outline, 0.0002, material, holes)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < 0.5], context="FACES")
    xs, ys = [p[0] for p in outline], [p[1] for p in outline]
    x0, y0, x1, y1 = uv_box or (min(xs), min(ys), max(xs), max(ys))
    uv = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        for lp in f.loops:
            u, v = (lp.vert.co.x - x0) / (x1 - x0), (lp.vert.co.y - y0) / (y1 - y0)
            lp[uv].uv = (uv_rect[0] + u * (uv_rect[2] - uv_rect[0]), uv_rect[1] + v * (uv_rect[3] - uv_rect[1]))
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.transform(Matrix.Translation((0, 0, z)))
    return place(ob, loc, rot)


def blade(length, chord, twist_root, twist_tip, thickness, material, root=0.0, loc=(0, 0, 0), rot=(0, 0, 0), sweep=0.0):
    """Lofted, twisted propeller blade along +X."""
    bm = bmesh.new()
    sections, n = [], 9
    for s in range(n + 1):
        t = s / n
        x = root + (length - root) * t
        c = chord * (0.5 + 1.0 * math.sin(math.pi * min(1, 0.18 + t * 0.72))) * (1 - 0.65 * max(0, t - 0.85) / 0.15) * 0.75
        tw = math.radians(twist_root + (twist_tip - twist_root) * t)
        th = thickness * (1 - 0.6 * t)
        ring_pts = []
        for px, pz in ((-0.5, 0), (-0.25, 0.8), (0.1, 1.0), (0.5, 0.05), (0.1, -0.25), (-0.25, -0.3)):
            y, z = px * c + sweep * t * t, pz * th
            ring_pts.append(bm.verts.new((x, y * math.cos(tw) - z * math.sin(tw), y * math.sin(tw) + z * math.cos(tw))))
        sections.append(ring_pts)
    for a, b in zip(sections, sections[1:]):
        for i in range(6):
            j = (i + 1) % 6
            bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(sections[0][::-1])
    bm.faces.new(sections[-1])
    return place(_obj(bm, material), loc, rot)


def node(name, parts, parent=None, loc=(0, 0, 0), smooth=38):
    """Joins parts into one named mesh node with its pivot at loc (parent space)."""
    parts = [p for p in parts if p]
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.data.name = name
    ob.data.shade_smooth()
    ob.data.set_sharp_from_angle(angle=math.radians(smooth))
    wn = ob.modifiers.new("wn", "WEIGHTED_NORMAL")
    wn.keep_sharp = True
    return pivot(name, ob, parent, loc)


def pivot(name, mesh_ob, parent=None, loc=(0, 0, 0), rot_z=0):
    """Wraps a mesh in an empty that carries the name and pivot.

    Quantising vertex data rewrites the transform of mesh nodes, so the site only
    ever animates these empties. Passing the same mesh twice shares its geometry.
    """
    if mesh_ob.parent:
        mesh_ob = mesh_ob.copy()
        bpy.context.collection.objects.link(mesh_ob)
    e = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(e)
    mesh_ob.name = f"{name}_mesh"
    mesh_ob.parent = e
    e.parent = parent
    e.location = loc
    e.rotation_euler = (0, 0, math.radians(rot_z))
    e["mesh"] = mesh_ob
    return e


def flat(parts):
    out = []
    for p in parts:
        out.extend(flat(p) if isinstance(p, (list, tuple)) else [p])
    return out


def move(parts, loc=(0, 0, 0), rot=(0, 0, 0)):
    parts = flat(parts)
    for p in parts:
        place(p, loc, rot)
    return parts


def scale(parts, k):
    parts = flat(parts)
    for p in parts:
        p.data.transform(Matrix.Scale(k, 4))
    return parts


def bolts(r, n, z, size=0.035, h=0.03, material="darkmetal", start=0.0):
    return [cyl(size, h, (r * math.cos(start + 2 * math.pi * i / n), r * math.sin(start + 2 * math.pi * i / n), z),
                material, size * 0.25, seg=6) for i in range(n)]


def rock(seed, squash):
    """Weathered boulder: a sphere pushed about by noise, with a few flat broken faces."""
    rng = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1)
    off = Vector([rng.uniform(-50, 50) for _ in range(3)])
    cuts = [(Vector([rng.uniform(-1, 1) for _ in range(3)]).normalized(), rng.uniform(0.62, 0.86)) for _ in range(9)]
    for v in bm.verts:
        d = v.co.normalized()
        p = d * (1 + 0.32 * noise.noise(d * 1.3 + off) + 0.1 * noise.noise(d * 4 + off) + 0.035 * noise.noise(d * 11 + off))
        for n, k in cuts:
            over = p.dot(n) - k
            if over > 0:
                p -= n * over * 0.9
        v.co = Vector((p.x * squash[0], p.y * squash[1], p.z * squash[2]))
    return _obj(bm, "rock")


def _is_bevel(face, limit):
    """True for the thin rounded strips along convex edges, where paint wears first."""
    longest = max(e.calc_length() for e in face.edges)
    if longest < 1e-9 or face.calc_area() / longest > limit:
        return False
    turned = [e for e in face.edges if len(e.link_faces) == 2 and e.is_convex and e.calc_face_angle(0) > math.radians(13)]
    return any(abs((a.verts[0].co - a.verts[1].co).normalized().dot((b.verts[0].co - b.verts[1].co).normalized())) > 0.9
               for i, a in enumerate(turned) for b in turned[i + 1:])


COATED = {"paint", "shell", "yellow", "steelblue", "graphite", "white", "carbon", "red"}


def bake_surface(loose=(), rays=28):
    """Stores ambient occlusion (red) and edge wear (green) as vertex colours.

    This is what stops the parts looking like clean plastic: joints and undersides
    darken, and the site's shader uses the edge channel to chip paint to bare metal.

    Everything shades everything else, except the root nodes named in `loose` (or all
    of them, for "*"): those are placed separately on the site, so they must not carry
    shadows from parts that merely share their origin in this file.
    """
    bpy.context.view_layer.update()
    obs = [o for o in bpy.data.objects if o.type == "MESH"]

    def group(o):
        while o.parent:
            o = o.parent
        return o.name if loose == "*" or o.name in loose else ""

    trees = {}
    for g in {group(o) for o in obs}:
        verts, polys = [], []
        for o in obs:
            if group(o) == g:
                k = len(verts)
                verts += [o.matrix_world @ v.co for v in o.data.vertices]
                polys += [[k + i for i in p.vertices] for p in o.data.polygons]
        trees[g] = BVHTree.FromPolygons(verts, polys)
    dirs = []
    for i in range(rays):  # cosine-weighted hemisphere
        u, a = (i + 0.5) / rays, i * 2.399963
        dirs.append(Vector((math.sqrt(u) * math.cos(a), math.sqrt(u) * math.sin(a), math.sqrt(1 - u))))
    done = set()
    for o in obs:
        me = o.data
        if me.name in done:
            continue
        done.add(me.name)
        tree = trees[group(o)]
        size = max((max(v.co[i] for v in me.vertices) - min(v.co[i] for v in me.vertices)) for i in range(3)) * o.matrix_world.median_scale
        reach, eps = size * 0.28, size * 0.0012
        rot = o.matrix_world.to_3x3().normalized()
        ao = []
        for v in me.vertices:
            n = (rot @ v.normal).normalized()
            q = n.to_track_quat("Z", "Y")
            at = o.matrix_world @ v.co + n * eps
            blocked = 0.0
            for d in dirs:
                hit = tree.ray_cast(at, q @ d, reach)
                if hit[0] is not None:
                    blocked += 1 - hit[3] / reach
            ao.append(1 - blocked / rays)
        bm = bmesh.new()
        bm.from_mesh(me)
        bm.faces.ensure_lookup_table()
        local = size / max(o.matrix_world.median_scale, 1e-9)
        worn = [bool(me.materials) and me.materials[f.material_index].name in COATED and _is_bevel(f, local * 0.03) for f in bm.faces]
        bm.free()
        layer = me.color_attributes.new("Surface", "FLOAT_COLOR", "CORNER")
        for p in me.polygons:
            for li in p.loop_indices:
                layer.data[li].color = (ao[me.loops[li].vertex_index], 1.0 if worn[p.index] else 0.0, 0, 1)
        me.color_attributes.active_color = layer
        me.color_attributes.render_color_index = 0


def export(path, loose=()):
    bake_surface(loose)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_apply=True, export_yup=True,
                              export_materials="EXPORT", export_texcoords=True, export_normals=True,
                              export_animations=False, export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_extras=False, export_cameras=False, export_lights=False)
