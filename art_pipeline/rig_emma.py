#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""Rig + animaciones por código de Emma (GLB de Hunyuan3D) en Blender headless.

- Normaliza la malla (pies en z=0, altura 2.0).
- Crea armadura: root, spine, head, arm.L/R, leg.L/R, cape.
- Asigna pesos por regiones (rígido, suficiente para chibi estilizado).
- Crea acciones Idle, Caminar y Saludar (30 fps, bucles).
- Exporta GLB con textura y animaciones + .blend de trabajo.

Uso:
  blender -b --factory-startup -P art_pipeline/rig_emma.py -- --input models/emma_raw.glb --out models/emma.glb
"""
import math
import os
import sys

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def arg(name, default=None):
    return argv[argv.index(name) + 1] if name in argv else default


INP = os.path.abspath(arg("--input"))
OUT = os.path.abspath(arg("--out"))
BLEND = arg("--blend")

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=INP)
scene = bpy.context.scene
scene.render.fps = 30
mesh = next(o for o in scene.objects if o.type == "MESH")

# aplicar transformaciones y normalizar la malla
bpy.ops.object.select_all(action="DESELECT")
mesh.select_set(True)
bpy.context.view_layer.objects.active = mesh
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

co = [v.co.copy() for v in mesh.data.vertices]
mnx, mxx = min(v.x for v in co), max(v.x for v in co)
mny, mxy = min(v.y for v in co), max(v.y for v in co)
mnz, mxz = min(v.z for v in co), max(v.z for v in co)
cx, cy, height = (mnx + mxx) / 2, (mny + mxy) / 2, max(1e-5, mxz - mnz)
S = 2.0 / height
for v in mesh.data.vertices:
    v.co = Vector(((v.co.x - cx) * S, (v.co.y - cy) * S, (v.co.z - mnz) * S))
mesh.data.update()
print(f"[rig] malla normalizada altura=2.0 · bbox original {mxx - mnx:.2f} x {mxy - mny:.2f} x {mxz - mnz:.2f}", flush=True)

# suavizado visual
try:
    bpy.ops.object.shade_smooth()
except Exception as e:
    print("shade_smooth warn", e)

# ------------------------------------------------------------------ armadura
arm_data = bpy.data.armatures.new("EmmaRig")
arm = bpy.data.objects.new("EmmaRig", arm_data)
scene.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm
arm.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")
eb = arm_data.edit_bones


def bone(name, head, tail, parent=None):
    b = eb.new(name)
    b.head = Vector(head)
    b.tail = Vector(tail)
    if parent:
        b.parent = eb[parent]
    b.use_connect = False
    return b


# Coordenadas normalizadas: pies z=0, corona z=2.0 (chibi: cabeza enorme)
bone("root", (0, 0, 0.02), (0, 0, 0.32))
bone("spine", (0, 0, 0.58), (0, 0, 1.12), "root")
bone("head", (0, 0, 1.12), (0, 0, 1.86), "spine")
bone("arm.L", (-0.47, 0, 1.10), (-0.72, 0, 0.66), "spine")
bone("arm.R", (0.47, 0, 1.10), (0.72, 0, 0.66), "spine")
bone("leg.L", (-0.17, 0, 0.58), (-0.17, 0, 0.05), "root")
bone("leg.R", (0.17, 0, 0.58), (0.17, 0, 0.05), "root")
bone("cape", (0, 0.26, 0.92), (0, 0.52, 0.30), "spine")
bpy.ops.object.mode_set(mode="OBJECT")

# ------------------------------------------------------------------ pesos por regiones
groups = {n: mesh.vertex_groups.new(name=n) for n in ["root", "spine", "head", "arm.L", "arm.R", "leg.L", "leg.R", "cape"]}
for v in mesh.data.vertices:
    x, y, z = v.co.x, v.co.y, v.co.z
    ax = abs(x)
    if z >= 1.10:
        g = "head"
    elif ax > 0.44 and 0.70 <= z < 1.10:
        g = "arm.L" if x < 0 else "arm.R"
    elif z < 0.62 and ax < 0.34:
        g = "leg.L" if x < 0 else "leg.R"
    elif z < 0.86 and ax > 0.50:
        g = "cape"
    elif z < 0.40:
        g = "root"
    else:
        g = "spine"
    groups[g].add([v.index], 1.0, "REPLACE")

mod = mesh.modifiers.new("Armature", "ARMATURE")
mod.object = arm
mesh.parent = arm
mesh.matrix_parent_inverse = arm.matrix_world.inverted()

# ------------------------------------------------------------------ animaciones
for pb in arm.pose.bones:
    pb.rotation_mode = "XYZ"

arm.animation_data_create()


def make_action(name, length, poses):
    """poses: {frame: {bone: {'rot':(x,y,z), 'loc':(x,y,z)}}}"""
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    arm.animation_data.action = act
    for f, bones in poses.items():
        scene.frame_set(f)
        for bn, data in bones.items():
            pb = arm.pose.bones[bn]
            if "rot" in data:
                pb.rotation_euler = data["rot"]
                pb.keyframe_insert("rotation_euler", frame=f)
            if "loc" in data:
                pb.location = data["loc"]
                pb.keyframe_insert("location", frame=f)
    # fcurves: interpolación suave
    try:
        for fc in act.fcurves:
            for kp in fc.keyframe_points:
                kp.interpolation = "BEZIER"
    except Exception:
        pass
    return act


# Idle: 2 s (frames 1..61), respiración y balanceo leve
idle = {}
for f, ph in [(1, 0.0), (16, 0.5), (31, 1.0), (46, 1.5), (61, 2.0)]:
    s = math.sin(ph * math.pi)
    c = math.cos(ph * math.pi)
    idle[f] = {
        "root": {"loc": (0, 0, 0.035 * s)},
        "spine": {"rot": (0.028 * s, 0.0, 0.0)},
        "head": {"rot": (-0.035 * s, 0.05 * c, 0.02 * s)},
        "arm.L": {"rot": (0.05 * s, 0, 0.0)},
        "arm.R": {"rot": (-0.05 * s, 0, 0.0)},
        "cape": {"rot": (0.08 * s, 0.03 * c, 0.0)},
        "leg.L": {"rot": (0, 0, 0)},
        "leg.R": {"rot": (0, 0, 0)},
    }
make_action("Idle", 60, idle)

# Caminar: 0.8 s (frames 1..25), ciclo de paso
walk = {}
for f, ph in [(1, 0.0), (7, 0.25), (13, 0.5), (19, 0.75), (25, 1.0)]:
    sw = math.sin(ph * math.tau)
    sw2 = math.sin(ph * math.tau + math.pi)
    bob = abs(math.sin(ph * math.tau)) * 0.085
    walk[f] = {
        "root": {"loc": (0, 0, bob)},
        "leg.L": {"rot": (0.58 * sw, 0, 0)},
        "leg.R": {"rot": (0.58 * sw2, 0, 0)},
        "arm.L": {"rot": (-0.38 * sw, 0, 0)},
        "arm.R": {"rot": (-0.38 * sw2, 0, 0)},
        "spine": {"rot": (0.09, 0.05 * sw, 0.0)},
        "head": {"rot": (-0.06, -0.06 * sw, 0.0)},
        "cape": {"rot": (0.18 + 0.16 * sw, 0.0, 0.10 * sw)},
    }
make_action("Caminar", 24, walk)

# Saludar: 1.33 s (frames 1..41), levanta el brazo derecho y saluda
sal = {}
for f, ph in [(1, 0.0), (9, 0.25), (17, 0.5), (25, 0.75), (33, 1.0), (41, 1.0)]:
    s = math.sin(ph * math.pi)
    dance = math.sin(ph * math.tau * 2)
    sal[f] = {
        "root": {"loc": (0, 0, 0.05 * abs(s))},
        "arm.R": {"rot": (-1.95 * s, 0, 0.55 * s + 0.28 * dance * s)},
        "arm.L": {"rot": (0.12 * s, 0, 0)},
        "head": {"rot": (-0.10 * s, 0.10 * dance * s, 0.12 * s)},
        "spine": {"rot": (0.04 * s, 0.0, 0.12 * s)},
        "cape": {"rot": (0.12 * s + 0.05 * dance, 0.0, 0.0)},
        "leg.L": {"rot": (-0.08 * s, 0, 0)},
        "leg.R": {"rot": (0.08 * s, 0, 0)},
    }
make_action("Saludar", 40, sal)

# devolver la acción activa a Idle y frame 1
arm.animation_data.action = bpy.data.actions["Idle"]
scene.frame_set(1)

# ------------------------------------------------------------------ exportar
bpy.ops.object.select_all(action="DESELECT")
arm.select_set(True)
mesh.select_set(True)
bpy.context.view_layer.objects.active = arm

os.makedirs(os.path.dirname(OUT), exist_ok=True)
kw = dict(
    filepath=OUT,
    export_format="GLB",
    use_selection=True,
    export_apply=False,
    export_animations=True,
    export_animation_mode="ACTIONS",
    export_force_sampling=True,
    export_frame_range=False,
    export_bake_animation=False,
    export_optimize_animation_size=False,
    export_yup=True,
    export_texcoords=True,
    export_normals=True,
)
try:
    bpy.ops.export_scene.gltf(**kw)
except TypeError as e:
    print("export param warn:", e, flush=True)
    for k in ("export_bake_animation", "export_optimize_animation_size", "export_animation_mode", "export_force_sampling"):
        kw.pop(k, None)
    bpy.ops.export_scene.gltf(**kw)

if BLEND:
    os.makedirs(os.path.dirname(os.path.abspath(BLEND)), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(BLEND))
print("[rig] exportado", OUT, "acciones:", [a.name for a in bpy.data.actions], flush=True)
