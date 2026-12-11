"""Builds the hero's workspace in Blender and exports it as a glTF binary.

Run inside Blender (Text Editor, or `blender -b -P blender/build_desk.py`):
it rebuilds everything in the "PortfolioDesk" collection and writes
public/models/desk.glb.

A minimal desk: an unbranded aluminium laptop, open, a compact mechanical
keyboard on a felt mat, a mug and the cable between them. Blender axes:
metres, z up, the viewer in front at -y. The desk's top surface is z = 0.

Names three.js relies on: the object "screen" carries the laptop display
(its texture is drawn at runtime); material names are matched to swap or
tune materials (screen, keycap_*, alu*, desk, mat, ceramic, coffee).
"""

import math
import os

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = os.environ.get("PORTFOLIO_ROOT", "/Users/carlos/Desenvolvimento/projetos/pessoais/portifolio")
OUTPUT = os.path.join(ROOT, "public/models/desk.glb")
COLLECTION = "PortfolioDesk"

# Base colours (linear), metallic, roughness. The palette is silver and blue.
MATERIALS = {
    "alu": ((0.62, 0.63, 0.65), 1.0, 0.32),
    "alu_dark": ((0.11, 0.115, 0.125), 1.0, 0.38),
    "alu_glass": ((0.5, 0.51, 0.53), 1.0, 0.22),
    "bezel": ((0.004, 0.004, 0.005), 0.2, 0.08),
    "key_laptop": ((0.012, 0.012, 0.014), 0.0, 0.55),
    "keycap_light": ((0.66, 0.67, 0.7), 0.0, 0.42),
    "keycap_dark": ((0.05, 0.053, 0.06), 0.0, 0.45),
    "keycap_accent": ((0.02, 0.17, 0.62), 0.0, 0.4),
    "desk": ((0.018, 0.019, 0.022), 0.0, 0.62),
    "mat": ((0.012, 0.025, 0.06), 0.0, 0.95),
    "ceramic": ((0.78, 0.79, 0.8), 0.0, 0.35),
    "coffee": ((0.02, 0.008, 0.003), 0.0, 0.08),
    "rubber": ((0.01, 0.01, 0.012), 0.0, 0.7),
    "screen": ((0.0, 0.0, 0.0), 0.0, 0.1),
}

U = 0.019  # one keyboard unit


def material(name):
    existing = bpy.data.materials.get(name)
    if existing:
        return existing
    mat = bpy.data.materials.new(name)
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    color, metallic, roughness = MATERIALS[name]
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if name == "screen":
        bsdf.inputs["Emission Color"].default_value = (0.35, 0.5, 0.9, 1)
        bsdf.inputs["Emission Strength"].default_value = 1.0
    return mat


class Part:
    """One exported object: a bmesh, its material slots and an object transform."""

    def __init__(self, name):
        self.name = name
        self.bm = bmesh.new()
        self.uv = self.bm.loops.layers.uv.new("UVMap")
        self.materials = []

    def slot(self, name):
        if name not in self.materials:
            self.materials.append(name)
        return self.materials.index(name)

    def _finish(self, verts, mat, bevel=0.0, segments=1, smooth=False):
        index = self.slot(mat)
        region = {f for v in verts for f in v.link_faces}
        for f in region:
            f.material_index = index
        if bevel > 0:
            edges = list({e for v in verts for e in v.link_edges})
            # Bevel replaces corner vertices; keep the faces that survive plus the new ones.
            # material=index: new bevel faces otherwise fall back to slot 0.
            result = bmesh.ops.bevel(
                self.bm,
                geom=edges,
                offset=bevel,
                segments=segments,
                affect="EDGES",
                clamp_overlap=True,
                material=index,
            )
            region = {f for f in region if f.is_valid} | set(result["faces"])
        if smooth:
            # Smooth shading with crisp edges past 35 degrees.
            for f in region:
                f.smooth = True
            for e in {e for f in region for e in f.edges}:
                if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(35):
                    e.smooth = False

    def box(self, x, y, z, w, d, h, mat, bevel=0.0, segments=1, smooth=False):
        """Box centred on x/y, standing on z, w along x, d along y, h along z."""
        verts = bmesh.ops.create_cube(self.bm, size=1.0)["verts"]
        bmesh.ops.scale(self.bm, vec=Vector((w, d, h)), verts=verts)
        bmesh.ops.translate(self.bm, vec=Vector((x, y, z + h / 2)), verts=verts)
        self._finish(verts, mat, bevel, segments, smooth)
        return verts

    def keycap(self, x, y, z, w, d, h, mat):
        """A keycap: tapered towards its top, softly rounded."""
        verts = bmesh.ops.create_cube(self.bm, size=1.0)["verts"]
        for v in verts:
            if v.co.z > 0:
                v.co.x *= 1 - 0.18 * (0.0165 / max(w, 0.0165))
                v.co.y *= 0.8
        bmesh.ops.scale(self.bm, vec=Vector((w, d, h)), verts=verts)
        bmesh.ops.translate(self.bm, vec=Vector((x, y, z + h / 2)), verts=verts)
        self._finish(verts, mat, bevel=0.0012, segments=2, smooth=True)

    def cylinder(self, x, y, z, r, h, mat, segments=48, smooth=True, caps=True):
        verts = bmesh.ops.create_cone(
            self.bm, cap_ends=caps, cap_tris=False, segments=segments, radius1=r, radius2=r, depth=h
        )["verts"]
        bmesh.ops.translate(self.bm, vec=Vector((x, y, z + h / 2)), verts=verts)
        self._finish(verts, mat, smooth=smooth)
        return verts

    def torus_arc(self, center, major, minor, start, end, mat, plane="xz", segments=24, ring=12):
        """Part of a torus: a mug handle. Angles in radians, in the given plane."""
        rings = []
        for i in range(segments + 1):
            a = start + (end - start) * i / segments
            ring_verts = []
            for j in range(ring):
                b = 2 * math.pi * j / ring
                radial = major + minor * math.cos(b)
                if plane == "xz":
                    co = Vector((radial * math.cos(a), minor * math.sin(b), radial * math.sin(a)))
                else:
                    co = Vector((radial * math.cos(a), radial * math.sin(a), minor * math.sin(b)))
                ring_verts.append(self.bm.verts.new(center + co))
            rings.append(ring_verts)
        index = self.slot(mat)
        for i in range(segments):
            for j in range(ring):
                f = self.bm.faces.new(
                    (rings[i][j], rings[i][(j + 1) % ring], rings[i + 1][(j + 1) % ring], rings[i + 1][j])
                )
                f.material_index = index
                f.smooth = True

    def tube(self, points, radius, mat, ring=10, samples=64):
        """A smooth cable through the given points (Catmull-Rom)."""
        pts = [Vector(p) for p in points]

        def sample(t):
            n = len(pts) - 1
            i = min(int(t * n), n - 1)
            u = t * n - i
            p0, p1 = pts[max(i - 1, 0)], pts[i]
            p2, p3 = pts[i + 1], pts[min(i + 2, n)]
            return 0.5 * (
                2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u**3
            )

        path = [sample(k / samples) for k in range(samples + 1)]
        rings = []
        up = Vector((0, 0, 1))
        for k, p in enumerate(path):
            tangent = (path[min(k + 1, samples)] - path[max(k - 1, 0)]).normalized()
            side = tangent.cross(up)
            if side.length < 1e-4:
                side = Vector((1, 0, 0))
            side.normalize()
            normal = side.cross(tangent).normalized()
            rings.append(
                [
                    self.bm.verts.new(p + radius * (math.cos(2 * math.pi * j / ring) * side + math.sin(2 * math.pi * j / ring) * normal))
                    for j in range(ring)
                ]
            )
        index = self.slot(mat)
        for k in range(samples):
            for j in range(ring):
                f = self.bm.faces.new(
                    (rings[k][j], rings[k][(j + 1) % ring], rings[k + 1][(j + 1) % ring], rings[k + 1][j])
                )
                f.material_index = index
                f.smooth = True

    def quad(self, x, y, z, w, h, mat):
        """Rectangle facing -y (towards the viewer), UVs 0..1, v up."""
        verts = bmesh.ops.create_grid(self.bm, x_segments=1, y_segments=1, size=0.5)["verts"]
        for f in {f for v in verts for f in v.link_faces}:
            for loop in f.loops:
                loop[self.uv].uv = (loop.vert.co.x + 0.5, loop.vert.co.y + 0.5)
        bmesh.ops.scale(self.bm, vec=Vector((w, h, 1)), verts=verts)
        bmesh.ops.transform(self.bm, matrix=Matrix.Rotation(math.radians(90), 4, "X"), verts=verts)
        bmesh.ops.translate(self.bm, vec=Vector((x, y, z)), verts=verts)
        self._finish(verts, mat)

    def to_object(self, collection, matrix=None):
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        for name in self.materials:
            mesh.materials.append(material(name))
        obj = bpy.data.objects.new(self.name, mesh)
        if matrix is not None:
            obj.matrix_world = matrix
        collection.objects.link(obj)
        return obj


# ------------------------------------------------------------------ pieces


def build_desk(collection):
    p = Part("desk")
    p.box(0, 0, -0.036, 1.4, 0.72, 0.036, "desk", bevel=0.004, segments=3, smooth=True)
    p.to_object(collection)

    m = Part("mat")
    m.box(0.04, -0.13, 0, 0.82, 0.34, 0.003, "mat", bevel=0.0015, segments=2, smooth=True)
    m.to_object(collection)


LAPTOP = dict(w=0.312, d=0.221, h=0.0155, open_deg=112)


def build_laptop(collection, at, yaw_deg):
    w, d, h = LAPTOP["w"], LAPTOP["d"], LAPTOP["h"]
    place = Matrix.Translation(Vector(at)) @ Matrix.Rotation(math.radians(yaw_deg), 4, "Z")

    base = Part("laptop_base")
    base.box(0, 0, 0, w, d, h, "alu", bevel=0.005, segments=4, smooth=True)
    # Keyboard well and trackpad.
    base.box(0, 0.042, h - 0.0004, 0.282, 0.118, 0.0006, "alu_dark")
    base.box(0, -0.058, h - 0.0001, 0.142, 0.088, 0.0003, "alu_glass", bevel=0.0001)
    base.to_object(collection, place)

    keys = Part("laptop_keys")
    pitch = 0.0187
    rows = [(0.0095, 14), (0.0165, 14), (0.0165, 14), (0.0165, 13), (0.0165, 12), (0.0165, 10)]
    y = 0.095
    for depth, cols in rows:
        span = 14 * pitch
        key_w = (span - (cols - 1) * 0.0022) / cols
        for c in range(cols):
            x = -span / 2 + key_w / 2 + c * (key_w + 0.0022)
            keys.box(x, y, h - 0.0001, key_w - 0.0004, depth, 0.0011, "key_laptop", bevel=0.0006, segments=2, smooth=True)
        y -= depth / 2 + 0.0024 + (0.0165 / 2)
    keys.to_object(collection, place)

    # Hinge, then the lid, tilted back about it.
    hinge = Vector((0, d / 2 - 0.004, h + 0.001))
    tilt = math.radians(LAPTOP["open_deg"] - 90)
    lid_matrix = place @ Matrix.Translation(hinge) @ Matrix.Rotation(-tilt, 4, "X")

    lid = Part("laptop_lid")
    lid_h = 0.214
    lid.box(0, 0, 0, w, 0.0062, lid_h, "alu", bevel=0.004, segments=4, smooth=True)
    lid.box(0, -0.0034, 0.004, w - 0.006, 0.0006, lid_h - 0.007, "bezel", bevel=0.0003)
    lid.to_object(collection, lid_matrix)

    screen = Part("screen")
    screen_w, screen_h = 0.2896, 0.1882
    screen.quad(0, -0.0039, 0.012 + screen_h / 2, screen_w, screen_h, "screen")
    screen.to_object(collection, lid_matrix)

    barrel = Part("laptop_hinge")
    barrel.box(0, 0, -0.0035, w - 0.06, 0.008, 0.007, "alu_dark", bevel=0.0035, segments=4, smooth=True)
    barrel.to_object(collection, place @ Matrix.Translation(hinge))


KEYBOARD_ROWS = [
    # (widths in units, colours: L light, D dark, A accent)
    ([1] * 16, "ADDDDLLLLDDDDLLD"),
    ([1] * 13 + [2, 1], "LLLLLLLLLLLLLDD"),
    ([1.5] + [1] * 12 + [1.5, 1], "DLLLLLLLLLLLLLD"),
    ([1.75] + [1] * 11 + [2.25, 1], "DLLLLLLLLLLLAD"),
    ([2.25] + [1] * 10 + [1.75, 1, 1], "DLLLLLLLLLLDDD"),
    ([1.25, 1.25, 1.25, 6.25, 1, 1, 1, 1, 1, 1], "DDDLDDDDDD"),
]


def build_keyboard(collection, at, yaw_deg):
    place = Matrix.Translation(Vector(at)) @ Matrix.Rotation(math.radians(yaw_deg), 4, "Z")
    width = 16 * U + 0.022
    depth = 6 * U + 0.022

    case = Part("keyboard_case")
    case.box(0, 0, 0, width, depth, 0.021, "alu_dark", bevel=0.006, segments=4, smooth=True)
    case.box(0, 0, 0.0195, width - 0.014, depth - 0.014, 0.0012, "keycap_dark")
    for fx in (-1, 1):
        for fy in (-1, 1):
            case.cylinder(fx * (width / 2 - 0.02), fy * (depth / 2 - 0.015), -0.002, 0.006, 0.002, "rubber", 16)
    case.to_object(collection, place)

    caps = Part("keyboard_keys")
    colours = {"L": "keycap_light", "D": "keycap_dark", "A": "keycap_accent"}
    y = depth / 2 - 0.011 - U / 2
    for widths, tones in KEYBOARD_ROWS:
        x = -width / 2 + 0.011
        for units, tone in zip(widths, tones):
            key_w = units * U
            caps.keycap(x + key_w / 2, y, 0.0205, key_w - 0.0026, U - 0.0026, 0.0085, colours[tone])
            x += key_w
        y -= U + (0.004 if widths == KEYBOARD_ROWS[0][0] else 0)
    caps.to_object(collection, place)
    return place


def build_mug(collection, at):
    x, y = at
    mug = Part("mug")
    r, h = 0.041, 0.096
    mug.cylinder(x, y, 0, r, h, "ceramic", segments=56, caps=False)
    inner = mug.cylinder(x, y, 0.006, r - 0.0035, h - 0.006, "ceramic", segments=56, caps=False)
    bmesh.ops.reverse_faces(mug.bm, faces=list({f for v in inner for f in v.link_faces}))
    # Rim joining the two walls, and the base.
    mug.cylinder(x, y, h - 0.0015, r, 0.0015, "ceramic", segments=56)
    mug.cylinder(x, y, 0, r - 0.001, 0.006, "ceramic", segments=56)
    mug.cylinder(x, y, 0.074, r - 0.0036, 0.001, "coffee", segments=56)
    mug.torus_arc(Vector((x + r + 0.004, y, h * 0.52)), 0.024, 0.0055, -math.pi / 2, math.pi / 2, "ceramic")
    mug.to_object(collection)


def build_cable(collection, keyboard_place, laptop_at):
    start = keyboard_place @ Vector((-0.12, 0.08, 0.012))
    end = Vector((laptop_at[0] - LAPTOP["w"] / 2 - 0.004, laptop_at[1] - 0.02, 0.007))
    cable = Part("cable")
    cable.tube(
        [
            start,
            start + Vector((-0.02, 0.05, -0.008)),
            Vector((start.x - 0.12, start.y + 0.07, 0.004)),
            Vector((end.x - 0.05, end.y - 0.05, 0.004)),
            end,
        ],
        0.0022,
        "rubber",
    )
    cable.to_object(collection)


# ------------------------------------------------------------------ run


def rebuild():
    collection = bpy.data.collections.get(COLLECTION)
    if collection:
        for obj in list(collection.objects):
            mesh = obj.data
            bpy.data.objects.remove(obj)
            if mesh and mesh.users == 0:
                bpy.data.meshes.remove(mesh)
    else:
        collection = bpy.data.collections.new(COLLECTION)
        bpy.context.scene.collection.children.link(collection)

    laptop_at = (-0.06, 0.12, 0.0)
    build_desk(collection)
    build_laptop(collection, laptop_at, yaw_deg=4)
    keyboard_place = build_keyboard(collection, (0.04, -0.14, 0.003), yaw_deg=-3)
    build_mug(collection, (0.36, 0.06))
    build_cable(collection, keyboard_place, laptop_at)
    return collection


def export(collection):
    os.makedirs(os.path.dirname(OUTPUT), exist_ok=True)
    for obj in bpy.context.scene.objects:
        obj.select_set(obj.name in collection.objects)
    return bpy.ops.export_scene.gltf(
        filepath=OUTPUT,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_cameras=False,
        export_lights=False,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )


def report(collection):
    lines, total = [], 0
    for obj in collection.objects:
        obj.data.calc_loop_triangles()
        count = len(obj.data.loop_triangles)
        total += count
        lines.append(f"{obj.name}: {count} tris")
    return total, lines


if __name__ == "__main__":
    built = rebuild()
    total, per_object = report(built)
    print("\n".join(per_object))
    print(f"total tris: {total}")
    if os.environ.get("PORTFOLIO_EXPORT", "1") == "1":
        print(export(built), OUTPUT)
