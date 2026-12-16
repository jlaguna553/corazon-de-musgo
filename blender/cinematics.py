# -*- coding: utf-8 -*-
"""Cinemáticas de Corazón de Musgo renderizadas con Blender 5.2 (EEVEE).

Uso:
  blender --background --factory-startup --python blender/cinematics.py -- intro
  blender --background --factory-startup --python blender/cinematics.py -- boss
  ... --preview 60,120 --scale 60 --out <carpeta>

Cada frame se renderiza por separado con transforms actualizados por Python
(sin keyframes) para máxima compatibilidad entre versiones de Blender.
El bloom, color, lluvia y rótulos se añaden después con PIL (post_cinematics.py).
"""
import bpy
import bmesh
import math
import random
import os
import sys
import time
from mathutils import Vector

FPS = 24
RES_X, RES_Y = 1280, 720
HERE = os.path.dirname(os.path.abspath(__file__))
PROJECT = os.path.dirname(HERE)
FRAME_ROOT = os.path.join(PROJECT, "blender_frames")

SCN = None
MATS = {}


def reset_scene():
    global SCN, MATS
    MATS = {}
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scn = bpy.context.scene
    scn.render.engine = "BLENDER_EEVEE"
    scn.render.resolution_x = RES_X
    scn.render.resolution_y = RES_Y
    scn.render.resolution_percentage = 100
    scn.render.fps = FPS
    scn.render.image_settings.file_format = "PNG"
    scn.render.image_settings.color_mode = "RGB"
    scn.render.image_settings.compression = 20
    scn.render.film_transparent = False
    try:
        scn.eevee.taa_render_samples = 24
    except Exception:
        pass
    for vt in ("Standard", "AgX", "Filmic"):
        try:
            scn.view_settings.view_transform = vt
            break
        except Exception:
            continue
    for look in ("None", "AgX - Medium High Contrast", "Medium High Contrast"):
        try:
            scn.view_settings.look = look
            break
        except Exception:
            continue
    w = bpy.data.worlds.new("World")
    scn.world = w
    w.use_nodes = True
    SCN = scn
    return scn


# ---------------------------------------------------------------------------
# Materiales
# ---------------------------------------------------------------------------
def _principled(mat):
    mat.use_nodes = True
    nt = mat.node_tree
    for n in list(nt.nodes):
        if n.type == "BSDF_PRINCIPLED":
            return nt, n
    n = nt.nodes.new("ShaderNodeBsdfPrincipled")
    out = nt.nodes.get("Material Output")
    if out:
        nt.links.new(n.outputs[0], out.inputs[0])
    return nt, n


def mat_basic(name, color, rough=0.85, metallic=0.0, emit=None, emit_strength=0.0, alpha=None):
    key = ("b", name)
    if key in MATS:
        return MATS[key]
    m = bpy.data.materials.new(name)
    nt, b = _principled(m)
    b.inputs["Base Color"].default_value = (color[0], color[1], color[2], 1.0)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metallic
    if emit is not None:
        b.inputs["Emission Color"].default_value = (emit[0], emit[1], emit[2], 1.0)
        b.inputs["Emission Strength"].default_value = emit_strength
    if alpha is not None:
        b.inputs["Alpha"].default_value = alpha
        try:
            m.surface_render_method = "BLENDED"
        except Exception:
            pass
    MATS[key] = m
    return m


def mat_noise(name, c1, c2, scale=1.8, rough=0.9, metallic=0.0, detail=4.0, emit=None, emit_strength=0.0, c3=None):
    key = ("n", name)
    if key in MATS:
        return MATS[key]
    m = bpy.data.materials.new(name)
    nt, b = _principled(m)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metallic
    if emit is not None:
        b.inputs["Emission Color"].default_value = (emit[0], emit[1], emit[2], 1.0)
        b.inputs["Emission Strength"].default_value = emit_strength
    tex = nt.nodes.new("ShaderNodeTexNoise")
    tex.inputs["Scale"].default_value = scale
    tex.inputs["Detail"].default_value = detail
    tex.inputs["Roughness"].default_value = 0.62
    tc = nt.nodes.new("ShaderNodeTexCoord")
    nt.links.new(tc.outputs["Object"], tex.inputs["Vector"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.34
    ramp.color_ramp.elements[0].color = (c1[0], c1[1], c1[2], 1.0)
    ramp.color_ramp.elements[1].position = 0.70
    ramp.color_ramp.elements[1].color = (c2[0], c2[1], c2[2], 1.0)
    if c3 is not None:
        e = ramp.color_ramp.elements.new(0.92)
        e.color = (c3[0], c3[1], c3[2], 1.0)
    nt.links.new(tex.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], b.inputs["Base Color"])
    MATS[key] = m
    return m


# ---------------------------------------------------------------------------
# Primitivas
# ---------------------------------------------------------------------------
def _new_obj(name, bm, mat, parent=None, smooth_shade=True, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if mat is not None:
        me.materials.append(mat)
    if smooth_shade and len(me.polygons):
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.update()
    ob = bpy.data.objects.new(name, me)
    SCN.collection.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = rot
    ob.scale = scale
    if parent is not None:
        ob.parent = parent
    return ob


def add_ico(name, loc, radius, mat, sub=2, scale=(1, 1, 1), rot=(0, 0, 0), parent=None):
    bm = bmesh.new()
    try:
        bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=radius)
    except TypeError:
        bmesh.ops.create_icosphere(bm, subdivisions=sub, diameter=radius)
    return _new_obj(name, bm, mat, parent, True, loc, rot, scale)


def add_uv(name, loc, radius, mat, seg=20, rings=12, scale=(1, 1, 1), rot=(0, 0, 0), parent=None):
    bm = bmesh.new()
    try:
        bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=radius)
    except TypeError:
        bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, diameter=radius)
    return _new_obj(name, bm, mat, parent, True, loc, rot, scale)


def add_cone(name, loc, r1, r2, depth, mat, vertices=14, scale=(1, 1, 1), rot=(0, 0, 0), parent=None):
    bm = bmesh.new()
    try:
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=vertices, radius1=r1, radius2=r2, depth=depth)
    except TypeError:
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=vertices, diameter1=r1 * 2, diameter2=r2 * 2, depth=depth)
    return _new_obj(name, bm, mat, parent, True, loc, rot, scale)


def add_cyl(name, loc, radius, depth, mat, vertices=16, scale=(1, 1, 1), rot=(0, 0, 0), parent=None):
    return add_cone(name, loc, radius, radius, depth, mat, vertices=vertices, scale=scale, rot=rot, parent=parent)


def add_cube(name, loc, scale, mat, rot=(0, 0, 0), parent=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    return _new_obj(name, bm, mat, parent, False, loc, rot, scale)


def add_plane(name, loc, size, mat, rot=(0, 0, 0), parent=None):
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=size * 0.5)
    return _new_obj(name, bm, mat, parent, False, loc, rot, (1, 1, 1))


def add_tube(name, pts, radius, mat, radii=None, resolution=12, bevel_res=2, parent=None):
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.resolution_u = resolution
    cu.bevel_depth = radius
    cu.bevel_resolution = bevel_res
    cu.fill_mode = "FULL"
    sp = cu.splines.new("NURBS")
    sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        sp.points[i].co = (p[0], p[1], p[2], 1.0)
        if radii:
            sp.points[i].radius = radii[i]
    sp.use_endpoint_u = True
    sp.order_u = min(4, len(pts))
    ob = bpy.data.objects.new(name, cu)
    SCN.collection.objects.link(ob)
    if mat is not None:
        cu.materials.append(mat)
    if parent is not None:
        ob.parent = parent
    return ob


def add_empty(name, loc=(0, 0, 0), parent=None):
    ob = bpy.data.objects.new(name, None)
    ob.empty_display_size = 0.3
    ob.location = loc
    SCN.collection.objects.link(ob)
    if parent is not None:
        ob.parent = parent
    return ob


def add_light(name, kind, loc, color, energy, radius=0.5, rot=(0, 0, 0), spot=None):
    data = bpy.data.lights.new(name, kind)
    data.color = color
    data.energy = energy
    if kind == "POINT":
        data.shadow_soft_size = radius
    if kind == "AREA":
        data.size = radius
    if kind == "SPOT" and spot:
        data.spot_size = spot
        data.shadow_soft_size = radius
    if kind == "SUN":
        data.angle = math.radians(8)
    ob = bpy.data.objects.new(name, data)
    ob.location = loc
    ob.rotation_euler = rot
    SCN.collection.objects.link(ob)
    return ob


def add_camera(loc, look_at, lens=32.0):
    cam_data = bpy.data.cameras.new("Camera")
    cam_data.lens = lens
    cam = bpy.data.objects.new("Camera", cam_data)
    cam.location = loc
    SCN.collection.objects.link(cam)
    SCN.camera = cam
    aim_camera(cam, look_at)
    return cam


def aim_camera(cam, target):
    loc = Vector(cam.location)
    d = Vector(target) - loc
    cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()


def ease(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def clamp01(t):
    return max(0.0, min(1.0, t))


def lerp(a, b, t):
    return a + (b - a) * t


def vlerp(a, b, t):
    return (lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t))


# ---------------------------------------------------------------------------
# Elementos reutilizables
# ---------------------------------------------------------------------------
def make_tree(name, x, y, h=4.0, spread=1.4, rng=None, foliage_mats=None, trunk_mat=None, bare=False, lean=0.0):
    rng = rng or random.Random(hash(name) & 0xFFFF)
    pts = [
        (x, y, 0.0),
        (x + rng.uniform(-0.15, 0.15) + lean * 0.25, y + rng.uniform(-0.1, 0.15), h * 0.35),
        (x + rng.uniform(-0.28, 0.28) + lean * 0.6, y + rng.uniform(-0.2, 0.25), h * 0.68),
    ]
    add_tube(name + "_trunk", pts, 0.16, trunk_mat, radii=[1.5, 1.0, 0.55], resolution=8, bevel_res=2)
    # raíces
    for s in (-1, 1):
        add_tube(
            f"{name}_root{s}",
            [(x, y, 0.12), (x + s * 0.35, y - 0.1, 0.05), (x + s * 0.75, y - 0.22 * rng.uniform(0.5, 1), 0.02)],
            0.075,
            trunk_mat,
            radii=[1.3, 0.8, 0.3],
            resolution=6,
            bevel_res=1,
        )
    top = pts[-1]

    # ramas
    branches = []
    nb = rng.randint(2, 3)
    for b in range(nb):
        ang = rng.uniform(-1.0, 1.0) + (b * 1.7)
        bx = top[0] + math.cos(ang) * spread * 0.65
        by = top[1] + math.sin(ang) * spread * 0.45
        bz = top[2] + rng.uniform(0.45, 0.9) + 0.3 * spread * 0.4
        branches.append((bx, by, bz))
        add_tube(
            f"{name}_br{b}",
            [(top[0], top[1], top[2] - 0.3), (lerp(top[0], bx, 0.5), lerp(top[1], by, 0.5), lerp(top[2], bz, 0.55)), (bx, by, bz)],
            0.085,
            trunk_mat,
            radii=[1.0, 0.65, 0.28],
            resolution=8,
            bevel_res=1,
        )
    if not bare and foliage_mats:
        blobs = []
        for i in range(6):
            if i < len(branches):
                cx, cy, cz = branches[i]
            else:
                cx, cy, cz = top
            cx += rng.uniform(-0.35, 0.35) * spread
            cy += rng.uniform(-0.3, 0.3) * spread
            cz += rng.uniform(0.05, 0.75) * spread
            r = rng.uniform(0.72, 1.15) * spread
            m = foliage_mats[rng.randrange(len(foliage_mats))]
            add_ico(f"{name}_leaf{i}", (cx, cy, cz), r, m, sub=2, scale=(1.0, rng.uniform(0.85, 1.05), rng.uniform(0.7, 0.9)))
        # copa principal
        add_ico(
            f"{name}_crown",
            (top[0], top[1], top[2] + spread * 0.9),
            spread * 1.15,
            foliage_mats[0],
            sub=2,
            scale=(1.05, 1.0, 0.75),
        )


def make_grass_patch(rng, count, center, radius, mats, hmin=0.22, hmax=0.5):
    for i in range(count):
        a = rng.uniform(0, math.tau)
        r = math.sqrt(rng.random()) * radius
        x = center[0] + math.cos(a) * r
        y = center[1] + math.sin(a) * r
        h = rng.uniform(hmin, hmax)
        m = mats[rng.randrange(len(mats))]
        add_cone(
            f"grass_{i}",
            (x, y, h * 0.5),
            rng.uniform(0.03, 0.06),
            0.0,
            h,
            m,
            vertices=3,
            rot=(rng.uniform(-0.25, 0.25), rng.uniform(-0.25, 0.25), rng.uniform(0, 3.14)),
        )


def make_flowers(rng, count, center, radius, mats, cluster=1):
    for i in range(count):
        a = rng.uniform(0, math.tau)
        r = math.sqrt(rng.random()) * radius
        cx = center[0] + math.cos(a) * r
        cy = center[1] + math.sin(a) * r
        for j in range(cluster):
            x = cx + rng.uniform(-0.08, 0.08)
            y = cy + rng.uniform(-0.08, 0.08)
            h = rng.uniform(0.16, 0.34)
            add_cyl(f"fstem_{i}_{j}", (x, y, h * 0.5), 0.012, h, mats["stem"], vertices=4)
            m = mats[rng.choice(["a", "b", "c", "d"])]
            add_ico(f"flw_{i}_{j}", (x, y, h + 0.02), rng.uniform(0.045, 0.075), m, sub=1, scale=(1, 1, 0.7))




def make_golden_tree(name, x, y, height=16.0, canopy=4.2, rng=None, glow=1.0, leaves=True):
    """Árbol de Aurora: tronco colosal, ramas abiertas y copa dorada radiante."""
    rng = rng or random.Random(hash(name) & 0xFFFF)
    trunk = mat_noise("gtree_trunk_" + name, (0.05, 0.06, 0.045), (0.17, 0.17, 0.11), scale=1.6)
    gold_a = mat_noise("gtree_goldA", (0.52, 0.29, 0.06), (0.92, 0.58, 0.16), scale=0.75, emit=(1.0, 0.62, 0.18), emit_strength=0.62 * glow)
    gold_b = mat_noise("gtree_goldB", (0.78, 0.44, 0.09), (1.0, 0.82, 0.36), scale=0.9, emit=(1.0, 0.76, 0.28), emit_strength=0.9 * glow)
    gold_c = mat_noise("gtree_goldC", (0.38, 0.20, 0.05), (0.74, 0.44, 0.12), scale=0.8, emit=(0.9, 0.52, 0.14), emit_strength=0.35 * glow)
    leaf_m = mat_basic("gtree_leaf", (1.0, 0.86, 0.42), emit=(1.0, 0.82, 0.36), emit_strength=5.6 * glow)
    unit = height / 16.0
    pts = [(x, y, 0.0), (x + 0.3 * unit, y + 0.1 * unit, height * 0.24), (x - 0.25 * unit, y + 0.28 * unit, height * 0.46), (x + 0.15 * unit, y, height * 0.64)]
    add_tube(name + "_trunk", pts, 0.34 * unit, trunk, radii=[1.75, 1.2, 0.78, 0.5], resolution=10, bevel_res=3)
    for s in (-1, 1):
        add_tube(f"{name}_root{s}", [(x, y, 0.45 * unit), (x + s * 0.9 * unit, y - 0.3 * unit, 0.16 * unit), (x + s * 1.8 * unit, y - 0.65 * unit, 0.03)], 0.17 * unit, trunk, radii=[1.2, 0.8, 0.3], resolution=6, bevel_res=2)
    top = pts[-1]
    tips = []
    for i in range(7):
        a = i / 7.0 * math.tau + 0.35
        rr = canopy * (0.62 + 0.26 * (i % 2))
        ez = height * (0.78 + 0.075 * (i % 3))
        ex, ey = x + math.cos(a) * rr, y + math.sin(a) * rr
        add_tube(f"{name}_br{i}", [top, (top[0] + math.cos(a) * rr * 0.55, top[1] + math.sin(a) * rr * 0.55, height * 0.62 + height * 0.09), (ex, ey, ez)], 0.185 * unit, trunk, radii=[1.0, 0.66, 0.3], resolution=8, bevel_res=2)
        tips.append((ex, ey, ez))
    # masa oscura bajo la copa para dar volumen
    for i in range(7):
        a = rng.uniform(0, math.tau)
        rr = rng.uniform(0.1, 0.65) * canopy
        add_ico(f"{name}_under{i}", (x + math.cos(a) * rr, y + math.sin(a) * rr, height * 0.71 + rng.uniform(-0.1, 0.1) * height), canopy * rng.uniform(0.42, 0.62), gold_c, sub=2, scale=(1.05, 1.05, 0.72))
    for i in range(34):
        if i < len(tips):
            bx, by, bz = tips[i]
        else:
            a = rng.uniform(0, math.tau)
            rr = rng.uniform(0.08, 0.98) * canopy * 1.15
            bx, by, bz = x + math.cos(a) * rr, y + math.sin(a) * rr, height * (0.77 + rng.uniform(0.0, 0.25))
        r = canopy * rng.uniform(0.26, 0.48)
        mat_i = gold_a if i % 3 == 0 else (gold_b if i % 3 == 1 else gold_c if i % 5 == 0 else gold_a)
        add_ico(f"{name}_can{i}", (bx, by, bz), r, mat_i, sub=2, scale=(1.0, 1.05, 0.82))
    if leaves:
        for i in range(int(120 * canopy / 4.2)):
            a = rng.uniform(0, math.tau)
            rr = rng.uniform(0.15, 1.32) * canopy
            bx, by, bz = x + math.cos(a) * rr, y + math.sin(a) * rr, height * (0.72 + rng.uniform(0.0, 0.32))
            add_ico(f"{name}_leaf{i}", (bx, by, bz), rng.uniform(0.045, 0.105) * unit * 1.5, leaf_m, sub=0)
    add_light(name + "_light", "POINT", (x, y - canopy * 0.4, height * 0.8), (1.0, 0.72, 0.35), 520.0 * unit * glow, radius=canopy * 0.8)


# ---------------------------------------------------------------------------
# Escena 1: INTRODUCCIÓN
# ---------------------------------------------------------------------------
def build_intro():
    scn = reset_scene()
    rng = random.Random(1214)
    # Mundo y niebla base
    bg = scn.world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (0.018, 0.05, 0.075, 1.0)
    bg.inputs[1].default_value = 0.55

    # Materiales
    m_ground = mat_noise("ground", (0.035, 0.10, 0.055), (0.07, 0.17, 0.085), scale=0.55, c3=(0.10, 0.16, 0.08))
    m_path = mat_noise("path", (0.20, 0.13, 0.07), (0.33, 0.22, 0.12), scale=1.6)
    m_trunk = mat_noise("trunk", (0.035, 0.03, 0.03), (0.10, 0.085, 0.07), scale=3.0)
    m_trunk_pale = mat_noise("trunk_pale", (0.22, 0.20, 0.16), (0.42, 0.36, 0.27), scale=3.0)
    fol_green = [mat_noise("fol_g1", (0.015, 0.075, 0.045), (0.045, 0.17, 0.085), scale=0.8), mat_noise("fol_g2", (0.02, 0.085, 0.06), (0.06, 0.19, 0.10), scale=0.9)]
    fol_deep = [mat_noise("fol_d1", (0.012, 0.045, 0.055), (0.03, 0.10, 0.085), scale=0.8), mat_noise("fol_d2", (0.02, 0.05, 0.075), (0.05, 0.10, 0.12), scale=0.9)]
    fol_violet = [mat_noise("fol_v1", (0.05, 0.025, 0.10), (0.12, 0.06, 0.20), scale=0.9), mat_noise("fol_v2", (0.035, 0.03, 0.11), (0.09, 0.06, 0.17), scale=0.8)]
    m_cream = mat_noise("cream", (0.55, 0.46, 0.30), (0.86, 0.77, 0.55), scale=2.4)
    m_door = mat_basic("door", (0.015, 0.012, 0.02), rough=0.9)
    m_gold_emit = mat_basic("shard", (1.0, 0.7, 0.25), emit=(1.0, 0.7, 0.26), emit_strength=6.5)
    m_flag_red = mat_basic("flag_red", (0.55, 0.07, 0.08), rough=0.7)
    m_flag_gold = mat_basic("flag_gold", (0.85, 0.55, 0.12), rough=0.6, emit=(0.9, 0.55, 0.12), emit_strength=1.2)
    m_stem = mat_basic("stem", (0.05, 0.16, 0.07), rough=0.9)
    m_flower_a = mat_basic("fl_a", (1.0, 0.9, 0.75), emit=(1.0, 0.82, 0.55), emit_strength=1.5)
    m_flower_b = mat_basic("fl_b", (0.66, 0.42, 0.95), emit=(0.58, 0.34, 0.95), emit_strength=1.35)
    m_flower_pink = mat_basic("fl_pink", (1.0, 0.4, 0.52), emit=(1.0, 0.3, 0.42), emit_strength=1.4)
    m_fly_gold = mat_basic("fly_gold", (1.0, 0.8, 0.4), emit=(1.0, 0.74, 0.32), emit_strength=5.2)
    m_fly_teal = mat_basic("fly_teal", (0.4, 1.0, 0.8), emit=(0.32, 1.0, 0.72), emit_strength=4.4)
    m_fly_pink = mat_basic("fly_pink", (1.0, 0.6, 0.8), emit=(1.0, 0.48, 0.72), emit_strength=4.0)
    m_grass_mats = [mat_basic("gr1", (0.05, 0.17, 0.07), rough=0.9), mat_basic("gr2", (0.08, 0.23, 0.10), rough=0.9), mat_basic("gr3", (0.10, 0.19, 0.07), rough=0.9)]

    # Suelo
    add_plane("ground", (0, 4, 0), 90, m_ground)
    # sendero (tubo de tierra ligeramente elevado)
    path_pts = [(-4.2, -9.5, 0.02), (-3.2, -5.2, 0.02), (-2.1, -2.2, 0.02), (-1.0, 0.8, 0.02), (-0.25, 3.6, 0.02), (0.0, 5.4, 0.02)]
    add_tube("path", path_pts, 0.52, m_path, radii=[1.0, 1.05, 1.0, 0.9, 0.82, 0.7], resolution=16, bevel_res=2)

    # Santuario
    S = (0.0, 7.2, 0.0)
    add_cyl("shrine_base", (S[0], S[1], 0.18), 2.15, 0.42, m_cream, vertices=24)
    add_cyl("shrine_band", (S[0], S[1], 0.47), 1.95, 0.2, mat_noise("cream2", (0.5, 0.42, 0.26), (0.8, 0.71, 0.5), scale=2.4), vertices=24)
    dome = add_uv("shrine_dome", (S[0], S[1], 0.55), 1.9, m_cream, seg=28, rings=14)
    # media cúpula: conservar hemisferio superior
    for v in dome.data.vertices:
        if v.co.z < -0.02:
            v.co.z = -0.02
        v.co.z *= 0.92
    # nervaduras
    for k in range(6):
        a = k / 6.0 * math.tau
        pts = []
        for j in range(6):
            t = j / 5.0
            rr = 1.9 * math.sin(t * math.pi * 0.5)
            zz = 0.55 + 1.75 * math.cos(t * math.pi * 0.5) * 0.92
            pts.append((S[0] + math.sin(a) * rr, S[1] + math.cos(a) * rr, zz))
        add_tube(f"rib_{k}", pts, 0.06, m_trunk_pale, radii=[0.6, 0.8, 1.0, 0.9, 0.7, 0.5], resolution=8, bevel_res=1)
    # remate
    add_uv("shrine_top", (S[0], S[1], 2.42), 0.3, m_cream, seg=14, rings=8, scale=(1, 1, 0.9))
    add_cone("shrine_spire", (S[0], S[1], 2.85), 0.22, 0.0, 0.7, m_gold_emit, vertices=8)
    # entrada (arco oscuro)
    add_cube("door", (S[0], S[1] - 1.88, 0.98), (0.95, 0.28, 1.25), m_door)
    add_cyl("door_arch", (S[0], S[1] - 1.88, 1.6), 0.48, 0.28, m_door, vertices=20, rot=(math.pi / 2, 0, 0))
    # banderines
    add_cone("flag1", (S[0] - 1.15, S[1] - 1.92, 1.25), 0.26, 0.0, 0.5, m_flag_red, vertices=3, rot=(0, 0, 0), scale=(1, 0.12, 1))
    add_cone("flag2", (S[0] + 1.18, S[1] - 1.92, 1.2), 0.24, 0.0, 0.46, m_flag_gold, vertices=3, rot=(0, 0, 0), scale=(1, 0.12, 1))
    add_tube("shrine_rope", [(-1.7, S[1] - 1.98, 1.36), (-0.6, S[1] - 2.06, 1.16), (0.6, S[1] - 2.06, 1.16), (1.7, S[1] - 1.98, 1.34)], 0.035, mat_basic("rope", (0.32, 0.22, 0.12), rough=0.8), resolution=8, bevel_res=1)
    # luz cálida del santuario
    door_light = add_light("door_light", "POINT", (S[0], S[1] - 2.25, 1.15), (1.0, 0.55, 0.24), 420.0, radius=0.35)
    add_ico("door_orb", (S[0], S[1] - 1.98, 1.02), 0.16, m_fly_gold, sub=1, scale=(1, 0.4, 1.3))

    # Esquirlas flotantes
    shards = []
    for i in range(16):
        a = i * 2.39996 + 0.5
        rr = 0.75 + (i % 5) * 0.42
        x = S[0] + math.cos(a) * rr
        y = S[1] + math.sin(a) * rr * 0.75
        z = 3.15 + (i % 4) * 0.42 + (i % 3) * 0.22
        ob = add_ico(f"shard_{i}", (x, y, z), 0.16, m_gold_emit, sub=1, scale=(0.62, 0.62, 1.25))
        shards.append({"ob": ob, "x": x, "y": y, "z": z, "ph": i * 0.9, "rot": i * 0.7})
    shard_light = add_light("shard_light", "POINT", (S[0], S[1] - 0.5, 4.2), (1.0, 0.72, 0.35), 260.0, radius=0.8)

    # Árboles
    trees = [
        ("t1", -5.0, -2.6, 5.2, 1.6, fol_green, m_trunk, 0.0),
        ("t2", 4.6, -2.2, 4.7, 1.5, fol_deep, m_trunk, 0.0),
        ("t3", -4.3, 2.4, 5.6, 1.7, fol_violet, m_trunk, 0.0),
        ("t4", 4.1, 2.8, 5.0, 1.6, fol_green, m_trunk, 0.0),
        ("t5", -2.6, 7.6, 5.8, 1.71, fol_deep, m_trunk, 0.0),
        ("t6", 2.7, 8.0, 5.4, 1.6, fol_green, m_trunk, 0.0),
        ("t7", -6.8, 8.8, 5.4, 1.8, fol_deep, m_trunk, 0.0),
        ("t8", 6.4, 9.2, 5.2, 1.75, fol_violet, m_trunk, 0.0),
        ("t9", 0.6, 12.5, 6.6, 2.0, fol_deep, m_trunk, 0.0),
        ("t10", -3.2, 11.0, 5.4, 1.9, fol_violet, m_trunk, 0.0),
    ]
    for name, x, y, h, sp, fol, tr, lean in trees:
        make_tree(name, x, y, h=h, spread=sp, rng=rng, foliage_mats=fol, trunk_mat=tr, lean=lean)
    # bosque lejano y colinas para cerrar el horizonte
    far_trees = [(-12, 11, 6.6, 2.3, fol_violet), (-4.5, 17, 7.0, 2.5, fol_deep), (0, 19, 7.4, 2.6, fol_deep), (4.5, 18.5, 6.8, 2.5, fol_violet), (13, 10, 6.4, 2.3, fol_violet), (-15, 3, 6.4, 2.3, fol_deep), (15.5, 2.5, 6.2, 2.2, fol_deep)]
    for i, (x, y, h, sp, fol) in enumerate(far_trees):
        make_tree(f"far{i}", x, y, h=h, spread=sp, rng=rng, foliage_mats=fol, trunk_mat=m_trunk)
    m_hill = mat_basic("hill", (0.010, 0.030, 0.038), rough=1.0)
    for i, (x, y, r) in enumerate([(-15, 26, 7.0), (-7, 30, 8.0), (2, 32, 9.0), (11, 29, 8.0), (18, 24, 7.0)]):
        add_ico(f"hill{i}", (x, y, r * 0.12), r, m_hill, sub=2, scale=(1.6, 1.0, 0.42))
    # Árbol de Aurora asomando sobre el bosque
    make_golden_tree("intro_aurora", -8.8, 15.4, height=13.0, canopy=3.2, rng=rng, glow=0.95)
    make_golden_tree("intro_aurora2", 10.2, 20.0, height=9.5, canopy=2.3, rng=rng, glow=0.6, leaves=False)

    # Flores y hierba
    fl_mats = {"a": m_flower_a, "b": m_flower_b, "c": m_flower_pink, "d": m_flower_b, "stem": m_stem}
    make_grass_patch(rng, 260, (0, 1.5), 10.5, m_grass_mats)
    make_flowers(rng, 60, (-3.0, -2.5), 3.2, fl_mats, cluster=2)
    make_flowers(rng, 55, (2.8, -1.5), 3.0, fl_mats, cluster=2)
    make_flowers(rng, 55, (0.0, 4.0), 3.2, fl_mats, cluster=2)
    make_flowers(rng, 45, (-2.6, 4.6), 2.2, fl_mats, cluster=2)
    make_flowers(rng, 45, (2.6, 5.0), 2.4, fl_mats, cluster=2)

    # Luciérnagas
    flies = []
    fly_mats = [m_fly_gold, m_fly_gold, m_fly_teal, m_fly_pink]
    for i in range(62):
        x = rng.uniform(-5.0, 5.0)
        y = rng.uniform(-4.0, 8.5)
        z = rng.uniform(0.5, 3.6)
        ob = add_ico(f"fly_{i}", (x, y, z), rng.uniform(0.018, 0.036), fly_mats[i % len(fly_mats)], sub=1)
        flies.append({"ob": ob, "x": x, "y": y, "z": z, "ph": rng.uniform(0, 6.28), "sp": rng.uniform(0.5, 1.3)})

    # ---- Nara (espalda/camino al santuario)
    nara = add_empty("nara_root", (-3.0, -3.4, 0.0))
    m_cloak = mat_noise("nara_cloak", (0.38, 0.02, 0.035), (0.72, 0.065, 0.075), scale=2.5, rough=0.75)
    m_cloak_dark = mat_basic("nara_cloak_dark", (0.20, 0.012, 0.02), rough=0.85)
    m_mask = mat_basic("nara_mask", (0.92, 0.86, 0.72), rough=0.4, emit=(0.9, 0.82, 0.65), emit_strength=0.5)
    m_dark = mat_basic("nara_dark", (0.03, 0.025, 0.035), rough=0.85)
    m_gold = mat_basic("nara_gold", (0.9, 0.62, 0.22), rough=0.35, metallic=0.8)
    m_blade = mat_basic("blade", (0.8, 0.82, 0.85), rough=0.25, metallic=0.9)
    # capa (dos capas: manto corto sobre capa larga) y capucha
    nara_cloak = add_cone("nara_cloak", (0, 0, 0.62), 0.58, 0.14, 1.12, m_cloak, vertices=16, scale=(1.0, 0.74, 1.0), parent=nara)
    add_cone("nara_mantle", (0, 0.01, 1.0), 0.42, 0.2, 0.46, m_cloak_dark, vertices=16, scale=(1.0, 0.78, 1.0), parent=nara)
    add_ico("nara_back_gem", (0, 0.335, 1.04), 0.06, m_gold, sub=1, scale=(0.8, 0.4, 1.2), parent=nara)
    nara_hood = add_uv("nara_hood", (0, 0.03, 1.28), 0.26, m_cloak, seg=16, rings=10, scale=(1.0, 0.95, 1.1), parent=nara)
    nara_head = add_uv("nara_head", (0, -0.11, 1.24), 0.185, m_mask, seg=16, rings=10, parent=nara)
    # ojos oscuros en la máscara (se ven de lado)
    for s in (-1, 1):
        add_uv(f"nara_eye{s}", (0.07 * s, -0.27, 1.25), 0.035, m_dark, seg=8, rings=6, scale=(1, 0.5, 1.5), parent=nara)
    # trenza/coleta
    nara_tail = add_tube(
        "nara_tail",
        [(0, 0.18, 1.22), (-0.1, 0.42, 1.1), (-0.16, 0.66, 0.86)],
        0.075,
        m_cloak_dark,
        radii=[1.2, 0.9, 0.35],
        resolution=8,
        bevel_res=2,
        parent=nara,
    )
    # piernas
    nara_legs = []
    for s in (-1, 1):
        leg = add_cone(f"nara_leg{s}", (0.12 * s, 0.0, 0.18), 0.07, 0.05, 0.38, m_dark, vertices=8, parent=nara)
        nara_legs.append(leg)
    # espada a la espalda
    sword = add_cube("nara_sword", (-0.16, 0.3, 0.82), (0.055, 0.035, 0.95), m_blade, rot=(0.15, 0.35, 0.1), parent=nara)
    add_cube("nara_guard", (-0.02, 0.225, 1.27), (0.22, 0.06, 0.06), m_gold, rot=(0.15, 0.35, 0.1), parent=nara)
    add_cube("nara_hilt", (0.13, 0.15, 1.5), (0.05, 0.05, 0.24), m_cloak_dark, rot=(0.15, 0.35, 0.1), parent=nara)
    # broche dorado en la espalda/cuello
    add_ico("nara_clasp", (0, 0.24, 1.02), 0.085, m_gold, sub=1, parent=nara)

    # Luces principales
    moon = add_light("moon", "SUN", (0, 0, 10), (0.55, 0.75, 1.0), 2.6, rot=(math.radians(52), math.radians(-18), math.radians(150)))
    rim = add_light("rim", "AREA", (4.5, 3.5, 5.5), (0.55, 0.85, 1.0), 700.0, radius=4.0, rot=(math.radians(55), 0, math.radians(130)))
    fill = add_light("fill", "AREA", (-3.5, -5.5, 3.6), (1.0, 0.62, 0.42), 260.0, radius=3.5, rot=(math.radians(62), 0, math.radians(-40)))
    # bloqueo de luz puntual de esquirlas
    shard_light.data.energy = 260.0

    cam = add_camera((2.7, -8.2, 1.35), (0.1, 5.5, 2.35), lens=30.0)

    # Recorrido de Nara (puntos en el suelo, hacia el santuario)
    nara_path = [(-3.1, -3.9), (-2.5, -2.3), (-1.8, -0.4), (-1.15, 1.7), (-0.65, 3.35)]

    def sample_path(pts, t):
        n = len(pts) - 1
        ft = max(0.0, min(0.9999, t)) * n
        i = int(ft)
        f = ft - i
        f = f * f * (3 - 2 * f)
        a, b = pts[i], pts[i + 1]
        return (lerp(a[0], b[0], f), lerp(a[1], b[1], f))

    def update(f, t):
        dur = 252 / FPS  # 10.5 s
        tt = t / dur
        # cámara: travelling suave hacia el santuario
        e = ease(clamp01(tt))
        cpos = vlerp((2.7, -8.3, 1.30), (0.9, -5.15, 2.05), e)
        cpos = (cpos[0] + math.sin(t * 0.6) * 0.06, cpos[1], cpos[2] + math.sin(t * 0.45) * 0.035)
        cam.location = cpos
        target = vlerp((0.0, 5.2, 2.05), (-0.6, 7.2, 3.3), e)
        aim_camera(cam, target)

        # Nara camina hacia el santuario
        p = sample_path(nara_path, ease(clamp01((tt - 0.02) / 0.92)))
        p2 = sample_path(nara_path, ease(clamp01((tt - 0.02) / 0.92 + 0.012)))
        dx, dy = p2[0] - p[0], p2[1] - p[1]
        if abs(dx) + abs(dy) > 1e-5:
            nara.rotation_euler = (0, 0, math.atan2(-dx, dy))
        walk = t * 7.2
        bob = abs(math.sin(walk)) * 0.035
        nara.location = (p[0], p[1], bob)
        nara_legs[0].rotation_euler = (math.sin(walk) * 0.55, 0, 0)
        nara_legs[1].rotation_euler = (-math.sin(walk) * 0.55, 0, 0)
        nara_cloak.rotation_euler = (math.sin(walk * 0.5) * 0.05, 0, math.sin(walk * 0.5 + 1) * 0.06)
        nara_hood.rotation_euler = (0, math.sin(walk * 0.5) * 0.04, 0)
        nara_tail.rotation_euler = (0, 0, math.sin(walk * 0.5) * 0.25)

        # esquirlas flotando
        for s in shards:
            s["ob"].location = (s["x"], s["y"], s["z"] + math.sin(t * 1.3 + s["ph"]) * 0.12)
            s["ob"].rotation_euler = (0, math.sin(t * 0.7 + s["ph"]) * 0.25, s["rot"] + t * 0.7)
        shard_light.data.energy = 240.0 + 60.0 * math.sin(t * 2.2)
        door_light.data.energy = 400.0 + 55.0 * math.sin(t * 3.1)

        # luciérnagas
        for fl in flies:
            fl["ob"].location = (
                fl["x"] + math.sin(t * 0.7 * fl["sp"] + fl["ph"]) * 0.55,
                fl["y"] + math.cos(t * 0.55 * fl["sp"] + fl["ph"] * 1.3) * 0.45,
                fl["z"] + math.sin(t * 0.9 * fl["sp"] + fl["ph"] * 0.7) * 0.35,
            )
            sc = 0.7 + 0.5 * (0.5 + 0.5 * math.sin(t * 4.0 * fl["sp"] + fl["ph"]))
            fl["ob"].scale = (sc, sc, sc)

        # vela/espada a la espalda estable
        sword.rotation_euler = (0.15, 0.35, 0.1)

    return update, 252


# ---------------------------------------------------------------------------
# Escena 2: INTRO DEL JEFE
# ---------------------------------------------------------------------------
def build_boss():
    scn = reset_scene()
    rng = random.Random(777)
    bg = scn.world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (0.008, 0.022, 0.036, 1.0)
    bg.inputs[1].default_value = 0.38

    # Materiales
    m_ground = mat_noise("b_ground", (0.018, 0.04, 0.038), (0.04, 0.085, 0.07), scale=0.7, c3=(0.05, 0.10, 0.08))
    m_rock = [mat_noise("rock0", (0.07, 0.12, 0.11), (0.17, 0.25, 0.22), scale=1.5), mat_noise("rock1", (0.05, 0.09, 0.085), (0.12, 0.19, 0.17), scale=1.9), mat_noise("rock2", (0.085, 0.13, 0.11), (0.2, 0.27, 0.22), scale=1.3)]
    m_moss = [mat_noise("moss0", (0.07, 0.22, 0.09), (0.16, 0.36, 0.15), scale=1.4), mat_noise("moss1", (0.05, 0.18, 0.10), (0.11, 0.30, 0.14), scale=1.8)]
    m_antler = mat_noise("antler", (0.045, 0.04, 0.035), (0.13, 0.11, 0.085), scale=3.0)
    m_socket = mat_basic("socket", (0.004, 0.004, 0.006), rough=0.9)
    m_eye = mat_basic("eye", (1.0, 0.03, 0.015), emit=(1.0, 0.035, 0.015), emit_strength=0.0)
    m_core = mat_basic("core", (0.25, 1.0, 0.72), emit=(0.16, 0.95, 0.66), emit_strength=3.4)
    m_flower_mats = [
        mat_basic("bf1", (1.0, 0.35, 0.55), emit=(1.0, 0.28, 0.48), emit_strength=1.7),
        mat_basic("bf2", (0.3, 0.95, 0.78), emit=(0.25, 0.95, 0.74), emit_strength=1.7),
        mat_basic("bf3", (1.0, 0.78, 0.3), emit=(1.0, 0.72, 0.25), emit_strength=1.8),
        mat_basic("bf4", (0.62, 0.4, 0.95), emit=(0.58, 0.35, 0.95), emit_strength=1.6),
    ]
    m_stone = mat_noise("stone", (0.04, 0.07, 0.08), (0.11, 0.16, 0.17), scale=2.2)
    m_rune = mat_basic("rune", (1.0, 0.25, 0.2), emit=(1.0, 0.2, 0.15), emit_strength=3.5)
    m_glow_teal = mat_basic("gteal", (0.35, 0.95, 0.8), emit=(0.3, 0.95, 0.78), emit_strength=5.0)
    m_trunk = mat_noise("b_trunk", (0.012, 0.02, 0.022), (0.045, 0.06, 0.06), scale=3.0)
    m_bare = [mat_noise("barefol", (0.01, 0.03, 0.035), (0.03, 0.06, 0.065), scale=0.9)]
    m_cloak = mat_noise("bn_cloak", (0.36, 0.02, 0.035), (0.70, 0.06, 0.07), scale=2.5, rough=0.75)
    m_mask = mat_basic("bn_mask", (0.9, 0.84, 0.7), rough=0.4, emit=(0.85, 0.78, 0.6), emit_strength=0.6)
    m_dark = mat_basic("bn_dark", (0.03, 0.025, 0.035), rough=0.85)
    m_blade = mat_basic("bn_blade", (0.8, 0.82, 0.85), rough=0.25, metallic=0.9)
    m_gold = mat_basic("bn_gold", (0.9, 0.62, 0.22), rough=0.35, metallic=0.8)
    m_grass = [mat_basic("bgr1", (0.02, 0.07, 0.06), rough=0.9), mat_basic("bgr2", (0.03, 0.10, 0.075), rough=0.9)]

    # Suelo
    add_plane("ground", (0, 0, 0), 90, m_ground)

    # Anillo de runas en el suelo
    for rr, rad in ((4.0, 0.035), (2.5, 0.025)):
        pts = [(math.cos(a) * rr, math.sin(a) * rr, 0.025) for a in [i / 40.0 * math.tau for i in range(40)]]
        add_tube(f"ring_{rr}", pts + [pts[0]], rad, m_glow_teal, radii=None, resolution=4, bevel_res=1)

    # Piedras del claro con glifos rojos (dejando abierta la entrada frente a la cámara)
    for i in range(9):
        a = i / 9.0 * math.tau + 0.35
        rr = 5.2 + (i % 2) * 0.7
        x, y = math.cos(a) * rr, math.sin(a) * rr * 0.9 - 0.4
        if y < -2.4:
            continue
        h = rng.uniform(2.4, 3.6)
        add_ico(f"menhir_{i}", (x, y, h * 0.48), 0.62, m_stone, sub=2, scale=(0.85, 0.75, h / 1.15), rot=(rng.uniform(-0.08, 0.08), rng.uniform(0, 3), rng.uniform(-0.08, 0.08)))
        # glifo: ojos rojos
        for s in (-1, 1):
            add_ico(f"glyph_{i}_{s}", (x - 0.16 + 0.17 * (s + 1) * 2 - 0.17, y - 0.48, h * 0.62), 0.055, m_rune, sub=1)
        add_ico(f"glyph_eye_{i}", (x, y - 0.5, h * 0.5), 0.10, m_rune, sub=1, scale=(1.4, 0.4, 0.5))

    # Árboles oscuros del fondo
    for i, (x, y, h, sp) in enumerate([(-6.8, 3.6, 5.6, 1.9), (6.9, 4.0, 5.8, 1.9), (-4.4, 7.4, 6.2, 2.1), (4.8, 7.7, 6.0, 2.0), (-8.2, -1.2, 5.0, 1.7), (8.3, -0.6, 5.2, 1.8), (0.5, 10.0, 6.8, 2.2)]):
        make_tree(f"bt{i}", x, y, h=h, spread=sp, rng=rng, foliage_mats=m_bare, trunk_mat=m_trunk)

    # Árbol de Aurora lejano, asomando tras el bosque negro
    make_golden_tree("boss_aurora", 11.0, 23.0, height=14.5, canopy=3.5, rng=rng, glow=0.62)

    # Hierba y hongos luminosos
    make_grass_patch(rng, 180, (0, -0.5), 8.0, m_grass, hmin=0.16, hmax=0.36)
    for i in range(46):
        a = rng.uniform(0, math.tau)
        r = rng.uniform(1.2, 4.6)
        x, y = math.cos(a) * r, math.sin(a) * r - 0.3
        add_ico(f"bglow_{i}", (x, y, rng.uniform(0.06, 0.14)), rng.uniform(0.035, 0.07), m_glow_teal, sub=1, scale=(1, 1, 1.3))

    # ------------------------------------------------------------ JEFE
    root = add_empty("boss_root", (0.0, 0.9, 0.0))
    tilt = add_empty("boss_tilt", (0, 0, 0), parent=root)

    def B(ob):
        ob.parent = tilt
        return ob

    # cuerpo principal (rocas)
    B(add_ico("b_body", (0, 0.1, 1.55), 1.55, m_rock[0], sub=2, scale=(1.28, 1.02, 1.02)))
    # placas y fragmentos rocosos para romper la silueta
    for i, (cx, cy, cz, cr, mi) in enumerate([
        (-0.95, -1.02, 2.0, 0.34, 2), (0.92, -1.05, 1.95, 0.36, 1), (-0.55, -1.22, 2.72, 0.26, 0),
        (0.62, -1.18, 2.66, 0.3, 2), (-1.72, -0.42, 1.72, 0.42, 1), (1.72, -0.42, 1.66, 0.44, 0),
        (0.0, -1.28, 0.86, 0.44, 1), (-0.72, -1.16, 1.05, 0.3, 0), (0.74, -1.14, 1.1, 0.3, 2),
        (-1.15, 0.3, 3.28, 0.3, 0), (1.1, 0.35, 3.3, 0.28, 1), (0.2, -0.2, 3.5, 0.3, 2),
    ]):
        B(add_ico(f"b_chunk{i}", (cx, cy, cz), cr, m_rock[mi], sub=1, scale=(1.0, 0.8, 1.0), rot=(i * 0.7, i * 0.4, 0)))
    # colmillos de piedra
    m_tooth = mat_basic("tooth", (0.42, 0.40, 0.30), rough=0.6)
    for i, (tx, ty, tz) in enumerate([(-0.42, -1.36, 1.75), (-0.16, -1.42, 1.7), (0.16, -1.42, 1.7), (0.42, -1.36, 1.75)]):
        B(add_cone(f"b_tooth{i}", (tx, ty, tz), 0.1, 0.0, 0.34, m_tooth, vertices=6, rot=(math.pi * 0.9, 0, 0)))
    B(add_ico("b_sideL", (-1.35, 0.1, 1.38), 0.95, m_rock[1], sub=2, scale=(1.05, 1.0, 1.0)))
    B(add_ico("b_sideR", (1.35, 0.1, 1.38), 0.95, m_rock[2], sub=2, scale=(1.05, 1.0, 1.0)))
    B(add_ico("b_back", (0, 0.95, 1.95), 1.15, m_rock[1], sub=2, scale=(1.1, 0.9, 1.0)))
    B(add_ico("b_hump", (0, 0.45, 2.75), 1.05, m_rock[0], sub=2, scale=(1.18, 0.95, 0.82)))
    B(add_ico("b_head", (0, -0.42, 2.55), 0.88, m_rock[2], sub=2, scale=(1.15, 0.9, 0.8)))
    B(add_ico("b_brow", (0, -0.95, 2.92), 0.55, m_rock[0], sub=2, scale=(1.5, 0.55, 0.42), rot=(0.18, 0, 0)))
    B(add_ico("b_jaw", (0, -1.02, 1.78), 0.6, m_rock[1], sub=2, scale=(1.45, 0.7, 0.55)))

    # musgo superior
    B(add_ico("m0", (0, 0.35, 3.34), 1.05, m_moss[0], sub=2, scale=(1.3, 0.95, 0.38)))
    B(add_ico("m1", (-1.45, 0.05, 2.96), 0.66, m_moss[1], sub=2, scale=(1.1, 1.0, 0.42)))
    B(add_ico("m2", (1.42, 0.1, 3.03), 0.66, m_moss[0], sub=2, scale=(1.1, 1.0, 0.42)))
    B(add_ico("m3", (0, -0.5, 3.22), 0.72, m_moss[1], sub=2, scale=(1.3, 0.6, 0.35)))
    B(add_ico("m4", (0, 1.25, 2.92), 0.75, m_moss[1], sub=2, scale=(1.2, 0.8, 0.45)))

    # flores y brotes luminosos
    for i in range(14):
        a = rng.uniform(0, math.tau)
        r = rng.uniform(0.2, 1.5)
        x = math.cos(a) * r
        y = 0.3 + math.sin(a) * r * 0.75
        z = 3.48 - r * 0.22 + rng.uniform(0, 0.12)
        fm = m_flower_mats[i % len(m_flower_mats)]
        B(add_ico(f"bfl_{i}", (x, y, z), rng.uniform(0.07, 0.13), fm, sub=1, scale=(1, 1, 0.8)))
    # setas luminosas en los hombros
    for s in (-1, 1):
        for k in range(3):
            B(add_cyl(f"bmush_stem{s}_{k}", (s * (1.1 + k * 0.16), -0.05 + k * 0.14, 3.12 + k * 0.05), 0.035, 0.2, mat_basic("bmstem", (0.3, 0.4, 0.35)), vertices=6))
            B(add_ico(f"bmush_cap{s}_{k}", (s * (1.1 + k * 0.16), -0.05 + k * 0.14, 3.25 + k * 0.05), 0.11, m_glow_teal, sub=1, scale=(1, 1, 0.55)))

    # astas (antlers) con brotes
    antler_tips = []
    for s in (-1, 1):
        base = (s * 0.42, -0.15, 3.15)
        add_tube(f"antler_main{s}", [base, (s * 0.64, -0.12, 3.68), (s * 0.98, -0.06, 4.15), (s * 1.08, 0.08, 4.62)], 0.13, m_antler, radii=[1.35, 1.0, 0.7, 0.32], resolution=10, bevel_res=2, parent=tilt)
        add_tube(f"antler_tine{s}a", [(s * 0.72, -0.1, 3.8), (s * 0.5, -0.16, 4.2), (s * 0.38, -0.14, 4.46)], 0.095, m_antler, radii=[1.0, 0.66, 0.28], resolution=8, bevel_res=2, parent=tilt)
        add_tube(f"antler_tine{s}b", [(s * 0.92, -0.07, 4.05), (s * 1.32, -0.12, 4.26), (s * 1.46, -0.05, 4.54)], 0.085, m_antler, radii=[0.9, 0.58, 0.26], resolution=8, bevel_res=2, parent=tilt)
        for (tx, ty, tz), fm in [((s * 1.05, 0.08, 4.55), m_flower_mats[0]), ((s * 0.38, -0.14, 4.42), m_flower_mats[1]), ((s * 1.42, -0.05, 4.48), m_flower_mats[2])]:
            B(add_ico(f"antler_bloom{s}_{tx:.1f}", (tx, ty, tz), 0.085, fm, sub=1))
            antler_tips.append((tx, ty, tz))

    # ojos rojos + cuencas
    eyes = []
    for s in (-1, 1):
        B(add_ico(f"socket{s}", (s * 0.36, -0.98, 2.52), 0.27, m_socket, sub=2, scale=(1.0, 0.6, 0.85)))
        eye = add_ico(f"eye{s}", (s * 0.36, -1.16, 2.5), 0.16, m_eye, sub=2, scale=(1.1, 0.45, 0.8))
        B(eye)
        eyes.append(eye)
    # núcleo del pecho
    B(add_ico("chest_hole", (0, -1.34, 1.42), 0.5, m_socket, sub=2, scale=(0.95, 0.5, 1.05)))
    core = B(add_ico("chest_core", (0, -1.56, 1.42), 0.26, m_core, sub=1, scale=(1, 0.6, 1.25)))
    # costillas de piedra alrededor del núcleo
    for k in range(4):
        s = -1 if k < 2 else 1
        z = 1.0 + (k % 2) * 0.55
        B(add_tube(f"rib{k}", [(s * 0.95, -1.0, z + 0.2), (s * 0.5, -1.38, z), (s * 0.12, -1.45, z + 0.06)], 0.09, m_rock[2], radii=[1.0, 0.8, 0.45], resolution=8, bevel_res=1))

    # hombros fijos que sirven de unión con los brazos
    B(add_ico("shoulder_capL", (-1.55, -0.02, 2.32), 0.74, m_rock[0], sub=2, scale=(1.0, 1.0, 0.95)))
    B(add_ico("shoulder_capR", (1.55, -0.02, 2.32), 0.74, m_rock[1], sub=2, scale=(1.0, 1.0, 0.95)))
    B(add_ico("shoulder_mossL", (-1.55, 0.05, 2.68), 0.5, m_moss[0], sub=2, scale=(1.0, 1.0, 0.4)))
    B(add_ico("shoulder_mossR", (1.55, 0.05, 2.68), 0.5, m_moss[1], sub=2, scale=(1.0, 1.0, 0.4)))
    # brazos (hombros con pivote para animar)
    arms = []
    for s in (-1, 1):
        sh = add_empty(f"shoulder{s}", (s * 1.58, -0.15, 2.22), parent=tilt)
        parts = []
        parts.append(add_ico(f"uarm{s}", (s * 0.3, -0.1, -0.5), 0.62, m_rock[1], sub=2, scale=(0.95, 0.95, 1.05), parent=sh))
        parts.append(add_ico(f"farm{s}", (s * 0.45, -0.22, -1.28), 0.66, m_rock[2], sub=2, scale=(0.95, 0.95, 1.1), parent=sh))
        parts.append(add_ico(f"mossarm{s}", (s * 0.45, -0.18, -1.05), 0.48, m_moss[0], sub=2, scale=(1.0, 1.0, 0.42), parent=sh))
        for k in (-1, 0, 1):
            parts.append(add_cone(f"claw{s}_{k}", (s * 0.45 + k * 0.2, -0.42, -2.02), 0.15, 0.0, 0.5, m_antler, vertices=6, rot=(math.pi, 0, 0), parent=sh))
        # anillo de runa en el brazo
        parts.append(add_ico(f"armrune{s}", (s * 0.72, -0.42, -1.35), 0.08, m_rune, sub=1, parent=sh))
        arms.append(sh)

    # enredaderas colgantes
    for k, (sx, sy, ex, ey, ez) in enumerate([(-1.2, 0.6, -1.55, 0.2, 0.9), (1.15, 0.7, 1.45, 0.15, 0.7), (-0.6, 1.1, -0.45, 0.55, 1.1), (0.55, 1.15, 0.6, 0.5, 1.25)]):
        B(add_tube(f"vine{k}", [(sx, sy, 2.9), (sx * 0.95, sy * 0.95, 2.2), (ex, ey, ez)], 0.055, m_moss[1], radii=[1.0, 0.8, 0.4], resolution=10, bevel_res=1))

    # luces del jefe
    eye_light = add_light("eye_light", "POINT", (0, -1.38, 2.46), (1.0, 0.14, 0.07), 0.0, radius=0.35)
    eye_light.parent = root
    core_light = add_light("core_light", "POINT", (0, -1.72, 1.42), (0.35, 1.0, 0.76), 12.0, radius=0.3)
    core_light.parent = root

    # ------------------------------------------------------------ NARA (de espaldas, primer plano)
    nara = add_empty("bn_nara", (-1.28, -3.42, 0.0))
    nara.rotation_euler = (0, 0, 0)
    m_ncloak = mat_noise("bn_ncloak", (0.38, 0.02, 0.035), (0.74, 0.07, 0.08), scale=3.0, rough=0.7)
    n_cloak = add_cone("bn_cloak", (0, 0, 0.62), 0.58, 0.15, 1.14, m_ncloak, vertices=14, scale=(1.0, 0.72, 1.0), parent=nara)
    add_uv("bn_hood", (0, 0.03, 1.3), 0.27, m_ncloak, seg=16, rings=10, scale=(1.0, 0.95, 1.1), parent=nara)
    add_uv("bn_head", (0, -0.11, 1.26), 0.185, m_mask, seg=16, rings=10, parent=nara)
    for s in (-1, 1):
        add_uv(f"bn_eye{s}", (0.07 * s, -0.27, 1.27), 0.036, m_dark, seg=8, rings=6, scale=(1, 0.5, 1.5), parent=nara)
    n_tail = add_tube("bn_tail", [(0, 0.18, 1.24), (-0.12, 0.45, 1.1), (-0.22, 0.72, 0.84)], 0.078, mat_basic("bn_tail", (0.2, 0.012, 0.02)), radii=[1.2, 0.9, 0.35], resolution=8, bevel_res=2, parent=nara)
    for s in (-1, 1):
        add_cone(f"bn_leg{s}", (0.12 * s, 0.0, 0.18), 0.07, 0.05, 0.38, m_dark, vertices=8, parent=nara)
    # espada desenvainada en la mano derecha
    arm = add_empty("bn_arm", (0.42, 0.06, 1.02), parent=nara)
    add_cone("bn_arm_mesh", (0.14, -0.1, -0.28), 0.085, 0.07, 0.5, m_ncloak, vertices=8, rot=(0.45, 0, -0.35), parent=arm)
    add_cube("bn_sword", (0.4, -0.55, 0.25), (0.055, 0.035, 1.15), m_blade, rot=(1.15, 0.12, 0.0), parent=nara)
    add_cube("bn_guard", (0.4, -0.34, 0.66), (0.26, 0.07, 0.07), m_gold, rot=(1.15, 0.12, 0.0), parent=nara)

    # luces de escena
    moon = add_light("bmoon", "SUN", (0, 0, 10), (0.45, 0.66, 0.98), 2.0, rot=(math.radians(55), math.radians(12), math.radians(170)))
    rim = add_light("brim", "AREA", (-3.8, 4.2, 5.6), (0.45, 0.78, 1.0), 1100.0, radius=4.5, rot=(math.radians(52), 0, math.radians(-140)))
    fill_nara = add_light("bfill", "POINT", (-1.9, -4.4, 2.3), (1.0, 0.4, 0.34), 60.0, radius=0.6)
    front_low = add_light("bfront", "POINT", (0.0, -5.2, 1.2), (0.35, 0.55, 0.85), 70.0, radius=1.0)
    front_key = add_light("bfrontkey", "POINT", (0.4, -4.6, 4.2), (0.58, 0.78, 1.0), 190.0, radius=1.4)

    # las rocas del jefe y los menhires se ven facetados (estilo tallado)
    for ob in SCN.objects:
        if ob.type == "MESH" and ob.name.startswith(("b_body", "b_side", "b_back", "b_hump", "b_head", "b_brow", "b_jaw", "b_chunk", "uarm", "farm", "menhir_")):
            for pl in ob.data.polygons:
                pl.use_smooth = False

    cam = add_camera((0.85, -7.4, 1.15), (-0.2, 0.4, 2.4), lens=27.0)

    def update(f, t):
        dur = 156 / FPS  # 6.5 s
        tt = t / dur
        # fases
        ignite = ease(clamp01((t - 1.05) / 1.25))          # ojos 1.05→2.3
        rise = ease(clamp01((t - 1.1) / 1.45))             # se incorpora 1.1→2.55
        raise_t = ease(clamp01((t - 2.35) / 0.85))         # alza brazos 2.35→3.2
        slam = ease(clamp01((t - 3.55) / 0.22))            # golpe 3.55→3.77
        settle = ease(clamp01((t - 3.77) / 0.7))
        flick = 0.75 + 0.25 * math.sin(t * 31.0) * (1.0 - 0.5 * ignite)

        # ojos y luz roja (contenidos: el brillo fuerte lo aporta el bloom en post)
        eye_str = ignite * (3.6 + 1.0 * math.sin(t * 7.0)) * (1.0 + 0.4 * raise_t)
        m_eye.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = eye_str
        eye_light.data.energy = ignite * (68.0 + 14.0 * math.sin(t * 5.3)) * (1.0 + 0.3 * raise_t)
        sc_e = 0.74 + 0.26 * ignite + 0.12 * raise_t
        for eo in eyes:
            eo.scale = (1.1 * sc_e, 0.45 * sc_e, 0.8 * sc_e)

        # núcleo del pecho
        core_str = (1.8 + 0.8 * math.sin(t * 4.0) + 2.6 * raise_t) * ignite
        m_core.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = max(0.2, core_str)
        core_light.data.energy = max(0.0, 5.0 + core_str * 3.5 * flick)
        core.scale = (0.9 + 0.08 * math.sin(t * 5.0), 0.55, 1.12 + 0.08 * math.sin(t * 3.0))

        # cuerpo: se incorpora, se eleva y golpea
        lift = -0.55 * (1 - rise) + 0.18 * raise_t - 0.75 * slam + 0.5 * settle
        tilt.rotation_euler = (0.22 * (1 - rise) - 0.12 * raise_t + 0.2 * slam - 0.1 * settle, math.sin(t * 0.7) * 0.015, 0)
        tilt.location = (0, 0, lift + math.sin(t * 1.6) * 0.035)
        # brazos
        arm_raise = -1.48 * raise_t
        arm_slam = 0.62 * slam - 0.55 * settle
        for s_i, sh in enumerate(arms):
            sh.rotation_euler = (arm_raise + arm_slam + math.sin(t * 1.9 + s_i) * 0.04, 0, (-1 if s_i == 0 else 1) * (0.10 + 0.18 * raise_t))
        # leve giro del cuerpo hacia el golpe
        root.location = (0.0, 0.9, 0.0)
        root.rotation_euler = (0, math.sin(t * 0.9) * 0.025 + 0.06 * raise_t - 0.08 * slam, 0)

        # Nara: leve vaivén, retrocede un paso en el golpe
        back = ease(clamp01((t - 3.55) / 0.5))
        nara.location = (-1.28 - 0.12 * back, -3.42 + 0.3 * back, 0.0)
        n_cloak.rotation_euler = (math.sin(t * 1.6) * 0.035, 0, math.sin(t * 1.3) * 0.05 + 0.08 * raise_t)
        n_tail.rotation_euler = (0.1 * raise_t, 0, math.sin(t * 1.7) * 0.22 + 0.35 * raise_t)
        arm.rotation_euler = (0.1 + 0.08 * math.sin(t * 1.5), 0, -0.05 + 0.12 * raise_t)

        # cámara: travelling de acercamiento con sacudida en el golpe
        e = ease(clamp01(tt * 1.02))
        base = vlerp((0.95, -7.6, 1.05), (0.5, -5.7, 1.32), e)
        shake = 0.0
        if t > 3.55:
            shake = (1 - ease(clamp01((t - 3.55) / 0.65))) * 0.11
        jitter = (
            math.sin(t * 53.0) * shake,
            math.sin(t * 47.0 + 1.0) * shake * 0.6,
            math.sin(t * 61.0 + 2.0) * shake * 0.8,
        )
        cam.location = (base[0] + jitter[0], base[1], base[2] + jitter[2] + 0.02 * math.sin(t * 0.9))
        ctarget = vlerp((-0.2, 0.5, 2.02), (-0.15, 0.55, 2.66 - 0.32 * slam + 0.2 * settle), e)
        aim_camera(cam, ctarget)

        # fondo: setas parpadeando suave (no hacen falta cambios)
        front_low.data.energy = 70.0 + 60.0 * ignite

    return update, 156


# ---------------------------------------------------------------------------
# Render
# ---------------------------------------------------------------------------

# ---------------------------------------------------------------------------
# Escena 3: INTRODUCCIÓN DE NARA (carácter)
# ---------------------------------------------------------------------------
def build_nara():
    scn = reset_scene()
    rng = random.Random(9001)
    bg = scn.world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (0.015, 0.035, 0.055, 1.0)
    bg.inputs[1].default_value = 0.55

    m_ground = mat_noise("n_ground", (0.03, 0.075, 0.06), (0.07, 0.13, 0.085), scale=0.7, c3=(0.11, 0.13, 0.07))
    m_path = mat_noise("n_path", (0.20, 0.14, 0.075), (0.34, 0.25, 0.13), scale=1.5)
    m_rock = mat_noise("n_rock", (0.03, 0.045, 0.05), (0.11, 0.13, 0.12), scale=2.0)
    m_rockdark = mat_noise("n_rockdark", (0.02, 0.03, 0.035), (0.06, 0.075, 0.07), scale=2.4)
    m_trunk = mat_noise("n_trunk", (0.02, 0.025, 0.025), (0.07, 0.06, 0.05), scale=3.0)
    fol_dark = [mat_noise("n_fol1", (0.008, 0.035, 0.04), (0.02, 0.075, 0.065), scale=0.8), mat_noise("n_fol2", (0.012, 0.03, 0.05), (0.035, 0.06, 0.09), scale=0.9)]
    m_stone = mat_noise("n_stone", (0.06, 0.075, 0.085), (0.16, 0.18, 0.19), scale=2.0)
    m_moss = mat_noise("n_moss", (0.06, 0.16, 0.08), (0.13, 0.27, 0.13), scale=2.0)
    m_stem = mat_basic("n_stem", (0.05, 0.15, 0.07))
    m_fl = [
        mat_basic("n_fa", (1.0, 0.9, 0.7), emit=(1.0, 0.82, 0.55), emit_strength=1.6),
        mat_basic("n_fb", (0.65, 0.45, 0.95), emit=(0.55, 0.35, 0.95), emit_strength=1.5),
        mat_basic("n_fc", (1.0, 0.55, 0.65), emit=(1.0, 0.4, 0.5), emit_strength=1.5),
    ]
    m_fly = [
        mat_basic("n_flyg", (1.0, 0.84, 0.42), emit=(1.0, 0.78, 0.34), emit_strength=5.5),
        mat_basic("n_flyt", (0.4, 1.0, 0.85), emit=(0.32, 0.95, 0.78), emit_strength=4.6),
    ]
    m_gold_leaf = mat_basic("n_gleaf", (1.0, 0.8, 0.3), emit=(1.0, 0.72, 0.22), emit_strength=7.0)
    m_gold_soft = mat_basic("n_gsoft", (1.0, 0.72, 0.3), emit=(1.0, 0.68, 0.25), emit_strength=2.8)

    add_plane("n_ground", (0, 8, 0), 160, m_ground)
    add_tube("n_path_trail", [(4.8, -6.0, 0.02), (3.0, -2.6, 0.02), (2.0, 0.8, 0.02), (0.8, 6.0, 0.02), (-1.6, 13.5, 0.02)], 0.62, m_path, radii=[1.0, 0.95, 0.85, 0.75, 0.55], resolution=16, bevel_res=2)

    # roca-mirador para Nara
    add_ico("n_ledge", (2.15, -1.05, 0.05), 1.55, m_rockdark, sub=2, scale=(1.25, 0.95, 0.36))
    add_ico("n_ledge2", (2.9, -1.7, 0.0), 1.15, m_rock, sub=2, scale=(1.1, 0.9, 0.34))
    add_ico("n_ledge3", (1.2, -1.9, -0.02), 0.95, m_rockdark, sub=2, scale=(1.0, 0.9, 0.3))

    # Árbol de Aurora (protagonista del horizonte) y árboles menores
    make_golden_tree("aurora", -3.4, 19.0, height=17.0, canopy=4.8, rng=rng, glow=1.0)
    make_golden_tree("aurora2", 14.5, 29.0, height=10.5, canopy=2.7, rng=rng, glow=0.45, leaves=False)
    make_golden_tree("aurora3", -16.5, 31.0, height=9.5, canopy=2.4, rng=rng, glow=0.4, leaves=False)

    # ruina: arco roto y obelisco
    for sx, h in [(-7.4, 3.6), (-5.0, 2.5)]:
        add_tube(f"ruin_col{sx}", [(sx, 8.5, 0), (sx + 0.06, 8.5, h)], 0.34, m_stone, radii=[1.25, 0.9], resolution=6, bevel_res=2)
        add_ico(f"ruin_cap{sx}", (sx + 0.06, 8.5, h + 0.12), 0.42, m_stone, sub=1, scale=(1.2, 0.9, 0.55))
        add_ico(f"ruin_moss{sx}", (sx + 0.06, 8.5, h + 0.34), 0.34, m_moss, sub=1, scale=(1.1, 0.9, 0.35))
    add_tube("ruin_arch", [(-7.4, 8.5, 3.6), (-6.9, 8.5, 4.35), (-6.2, 8.5, 4.55), (-5.65, 8.5, 4.0)], 0.3, m_stone, radii=[1.0, 0.88, 0.8, 0.5], resolution=8, bevel_res=2)
    add_tube("n_obelisk", [(5.8, 5.2, 0), (5.9, 5.2, 1.6), (6.05, 5.2, 2.5)], 0.36, m_stone, radii=[1.4, 0.9, 0.35], resolution=6, bevel_res=2)
    add_ico("n_obelisk_gem", (6.06, 5.2, 2.72), 0.16, m_gold_soft, sub=1, scale=(0.8, 0.8, 1.4))

    # árboles oscuros enmarcando
    for i, (x, y, h, sp) in enumerate([(-7.8, -0.8, 6.8, 2.0), (7.6, 0.6, 6.2, 1.9), (-10.5, 7.0, 7.0, 2.1), (9.6, 9.0, 6.8, 2.0), (-6.5, 14.0, 6.2, 1.9), (6.4, 15.5, 6.0, 1.8), (-11.5, 16.0, 6.4, 2.0), (15.0, 14.0, 6.4, 2.0)]):
        make_tree(f"n_t{i}", x, y, h=h, spread=sp, rng=rng, foliage_mats=fol_dark, trunk_mat=m_trunk)
    for i, (x, y, r) in enumerate([(-18, 34, 8), (-4, 37, 9), (10, 36, 9), (24, 32, 8)]):
        add_ico(f"n_hill{i}", (x, y, r * 0.1), r, mat_basic("n_hill", (0.01, 0.028, 0.04)), sub=2, scale=(1.6, 1.0, 0.4))
    # arbustos oscuros en primer plano para enmarcar
    for k, (bx, by, br) in enumerate([(-2.7, -3.4, 1.05), (-1.4, -4.1, 0.75), (4.9, -2.75, 0.95), (3.9, -3.4, 0.7)]):
        add_ico(f"n_fg{k}", (bx, by, 0.28), br, fol_dark[k % 2], sub=2, scale=(1.25, 0.9, 0.62))

    # hierba y flores
    m_grass = [mat_basic("n_gr1", (0.03, 0.10, 0.06), rough=0.9), mat_basic("n_gr2", (0.05, 0.15, 0.075), rough=0.9), mat_basic("n_gr3", (0.07, 0.13, 0.06), rough=0.9)]
    make_grass_patch(rng, 220, (0.5, 2.2), 8.5, m_grass, hmin=0.18, hmax=0.42)
    fl_mats = {"a": m_fl[0], "b": m_fl[1], "c": m_fl[2], "d": m_fl[0], "stem": m_stem}
    make_flowers(rng, 50, (0.2, 1.6), 4.2, fl_mats, cluster=2)
    make_flowers(rng, 36, (4.8, 2.0), 3.0, fl_mats, cluster=2)
    make_flowers(rng, 40, (-4.6, 5.5), 4.0, fl_mats, cluster=2)

    # motas, hojas doradas y esquirlas
    flies = []
    for i in range(64):
        x = rng.uniform(-8, 9)
        y = rng.uniform(-4.5, 14)
        z = rng.uniform(0.4, 5.6)
        ob = add_ico(f"n_fly{i}", (x, y, z), rng.uniform(0.018, 0.04), m_fly[0] if i % 4 else m_fly[1], sub=1)
        flies.append({"ob": ob, "x": x, "y": y, "z": z, "ph": rng.uniform(0, 6.28), "sp": rng.uniform(0.4, 1.1)})
    leaves = []
    for i in range(34):
        a = rng.uniform(0, math.tau)
        rr = rng.uniform(1.0, 4.6)
        ob = add_ico(f"n_leaf{i}", (-3.4 + math.cos(a) * rr, 19.0 + math.sin(a) * rr * 0.8, rng.uniform(6.0, 15.5)), rng.uniform(0.06, 0.14), m_gold_leaf, sub=0, scale=(1.0, 0.6, 1.3))
        leaves.append({"ob": ob, "x": ob.location.x, "y": ob.location.y, "z": ob.location.z, "ph": rng.uniform(0, 6.28), "sp": rng.uniform(0.25, 0.7)})
    shards = []
    for i in range(8):
        a = i * 0.8 + 0.4
        rr = 2.2 + (i % 3) * 0.9
        x = -3.4 + math.cos(a) * rr
        y = 17.0 + math.sin(a) * rr * 0.5
        z = 9.5 + (i % 4) * 0.9
        ob = add_ico(f"n_shard{i}", (x, y, z), 0.16, mat_basic("n_shard", (1.0, 0.75, 0.3), emit=(1.0, 0.75, 0.32), emit_strength=8.0), sub=1, scale=(0.6, 0.6, 1.25))
        shards.append({"ob": ob, "x": x, "y": y, "z": z, "ph": i * 0.9})

    # ---------------- Nara (protagonista)
    nara = add_empty("n_root", (2.2, -1.05, 0.42))
    m_cloak = mat_noise("n_cloak", (0.38, 0.02, 0.035), (0.74, 0.065, 0.075), scale=2.6, rough=0.72)
    m_cloak_d = mat_basic("n_cloak_d", (0.2, 0.012, 0.022), rough=0.85)
    m_mask = mat_basic("n_mask", (0.94, 0.88, 0.76), rough=0.38, emit=(0.92, 0.84, 0.66), emit_strength=0.55)
    m_dark = mat_basic("n_dark", (0.025, 0.022, 0.032), rough=0.85)
    m_gold = mat_basic("n_gold", (0.92, 0.64, 0.22), rough=0.3, metallic=0.85)
    m_blade = mat_basic("n_blade", (0.82, 0.84, 0.88), rough=0.22, metallic=0.92)
    m_glow_edge = mat_basic("n_edge", (1.0, 0.85, 0.45), emit=(1.0, 0.78, 0.35), emit_strength=3.2)
    n_cloak = add_cone("n_cloak", (0, 0, 0.62), 0.6, 0.14, 1.16, m_cloak, vertices=18, scale=(1.0, 0.76, 1.0), parent=nara)
    add_cone("n_mantle", (0, 0.01, 1.0), 0.44, 0.2, 0.48, m_cloak_d, vertices=16, scale=(1.0, 0.8, 1.0), parent=nara)
    for k, sx in enumerate([-0.4, -0.15, 0.12, 0.38]):
        add_cone(f"n_tatter{k}", (sx, 0.12 + (k % 2) * 0.03, 0.08), 0.1, 0.0, 0.3 + (k % 2) * 0.12, m_cloak, vertices=5, parent=nara)
    n_hood = add_uv("n_hood", (0, 0.03, 1.3), 0.27, m_cloak, seg=18, rings=12, scale=(1.0, 0.96, 1.12), parent=nara)
    add_cone("n_hoodtip", (0, 0.16, 1.55), 0.09, 0.0, 0.34, m_cloak_d, vertices=6, rot=(-0.7, 0, 0), parent=nara)
    add_uv("n_head", (0, -0.115, 1.25), 0.185, m_mask, seg=18, rings=12, parent=nara)
    for s in (-1, 1):
        add_uv(f"n_eye{s}", (0.068 * s, -0.275, 1.26), 0.036, m_dark, seg=8, rings=6, scale=(1.0, 0.5, 1.5), parent=nara)
    n_tail = add_tube("n_tail", [(0, 0.18, 1.22), (-0.12, 0.44, 1.12), (-0.2, 0.7, 0.86)], 0.075, m_cloak_d, radii=[1.2, 0.9, 0.35], resolution=8, bevel_res=2, parent=nara)
    n_legs = []
    for s in (-1, 1):
        leg = add_cone(f"n_leg{s}", (0.12 * s, 0.0, 0.2), 0.07, 0.05, 0.4, m_dark, vertices=8, parent=nara)
        n_legs.append(leg)
    arm_r = add_empty("n_arm", (0.38, 0.02, 1.02), parent=nara)
    add_cone("n_arm_mesh", (0.06, 0.02, -0.26), 0.085, 0.065, 0.5, m_cloak, vertices=8, parent=arm_r)
    add_ico("n_hand", (0.07, 0.03, -0.52), 0.075, m_mask, sub=1, parent=arm_r)
    sword = add_empty("n_sword", (0.07, 0.03, -0.55), parent=arm_r)
    add_cube("n_blade", (0, 0.0, -0.78), (0.055, 0.028, 1.25), m_blade, rot=(0, 0, 0), parent=sword)
    add_cube("n_edge", (0, -0.026, -0.78), (0.018, 0.012, 1.1), m_glow_edge, rot=(0, 0, 0), parent=sword)
    add_cube("n_guard", (0, 0.0, -0.14), (0.28, 0.06, 0.065), m_gold, rot=(0, 0, 0), parent=sword)
    add_cube("n_grip", (0, 0.0, 0.02), (0.05, 0.05, 0.22), m_cloak_d, rot=(0, 0, 0), parent=sword)
    add_ico("n_pommel", (0, 0.0, 0.15), 0.055, m_gold, sub=1, parent=sword)
    add_ico("n_clasp", (0, 0.22, 1.02), 0.085, m_gold, sub=1, parent=nara)
    nara.scale = (1.14, 1.14, 1.14)

    # luces
    add_light("n_moon", "SUN", (0, 0, 30), (0.5, 0.7, 1.0), 1.9, rot=(math.radians(52), math.radians(-16), math.radians(155)))
    add_light("n_goldkey", "POINT", (-3.4, 15.0, 12.5), (1.0, 0.72, 0.38), 1500.0, radius=3.0)
    add_light("n_rim", "AREA", (3.4, -3.5, 3.0), (1.0, 0.66, 0.42), 240.0, radius=2.0, rot=(math.radians(60), 0, math.radians(35)))
    add_light("n_fill", "POINT", (-2.0, -4.5, 2.6), (0.5, 0.68, 0.95), 45.0, radius=0.8)

    cam = add_camera((0.75, -5.9, 0.68), (0.4, 2.4, 1.45), lens=25.0)
    nara_path = [(2.35, -1.35), (2.02, -1.08), (1.72, -0.86)]

    def sample_path(pts, t):
        n = len(pts) - 1
        ft = max(0.0, min(0.9999, t)) * n
        i = int(ft)
        f = ft - i
        f = f * f * (3 - 2 * f)
        a, b = pts[i], pts[i + 1]
        return (lerp(a[0], b[0], f), lerp(a[1], b[1], f))

    def update(f, t):
        dur = 144 / FPS
        tt = clamp01(t / dur)
        e = ease(clamp01(tt))
        cpos = vlerp((0.75, -5.9, 0.66), (1.0, -4.6, 1.72), e)
        cpos = (cpos[0] + math.sin(t * 0.55) * 0.05, cpos[1], cpos[2] + math.sin(t * 0.4) * 0.03)
        cam.location = cpos
        aim_camera(cam, vlerp((0.55, 2.0, 1.5), (-0.9, 14.5, 7.16), e))

        walkT = clamp01(t / 2.4)
        p = sample_path(nara_path, ease(walkT))
        p2 = sample_path(nara_path, ease(clamp01(t / 2.4 + 0.02)))
        dx, dy = p2[0] - p[0], p2[1] - p[1]
        face = math.atan2(-dx, dy) if (abs(dx) + abs(dy)) > 1e-5 else 0.24
        nara.rotation_euler = (0, 0, lerp(0.24, face, 0.6))
        moving = t < 2.34
        wk = t * 6.0
        bob = abs(math.sin(wk)) * 0.03 if moving else math.sin(t * 1.3) * 0.012
        nara.location = (p[0], p[1], 0.42 + bob)
        swing = math.sin(wk) * 0.5 if moving else 0.0
        n_legs[0].rotation_euler = (swing, 0, 0)
        n_legs[1].rotation_euler = (-swing, 0, 0)
        sway = math.sin(t * 1.5) * 0.05 + (0.06 if moving else 0)
        n_cloak.rotation_euler = (math.sin(t * 1.1) * 0.03, 0, sway)
        n_hood.rotation_euler = (0, math.sin(t * 1.0) * 0.03, 0)
        n_tail.rotation_euler = (0.1 + math.sin(t * 1.7) * 0.06, 0, math.sin(t * 1.9) * 0.28)
        arm_r.rotation_euler = (math.sin(t * 1.4) * 0.04, 0, -0.04 + math.sin(t * 1.6) * 0.03)
        sword.rotation_euler = (0.1 + math.sin(t * 1.2) * 0.03, 0, 0.04)

        for lf in leaves:
            lf["ob"].location = (lf["x"] + math.sin(t * lf["sp"] + lf["ph"]) * 1.1, lf["y"] - (t * lf["sp"] * 0.6) % 2.0 + 0.4, lf["z"] + math.cos(t * 0.8 + lf["ph"]) * 0.6)
            lf["ob"].rotation_euler = (t * 1.6 + lf["ph"], t * 1.1, 0)
        for s in shards:
            s["ob"].location = (s["x"], s["y"], s["z"] + math.sin(t * 1.1 + s["ph"]) * 0.16)
            s["ob"].rotation_euler = (0, t * 0.8 + s["ph"], 0)
        for fl in flies:
            fl["ob"].location = (fl["x"] + math.sin(t * 0.6 * fl["sp"] + fl["ph"]) * 0.5, fl["y"] + math.cos(t * 0.5 * fl["sp"] + fl["ph"] * 1.3) * 0.4, fl["z"] + math.sin(t * 0.9 * fl["sp"] + fl["ph"] * 0.7) * 0.3)
            sc = 0.7 + 0.5 * (0.5 + 0.5 * math.sin(t * 4.0 * fl["sp"] + fl["ph"]))
            fl["ob"].scale = (sc, sc, sc)

    return update, 144


def render(mode, frame_indices, scale=100, outdir=None, preview=False):
    t0 = time.time()
    if mode == "intro":
        update, total = build_intro()
    elif mode == "nara":
        update, total = build_nara()
    else:
        update, total = build_boss()
    scn = SCN
    scn.render.resolution_percentage = scale
    if outdir is None:
        outdir = os.path.join(FRAME_ROOT, mode)
    os.makedirs(outdir, exist_ok=True)
    if frame_indices is None:
        frame_indices = list(range(total))
    for idx in frame_indices:
        fnum = idx + 1
        t = idx / FPS
        update(idx, t)
        bpy.context.view_layer.update()
        scn.render.filepath = os.path.join(outdir, f"{fnum:04d}.png")
        bpy.ops.render.render(write_still=True)
        if preview or fnum == 1 or fnum % 12 == 0 or fnum == total:
            print(f"RENDERED {mode} frame {fnum}/{total} t={t:.2f}s elapsed={time.time() - t0:.1f}s", flush=True)
    print(f"DONE {mode} in {time.time() - t0:.1f}s -> {outdir}", flush=True)


def main():
    argv = sys.argv
    args = argv[argv.index("--") + 1:] if "--" in argv else []
    if not args or args[0] not in ("intro", "boss", "nara"):
        print("uso: -- intro|boss|nara [--preview f1,f2] [--scale 100] [--out dir]")
        return
    mode = args[0]
    scale = 100
    outdir = None
    frames = None
    if "--scale" in args:
        scale = int(args[args.index("--scale") + 1])
    if "--out" in args:
        outdir = args[args.index("--out") + 1]
    if "--frames" in args:
        n = int(args[args.index("--frames") + 1])
        frames = list(range(n))
    if "--preview" in args:
        frames = [int(x) for x in args[args.index("--preview") + 1].split(",")]
    render(mode, frames, scale=scale, outdir=outdir, preview="--preview" in args)


if __name__ == "__main__":
    main()
