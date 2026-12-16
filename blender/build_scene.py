"""Builds the hero's scene in Blender, bakes its lighting and exports it.

Run headless from the repository root:

    blender -b -P blender/build_scene.py

A dark room: an oak desk on a concrete floor, a laptop and a desk lamp. Three
lights reach it: a spot overhead, the lamp's bulb and the laptop's display.
Each one is path traced on its own into a lightmap, so the page can mix them
live (the lamp flickers, the display wakes) and keep soft shadows and bounced
light that real-time lights would not give.

Outputs, under public/models:
    desk.glb                      geometry, materials and their textures
    light-<group>-<light>.webp    one lightmap per mesh group and light

Stages can be skipped while iterating, through environment variables:
    SCENE_BAKE=0      skip path tracing; encode the lightmaps from the cached bakes
    SCENE_EXPORT=0    do not write desk.glb
    SCENE_PREVIEW=dir render reference frames with Cycles into dir

Blender axes: metres, z up, the viewer in front at -y, the floor at z = 0.
Wood and concrete are scanned materials from Poly Haven (CC0), downloaded on
first run into blender/.cache.

Names three.js relies on: the objects "floor", "furniture" and "laptop" carry
a second UV set for their lightmaps and the custom property "lightScale"; the
materials "screen" and "bulb" are replaced at runtime.
"""

import json
import math
import os
import subprocess
import urllib.request

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = os.environ.get("PORTFOLIO_ROOT", os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT_DIR = os.path.join(ROOT, "public/models")
CACHE = os.path.join(ROOT, "blender/.cache")
COLLECTION = "PortfolioScene"

DESK_TOP = 0.74

# Plain materials: base colour (linear), metallic, roughness.
MATERIALS = {
    # Anodised black aluminium: mostly a dark satin surface, so it stays
    # partly diffuse and takes the baked light.
    "alu": ((0.036, 0.037, 0.041), 0.6, 0.4),
    "well": ((0.01, 0.01, 0.012), 0.2, 0.55),
    "key": ((0.009, 0.009, 0.01), 0.0, 0.62),
    "trackpad": ((0.03, 0.031, 0.035), 0.5, 0.28),
    "glass": ((0.004, 0.004, 0.005), 0.0, 0.06),
    "rubber": ((0.012, 0.012, 0.013), 0.0, 0.8),
    "steel": ((0.018, 0.018, 0.02), 0.3, 0.46),
    "paint": ((0.105, 0.33, 0.25), 0.0, 0.34),
    "shade_inner": ((0.82, 0.82, 0.8), 0.0, 0.5),
    "socket": ((0.75, 0.75, 0.73), 0.0, 0.4),
    "cable": ((0.035, 0.034, 0.033), 0.0, 0.85),
    "screen": ((0.0, 0.0, 0.0), 0.0, 0.08),
    "bulb": ((0.9, 0.88, 0.82), 0.0, 0.3),
}

# Scanned materials: Poly Haven asset, the size of one tile in metres, and
# the resolution kept for colour and for the normal and roughness maps.
SCANNED = {
    "oak": ("oak_veneer_01", 1.83, 2048, 1024),
    "beech": ("oak_veneer_02", 1.0, 1024, 512),
    "concrete": ("concrete_floor_worn_001", 3.0, 2048, 1024),
}

# Mesh groups, each with its own lightmap, and the lightmap's size in pixels.
GROUPS = {"floor": 1024, "furniture": 2048, "laptop": 1024}
LIGHTS = ("key", "lamp", "screen")
BAKE_SAMPLES = int(os.environ.get("SCENE_SAMPLES", "384"))

LAPTOP = dict(w=0.3557, d=0.2481, h=0.0118, lid_h=0.244, lid_t=0.0042, open_deg=108)
SCREEN = dict(w=0.3427, h=0.2215, top=0.006)


# ---------------------------------------------------------------- materials


def fetch(asset, kind, resolution):
    """A Poly Haven texture map, downloaded once."""
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, f"{asset}_{kind}_{resolution}.jpg")
    if not os.path.exists(path):
        agent = {"User-Agent": "scene-build/1.0"}
        listing = urllib.request.Request(f"https://api.polyhaven.com/files/{asset}", headers=agent)
        with urllib.request.urlopen(listing) as response:
            url = json.load(response)[kind][resolution]["jpg"]["url"]
        with urllib.request.urlopen(urllib.request.Request(url, headers=agent)) as response, open(path, "wb") as out:
            out.write(response.read())
    return path


def scanned_image(asset, kind, size, colour):
    image = bpy.data.images.load(fetch(asset, kind, "2k"))
    image.name = f"{asset}_{kind}"
    image.colorspace_settings.name = "sRGB" if colour else "Non-Color"
    if image.size[0] != size:
        image.scale(size, size)
    return image


def material(name):
    existing = bpy.data.materials.get(name)
    if existing:
        return existing
    mat = bpy.data.materials.new(name)
    mat.use_backface_culling = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")

    if name in SCANNED:
        asset, _tile, colour_size, detail_size = SCANNED[name]
        # Textures read the first UV set explicitly: while baking, the active
        # set is the lightmap's.
        uv = nodes.new("ShaderNodeUVMap")
        uv.uv_map = "UVMap"

        def texture(kind, size, colour):
            node = nodes.new("ShaderNodeTexImage")
            node.image = scanned_image(asset, kind, size, colour)
            links.new(uv.outputs["UV"], node.inputs["Vector"])
            return node

        links.new(texture("Diffuse", colour_size, True).outputs["Color"], bsdf.inputs["Base Color"])
        links.new(texture("Rough", detail_size, False).outputs["Color"], bsdf.inputs["Roughness"])
        bump = nodes.new("ShaderNodeNormalMap")
        bump.uv_map = "UVMap"
        links.new(texture("nor_gl", detail_size, False).outputs["Color"], bump.inputs["Color"])
        links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    else:
        colour, metallic, roughness = MATERIALS[name]
        bsdf.inputs["Base Color"].default_value = (*colour, 1)
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
    return mat


def set_emission(name, colour, strength):
    bsdf = next(n for n in material(name).node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Emission Color"].default_value = (*colour, 1)
    bsdf.inputs["Emission Strength"].default_value = strength


# ------------------------------------------------------------------ geometry


def rounded_rect(w, d, r, n):
    """Corner points of a rounded rectangle, counter-clockwise from above."""
    points = []
    for cx, cy, start in ((w / 2 - r, d / 2 - r, 0), (-w / 2 + r, d / 2 - r, 90), (-w / 2 + r, -d / 2 + r, 180), (w / 2 - r, -d / 2 + r, 270)):
        for i in range(n + 1):
            a = math.radians(start + 90 * i / n)
            points.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return points


class Part:
    """A mesh under construction: a bmesh, its material slots, a placement.

    `grain` is the local axis the wood grain follows on scanned materials.
    """

    def __init__(self, name, grain="x"):
        self.name = name
        self.grain = "xyz".index(grain)
        self.bm = bmesh.new()
        self.uv = self.bm.loops.layers.uv.new("UVMap")
        self.materials = []

    def slot(self, name):
        if name not in self.materials:
            self.materials.append(name)
        return self.materials.index(name)

    def _place(self, verts, matrix):
        if matrix is not None:
            bmesh.ops.transform(self.bm, matrix=matrix, verts=verts)

    def _paint(self, faces, mat):
        index = self.slot(mat)
        for f in faces:
            f.material_index = index
        return index

    def box(self, x, y, z, w, d, h, mat, bevel=0.0, segments=2, matrix=None):
        """Box centred on x/y, standing on z."""
        verts = bmesh.ops.create_cube(self.bm, size=1.0)["verts"]
        bmesh.ops.scale(self.bm, vec=Vector((w, d, h)), verts=verts)
        bmesh.ops.translate(self.bm, vec=Vector((x, y, z + h / 2)), verts=verts)
        index = self._paint({f for v in verts for f in v.link_faces}, mat)
        if bevel > 0:
            edges = list({e for v in verts for e in v.link_edges})
            result = bmesh.ops.bevel(self.bm, geom=edges, offset=bevel, segments=segments, affect="EDGES", clamp_overlap=True, material=index)
            verts = list({v for f in result["faces"] for v in f.verts} | {v for v in verts if v.is_valid})
        self._place(verts, matrix)

    def slab(self, x, y, z, w, d, h, r, mat, edge=0.0, edge_segments=3, corner_segments=8, matrix=None):
        """Rounded rectangle seen from above, extruded from z to z + h."""
        outline = rounded_rect(w, d, r, corner_segments)
        bottom = [self.bm.verts.new((x + px, y + py, z)) for px, py in outline]
        top = [self.bm.verts.new((x + px, y + py, z + h)) for px, py in outline]
        n = len(outline)
        caps = [self.bm.faces.new(top), self.bm.faces.new(list(reversed(bottom)))]
        sides = [self.bm.faces.new((bottom[i], bottom[(i + 1) % n], top[(i + 1) % n], top[i])) for i in range(n)]
        index = self._paint(caps + sides, mat)
        verts = set(bottom + top)
        if edge > 0:
            edges = list({e for f in caps for e in f.edges})
            result = bmesh.ops.bevel(self.bm, geom=edges, offset=edge, segments=edge_segments, affect="EDGES", clamp_overlap=True, material=index)
            verts = {v for v in verts if v.is_valid} | {v for f in result["faces"] for v in f.verts}
        self._place(list(verts), matrix)

    def rod(self, start, end, r, mat, segments=32, caps=True):
        """Cylinder between two points."""
        start, end = Vector(start), Vector(end)
        axis = end - start
        verts = bmesh.ops.create_cone(self.bm, cap_ends=caps, cap_tris=False, segments=segments, radius1=r, radius2=r, depth=axis.length)["verts"]
        self._paint({f for v in verts for f in v.link_faces}, mat)
        turn = Vector((0, 0, 1)).rotation_difference(axis.normalized()).to_matrix().to_4x4()
        self._place(verts, Matrix.Translation((start + end) / 2) @ turn)

    def lathe(self, profile, segments=64, matrix=None, flip=False):
        """Surface of revolution about z through (radius, z, material) points.

        Each point's material paints the band that starts there. Faces look
        away from the axis when the profile climbs in z; `flip` reverses that.
        """
        rings = []
        for radius, z, _ in profile:
            if radius < 1e-6:
                rings.append([self.bm.verts.new((0, 0, z))])
            else:
                rings.append([self.bm.verts.new((radius * math.cos(2 * math.pi * j / segments), radius * math.sin(2 * math.pi * j / segments), z)) for j in range(segments)])
        for i in range(len(profile) - 1):
            a, b = rings[i], rings[i + 1]
            index = self.slot(profile[i][2])
            for j in range(segments):
                k = (j + 1) % segments
                if len(a) == 1 and len(b) == 1:
                    continue
                if len(a) == 1:
                    loop = (a[0], b[k], b[j])
                elif len(b) == 1:
                    loop = (a[j], a[k], b[0])
                else:
                    loop = (a[j], a[k], b[k], b[j])
                face = self.bm.faces.new(tuple(reversed(loop)) if flip else loop)
                face.material_index = index
        self._place([v for ring in rings for v in ring], matrix)

    def sphere(self, centre, r, mat, segments=32):
        verts = bmesh.ops.create_uvsphere(self.bm, u_segments=segments, v_segments=segments // 2, radius=r)["verts"]
        self._paint({f for v in verts for f in v.link_faces}, mat)
        bmesh.ops.translate(self.bm, vec=Vector(centre), verts=verts)

    def tube(self, points, radius, mat, ring=10, samples=96):
        """A cable through the given points (Catmull-Rom)."""
        pts = [Vector(p) for p in points]

        def sample(t):
            n = len(pts) - 1
            i = min(int(t * n), n - 1)
            u = t * n - i
            p0, p1 = pts[max(i - 1, 0)], pts[i]
            p2, p3 = pts[i + 1], pts[min(i + 2, n)]
            return 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u**3)

        path = [sample(k / samples) for k in range(samples + 1)]
        rings = []
        for k, p in enumerate(path):
            tangent = (path[min(k + 1, samples)] - path[max(k - 1, 0)]).normalized()
            side = tangent.cross(Vector((0, 0, 1)))
            if side.length < 1e-4:
                side = Vector((1, 0, 0))
            side.normalize()
            normal = side.cross(tangent).normalized()
            rings.append([self.bm.verts.new(p + radius * (math.cos(2 * math.pi * j / ring) * side + math.sin(2 * math.pi * j / ring) * normal)) for j in range(ring)])
        index = self.slot(mat)
        for k in range(samples):
            for j in range(ring):
                face = self.bm.faces.new((rings[k][j], rings[k + 1][j], rings[k + 1][(j + 1) % ring], rings[k][(j + 1) % ring]))
                face.material_index = index

    def quad(self, x, y, z, w, h, mat):
        """Rectangle in the x/z plane facing -y, UVs 0..1 with v up."""
        corners = ((-w / 2, 0, -h / 2, 0, 0), (w / 2, 0, -h / 2, 1, 0), (w / 2, 0, h / 2, 1, 1), (-w / 2, 0, h / 2, 0, 1))
        verts = [self.bm.verts.new((x + cx, y + cy, z + cz)) for cx, cy, cz, _, _ in corners]
        face = self.bm.faces.new(verts)
        face.material_index = self.slot(mat)
        for loop, (_, _, _, u, v) in zip(face.loops, corners):
            loop[self.uv].uv = (u, v)

    def _project(self):
        """Box-projects the scanned materials at their real size."""
        for face in self.bm.faces:
            name = self.materials[face.material_index]
            if name not in SCANNED:
                continue
            tile = SCANNED[name][1]
            across = max(range(3), key=lambda i: abs(face.normal[i]))
            u_axis, v_axis = [i for i in range(3) if i != across]
            # The scans run their grain along v.
            if u_axis == self.grain:
                u_axis, v_axis = v_axis, u_axis
            for loop in face.loops:
                loop[self.uv].uv = (loop.vert.co[u_axis] / tile, loop.vert.co[v_axis] / tile)

    def to_object(self, collection, matrix=None):
        self.bm.normal_update()
        self._project()
        # Smooth shading, with creases past 35 degrees kept crisp.
        for face in self.bm.faces:
            face.smooth = True
        for edge in self.bm.edges:
            if len(edge.link_faces) == 2 and edge.calc_face_angle(0) > math.radians(35):
                edge.smooth = False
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


def activate(obj, others=()):
    bpy.ops.object.select_all(action="DESELECT")
    for o in (obj, *others):
        o.select_set(True)
    bpy.context.view_layer.objects.active = obj


def carve(target, cutter):
    """Subtracts `cutter` from `target`; the cut takes the cutter's material."""
    for slot in cutter.data.materials:
        if slot.name not in target.data.materials:
            target.data.materials.append(slot)
    modifier = target.modifiers.new("carve", "BOOLEAN")
    modifier.operation = "DIFFERENCE"
    modifier.solver = "EXACT"
    modifier.material_mode = "TRANSFER"
    modifier.object = cutter
    activate(target)
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    mesh = cutter.data
    bpy.data.objects.remove(cutter)
    bpy.data.meshes.remove(mesh)


def join(name, objects):
    activate(objects[0], objects[1:])
    bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = obj.data.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    # Flat faces stay flat next to their rounded edges.
    weighted = obj.modifiers.new("weighted_normals", "WEIGHTED_NORMAL")
    weighted.keep_sharp = True
    return obj


# -------------------------------------------------------------------- pieces


def build_floor(collection):
    size = 9.0
    floor = Part("floor")
    floor.box(0, 0, -0.05, size, size, 0.05, "concrete")
    obj = floor.to_object(collection)
    # The lightmap covers the top face edge to edge.
    lightmap = obj.data.uv_layers.new(name="Lightmap")
    for loop in obj.data.loops:
        co = obj.data.vertices[loop.vertex_index].co
        lightmap.data[loop.index].uv = (co.x / size + 0.5, co.y / size + 0.5)
    return obj


def build_desk(collection):
    w, d, t = 1.5, 0.72, 0.03
    top = Part("desk_top", grain="x")
    top.slab(0, 0, DESK_TOP - t, w, d, t, 0.012, "oak", edge=0.0025, edge_segments=3)

    # A black steel frame: four legs and the rails that tie them under the top.
    frame = Part("desk_frame")
    leg, inset, rail = 0.035, 0.07, 0.02
    lx, ly = w / 2 - inset, d / 2 - inset
    for sx in (-1, 1):
        for sy in (-1, 1):
            frame.box(sx * lx, sy * ly, 0, leg, leg, DESK_TOP - t, "steel", bevel=0.002)
    for sy in (-1, 1):
        frame.box(0, sy * ly, DESK_TOP - t - rail - 0.001, 2 * lx - leg, leg, rail, "steel", bevel=0.0015)
    for sx in (-1, 1):
        frame.box(sx * lx, 0, DESK_TOP - t - rail - 0.001, leg, 2 * ly - leg, rail, "steel", bevel=0.0015)
    return [top.to_object(collection), frame.to_object(collection)]


def laptop_keys(part, z):
    """The keyboard: six rows that add up to the same width."""
    rows = (
        [1.5] + [1] * 12 + [1],
        [1] * 13 + [1.5],
        [1.5] + [1] * 13,
        [1.75] + [1] * 11 + [1.75],
        [2.25] + [1] * 10 + [2.25],
        [1, 1, 1, 1.25, 5, 1.25, 1, 1, 1, 1],
    )
    span, gap, pitch = 0.272, 0.0026, 0.0182
    unit = span / 14.5
    y = 0.038 + 2.5 * pitch
    for row in rows:
        x = -span / 2
        for units in row:
            key_w = units * unit
            part.box(x + key_w / 2, y, z, key_w - gap, pitch - gap, 0.0009, "key", bevel=0.0004, segments=2)
            x += key_w
        y -= pitch


def build_laptop(collection, at):
    w, d, h = LAPTOP["w"], LAPTOP["d"], LAPTOP["h"]
    lift = 0.0012
    place = Matrix.Translation(Vector((at[0], at[1], DESK_TOP + lift)))

    base = Part("laptop_base")
    base.slab(0, 0, 0, w, d, h, 0.0115, "alu", edge=0.0016, edge_segments=3)
    base_obj = base.to_object(collection, place)
    # The keyboard sits in a shallow well cut into the top.
    well_depth = 0.0007
    well = Part("laptop_well")
    well.slab(0, 0.038, h - well_depth, 0.2795, 0.1135, 0.002, 0.003, "well")
    carve(base_obj, well.to_object(collection, place))

    detail = Part("laptop_detail")
    laptop_keys(detail, h - well_depth)
    detail.slab(0, -0.071, h - 0.00005, 0.16, 0.098, 0.00015, 0.004, "trackpad")
    for sx in (-1, 1):
        for sy in (-1, 1):
            detail.rod((sx * (w / 2 - 0.03), sy * (d / 2 - 0.022), -lift), (sx * (w / 2 - 0.03), sy * (d / 2 - 0.022), 0.0002), 0.007, "rubber", segments=20)
    # The hinge barrel, and the lid tilted back about it.
    hinge = Vector((0, d / 2 - 0.0035, h + 0.0012))
    detail.rod(hinge + Vector((-(w / 2 - 0.028), 0, 0)), hinge + Vector((w / 2 - 0.028, 0, 0)), 0.0052, "well", segments=24)
    detail_obj = detail.to_object(collection, place)

    tilt = math.radians(LAPTOP["open_deg"] - 90)
    lid_place = place @ Matrix.Translation(hinge) @ Matrix.Rotation(-tilt, 4, "X")
    lid_h, lid_t = LAPTOP["lid_h"], LAPTOP["lid_t"]
    # Built lying flat, then stood up: its inner face looks at -y.
    stand = Matrix.Rotation(math.radians(90), 4, "X")
    lid = Part("laptop_lid")
    lid.slab(0, lid_h / 2, -lid_t / 2, w, lid_h, lid_t, 0.0115, "alu", edge=0.0012, edge_segments=3, matrix=stand)
    lid.slab(0, lid_h / 2, lid_t / 2, w - 0.0036, lid_h - 0.0036, 0.0003, 0.0098, "glass", matrix=stand)
    lid_obj = lid.to_object(collection, lid_place)

    screen = Part("screen")
    centre = lid_h - SCREEN["top"] - SCREEN["h"] / 2
    screen.quad(0, -lid_t / 2 - 0.00045, centre, SCREEN["w"], SCREEN["h"], "screen")
    screen_obj = screen.to_object(collection, lid_place)
    return [base_obj, detail_obj, lid_obj], screen_obj


def build_lamp(collection, at, yaw_deg):
    """A wooden desk lamp with a painted metal shade, leaning towards -x."""
    place = Matrix.Translation(Vector((at[0], at[1], DESK_TOP))) @ Matrix.Rotation(math.radians(yaw_deg), 4, "Z")
    objects = []

    wood = Part("lamp_wood", grain="z")
    base_r, base_h, pole_r = 0.078, 0.026, 0.0105
    round_off = [(base_r - 0.006 * (1 - math.cos(a)), base_h - 0.006 * (1 - math.sin(a)), "beech") for a in (math.radians(18 * i) for i in range(6))]
    wood.lathe([(0, 0, "beech"), (base_r, 0, "beech"), *round_off, (0, base_h, "beech")], segments=72)
    knuckle = Vector((0, 0, 0.315))
    wood.rod((0, 0, base_h - 0.002), knuckle - Vector((0, 0, 0.012)), pole_r, "beech")
    objects.append(wood.to_object(collection, place))

    lean = Vector((-math.cos(math.radians(35)), 0, math.sin(math.radians(35))))
    arm_end = knuckle + lean * 0.205
    arm = Part("lamp_arm", grain="x")
    arm.rod((0.012, 0, 0), (0.205, 0, 0), pole_r, "beech")
    arm_turn = Vector((1, 0, 0)).rotation_difference(lean).to_matrix().to_4x4()
    objects.append(arm.to_object(collection, place @ Matrix.Translation(knuckle) @ arm_turn))

    # The joint: a painted barrel across the arm, tightened by a wing nut.
    metal = Part("lamp_metal")
    metal.rod(knuckle + Vector((0, -0.019, 0)), knuckle + Vector((0, 0.019, 0)), 0.017, "paint", segments=40)
    metal.rod(knuckle + Vector((0, -0.031, 0)), knuckle + Vector((0, -0.019, 0)), 0.0055, "paint", segments=20)
    for turn in (25, -25):
        wing = Matrix.Translation(knuckle + Vector((0, -0.029, 0))) @ Matrix.Rotation(math.radians(turn), 4, "Y")
        metal.box(0.009, 0, -0.005, 0.014, 0.003, 0.011, "paint", bevel=0.0012, matrix=wing)
        metal.box(-0.009, 0, -0.005, 0.014, 0.003, 0.011, "paint", bevel=0.0012, matrix=wing)
    objects.append(metal.to_object(collection, place))

    # The shade, modelled about its own axis pointing down (-z): a wooden cap,
    # a neck, and a bell that opens to the rim. The inside is white.
    neck_r, rim_r, neck, bell, wall = 0.031, 0.082, 0.075, 0.09, 0.0015
    outer = [(0, 0.022, "beech"), (0.016, 0.0215, "beech"), (0.0225, 0.018, "beech"), (0.024, 0.012, "beech"), (0.024, 0.0, "paint"), (neck_r, 0.0, "paint"), (neck_r, -neck, "paint")]
    steps = 16
    for i in range(1, steps + 1):
        t = i / steps
        outer.append((neck_r + (rim_r - neck_r) * math.sin(t * math.pi / 2) ** 0.85, -neck - bell * t, "paint"))
    inner = [(rim_r - wall, -neck - bell, "shade_inner")]
    for i in range(steps - 1, -1, -1):
        t = i / steps
        inner.append((neck_r - wall + (rim_r - neck_r) * math.sin(t * math.pi / 2) ** 0.85, -neck - bell * t - wall * (1 - t), "shade_inner"))
    inner.append((0, -neck - wall, "shade_inner"))
    shade = Part("lamp_shade", grain="z")
    shade.lathe(outer + inner, segments=72, flip=True)
    bulb_at = Vector((0, 0, -neck - 0.036))
    shade.rod((0, 0, -neck - wall), (0, 0, -neck - 0.016), 0.014, "socket", segments=24)

    aim = Vector((-math.cos(math.radians(52)), 0, -math.sin(math.radians(52))))
    shade_top = arm_end - aim * 0.035
    shade_turn = Vector((0, 0, -1)).rotation_difference(aim).to_matrix().to_4x4()
    shade_place = place @ Matrix.Translation(shade_top) @ shade_turn
    objects.append(shade.to_object(collection, shade_place))

    bulb = Part("bulb")
    bulb.sphere(bulb_at, 0.024, "bulb")
    bulb_obj = bulb.to_object(collection, shade_place)

    # The flex leaves the base at the back, crosses the desk and drops behind it.
    back = place @ Vector((0.07, 0.03, 0.006))
    edge_y = 0.36
    cable = Part("lamp_cable")
    cable.tube(
        [
            back,
            back + Vector((0.05, 0.05, -0.003)),
            Vector((back.x + 0.02, edge_y - 0.05, DESK_TOP + 0.003)),
            Vector((back.x - 0.01, edge_y + 0.004, DESK_TOP - 0.004)),
            Vector((back.x - 0.02, edge_y + 0.012, DESK_TOP - 0.2)),
            Vector((back.x - 0.03, edge_y + 0.02, 0.2)),
            Vector((back.x - 0.01, edge_y + 0.06, 0.004)),
            Vector((back.x + 0.3, edge_y + 0.5, 0.003)),
            Vector((back.x + 0.9, edge_y + 1.3, 0.003)),
        ],
        0.0026,
        "cable",
    )
    objects.append(cable.to_object(collection))
    return objects, bulb_obj, shade_place @ bulb_at, (shade_place.to_3x3() @ Vector((0, 0, -1))).normalized()


# --------------------------------------------------------------------- scene


def reset():
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj)
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.lights, bpy.data.cameras):
        for item in list(block):
            block.remove(item)
    collection = bpy.data.collections.get(COLLECTION) or bpy.data.collections.new(COLLECTION)
    if collection.name not in bpy.context.scene.collection.children:
        bpy.context.scene.collection.children.link(collection)
    return collection


def unwrap_lightmap(obj):
    """A second UV set with every face on its own patch of the lightmap."""
    layer = obj.data.uv_layers.new(name="Lightmap")
    obj.data.uv_layers.active = layer
    activate(obj)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.004, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    obj.data.uv_layers.active = obj.data.uv_layers["UVMap"]


def build():
    collection = reset()
    floor = build_floor(collection)
    desk = build_desk(collection)
    laptop_parts, screen = build_laptop(collection, (-0.02, -0.07))
    lamp_parts, bulb, bulb_at, lamp_aim = build_lamp(collection, (0.5, 0.15), yaw_deg=32)

    furniture = join("furniture", desk + lamp_parts)
    laptop = join("laptop", laptop_parts)
    for obj in (furniture, laptop):
        unwrap_lightmap(obj)
    for obj in (screen, bulb):
        activate(obj)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    # The bulb is a glowing shape for the camera only: its light comes from
    # the point light at its centre.
    bulb.visible_shadow = False
    bulb.visible_diffuse = False
    return dict(floor=floor, furniture=furniture, laptop=laptop, screen=screen, bulb=bulb, bulb_at=bulb_at, lamp_aim=lamp_aim)


def build_lights(scene):
    def add(name, kind, location):
        data = bpy.data.lights.new(name, kind)
        obj = bpy.data.objects.new(name, data)
        obj.location = location
        bpy.context.scene.collection.objects.link(obj)
        return obj

    def aim(obj, target):
        obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()

    # The pool of light in the middle of the room.
    key = add("key", "SPOT", (0.2, -0.45, 4.4))
    aim(key, (0, -0.05, DESK_TOP))
    key.data.spot_size = math.radians(50)
    key.data.spot_blend = 0.8
    key.data.shadow_soft_size = 0.14
    key.data.energy = 190
    key.data.color = (0.9, 0.96, 1.0)

    lamp = add("lamp", "POINT", scene["bulb_at"])
    lamp.data.shadow_soft_size = 0.022
    lamp.data.energy = 9
    lamp.data.color = (1.0, 0.63, 0.32)

    # The display, as a panel of light just in front of the glass.
    screen_obj = scene["screen"]
    corners = [screen_obj.matrix_world @ v.co for v in screen_obj.data.vertices]
    centre = sum(corners, Vector()) / 4
    normal = (corners[1] - corners[0]).cross(corners[3] - corners[0]).normalized()
    if normal.y > 0:
        normal = -normal
    screen = add("screen", "AREA", centre + normal * 0.002)
    screen.data.shape = "RECTANGLE"
    screen.data.size = SCREEN["w"]
    screen.data.size_y = SCREEN["h"]
    screen.data.energy = 1.6
    screen.data.color = (0.78, 0.87, 1.0)
    screen.rotation_euler = normal.to_track_quat("-Z", "Y").to_euler()
    scene["screen_centre"], scene["screen_normal"] = centre, normal
    return dict(key=key, lamp=lamp, screen=screen)


def setup_cycles():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "METAL"
        prefs.get_devices()
        for device in prefs.devices:
            device.use = True
        scene.cycles.device = "GPU"
    except Exception as error:  # noqa: BLE001 - any failure means CPU rendering
        print("GPU unavailable, rendering on the CPU:", error)
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 4
    world = bpy.data.worlds.new("black") if not scene.world else scene.world
    scene.world = world
    world.use_nodes = True
    background = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    background.inputs["Strength"].default_value = 0.0


# ---------------------------------------------------------------------- bake


def lightmap_path(group, light, extension="webp"):
    return os.path.join(OUT_DIR, f"light-{group}-{light}.{extension}")


def raw_path(group, light):
    return os.path.join(CACHE, f"bake-{group}-{light}.npy")


def bake(scene, lights):
    """Path traces each light alone into each group's lightmap.

    The raw results are kept in the cache, so the encoding can be redone
    without tracing again.
    """
    cycles = bpy.context.scene.cycles
    cycles.samples = BAKE_SAMPLES
    for group, size in GROUPS.items():
        obj = scene[group]
        image = bpy.data.images.new(f"bake_{group}", size, size, alpha=False, float_buffer=True)
        image.colorspace_settings.name = "Non-Color"
        targets = []
        for slot in obj.data.materials:
            node = slot.node_tree.nodes.new("ShaderNodeTexImage")
            node.image = image
            slot.node_tree.nodes.active = node
            targets.append((slot, node))
        activate(obj)
        for light in LIGHTS:
            for name, light_obj in lights.items():
                light_obj.hide_render = name != light
            bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, margin=8, margin_type="EXTEND", use_clear=True, uv_layer="Lightmap")
            pixels = np.empty(size * size * 4, dtype=np.float32)
            image.pixels.foreach_get(pixels)
            np.save(raw_path(group, light), pixels.reshape(size, size, 4)[:, :, :3].astype(np.float16))
            print(f"baked {group}/{light}")
        for slot, node in targets:
            slot.node_tree.nodes.remove(node)
        bpy.data.images.remove(image)
    for light_obj in lights.values():
        light_obj.hide_render = False


def despeckle(image):
    """Replaces each texel by the median of its 3x3 block: removes fireflies."""
    padded = np.pad(image, ((1, 1), (1, 1), (0, 0)), mode="edge")
    h, w = image.shape[:2]
    stack = np.stack([padded[dy : dy + h, dx : dx + w] for dy in range(3) for dx in range(3)])
    return np.median(stack, axis=0)


def encode():
    """Writes the lightmaps as 8-bit WebP, square-root encoded per light.

    Returns each light's scale: the radiance its brightest stored value means.
    A light's scale comes from the surfaces it reaches across the room (the
    floor and the laptop), so the few texels right next to a source, such as
    the inside of the lamp's shade, clip to white rather than squeeze
    everything else into the bottom of the range.
    """
    os.makedirs(OUT_DIR, exist_ok=True)
    baked = {(group, light): despeckle(np.load(raw_path(group, light)).astype(np.float32)) for group in GROUPS for light in LIGHTS}
    scales = {}
    rng = np.random.default_rng(7)
    for light in LIGHTS:
        reach = np.concatenate([baked[group, light].max(axis=2).ravel() for group in ("floor", "laptop")])
        everywhere = np.concatenate([baked[group, light].max(axis=2).ravel() for group in GROUPS])
        reach, everywhere = reach[reach > 1e-5], everywhere[everywhere > 1e-5]
        scales[light] = float(np.percentile(reach, 99.8) * 1.6)
        marks = ", ".join(f"p{q} {np.percentile(everywhere, q):.3f}" for q in (50, 90, 97, 99, 99.9))
        print(f"{light}: {marks}, max {everywhere.max():.2f}, scale {scales[light]:.4f}, clipped {np.mean(everywhere > scales[light]) * 100:.2f}%")
        for group, size in GROUPS.items():
            # What is too bright to store is scaled down whole, so it clips to
            # the light's own colour instead of to white.
            level = baked[group, light] / scales[light]
            level = level / np.maximum(level.max(axis=2, keepdims=True), 1.0)
            value = np.sqrt(np.clip(level, 0.0, 1.0))
            # Half a step of noise before rounding hides banding in the dark.
            value = np.clip(value + (rng.random(value.shape, dtype=np.float32) - 0.5) / 255.0, 0.0, 1.0)
            rgba = np.concatenate([value, np.ones((size, size, 1), dtype=np.float32)], axis=2)
            image = bpy.data.images.new(f"encoded_{group}_{light}", size, size, alpha=False)
            image.colorspace_settings.name = "Non-Color"
            image.pixels.foreach_set(rgba.ravel())
            png = lightmap_path(group, light, "png")
            image.filepath_raw = png
            image.file_format = "PNG"
            image.save()
            bpy.data.images.remove(image)
            subprocess.run(["cwebp", "-quiet", "-q", "92", "-m", "6", "-sharp_yuv", png, "-o", lightmap_path(group, light)], check=True)
            os.remove(png)
    return scales


# ------------------------------------------------------------ preview, export


def preview(scene, directory):
    """Reference frames straight from the path tracer, to judge the page against."""
    os.makedirs(directory, exist_ok=True)
    render = bpy.context.scene.render
    render.resolution_x, render.resolution_y = 1440, 900
    bpy.context.scene.cycles.samples = 160
    bpy.context.scene.view_settings.view_transform = "AgX"
    set_emission("bulb", (1.0, 0.72, 0.42), 60)
    set_emission("screen", (0.78, 0.87, 1.0), 2.5)
    camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    bpy.context.scene.collection.objects.link(camera)
    bpy.context.scene.camera = camera
    camera.data.sensor_fit = "VERTICAL"
    shots = {
        "opening": ((-1.25, -4.7, 1.72), (0.02, 0, 0.98), 27),
        "desk": ((-0.55, -1.7, 1.28), (0.05, 0, 0.9), 34),
        "close": ((-0.1, -0.75, 1.02), (0.0, 0, 0.86), 40),
    }
    for name, (position, target, fov) in shots.items():
        camera.location = position
        camera.rotation_euler = (Vector(target) - Vector(position)).to_track_quat("-Z", "Y").to_euler()
        camera.data.angle = math.radians(fov)
        render.filepath = os.path.join(directory, f"{name}.png")
        bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(camera)
    set_emission("bulb", (0, 0, 0), 0)
    set_emission("screen", (0, 0, 0), 0)


def export(scene, lights, scales):
    for group in GROUPS:
        scene[group]["lightScale"] = [scales[light] for light in LIGHTS]
    # Where the lights are, for the highlights three.js draws live. Blender
    # axes; the page converts.
    key = lights["key"]
    scene["floor"]["keyAt"] = list(key.location)
    scene["floor"]["keyAim"] = list(key.matrix_world.to_3x3() @ Vector((0, 0, -1)))
    scene["bulb"]["aim"] = list(scene["lamp_aim"])
    bpy.ops.object.select_all(action="DESELECT")
    for name in (*GROUPS, "screen", "bulb"):
        scene[name].select_set(True)
    path = os.path.join(OUT_DIR, "desk.glb")
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_cameras=False,
        export_lights=False,
        export_extras=True,
        export_image_format="WEBP",
        export_image_quality=82,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_draco_position_quantization=16,
        export_draco_texcoord_quantization=14,
    )
    return path


def report(scene):
    for name in (*GROUPS, "screen", "bulb"):
        mesh = scene[name].data
        mesh.calc_loop_triangles()
        print(f"{name}: {len(mesh.loop_triangles)} tris")
    print("screen centre", tuple(round(c, 4) for c in scene["screen_centre"]), "normal", tuple(round(c, 4) for c in scene["screen_normal"]))
    print("bulb", tuple(round(c, 4) for c in scene["bulb_at"]), "aim", tuple(round(c, 4) for c in scene["lamp_aim"]))


if __name__ == "__main__":
    built = build()
    scene_lights = build_lights(built)
    setup_cycles()
    report(built)
    if os.environ.get("SCENE_BAKE", "1") == "1":
        bake(built, scene_lights)
    if os.environ.get("SCENE_PREVIEW"):
        preview(built, os.environ["SCENE_PREVIEW"])
    if os.environ.get("SCENE_EXPORT", "1") == "1":
        print("exported", export(built, scene_lights, encode()))
