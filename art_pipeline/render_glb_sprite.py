#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""Renderiza un GLB a sprite RGBA 2D con cámara ortográfica (elevación 35°, giro 45°)
usando Blender headless. Uso:
  blender -b --factory-startup -P render_glb_sprite.py -- --glb obj.glb --out sprite.png --size 640 --elev 35 --yaw 45
Opcional: --turnaround (renderiza 4 ángulos en outdir), --ground (fondo de suelo con sombra).
"""
import math
import os
import sys

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def arg(name, default=None, cast=str):
    if name in argv:
        return cast(argv[argv.index(name) + 1])
    return default


def flag(name):
    return name in argv


glb = arg("--glb")
out = arg("--out")
size = arg("--size", 640, int)
elev = arg("--elev", 35.0, float)
yaw = arg("--yaw", 45.0, float)
turn = flag("--turnaround")
ground = flag("--ground")
ortho_pad = arg("--pad", 1.12, float)
smooth = arg("--smooth", 0, int)

assert glb and (out or turn), "Faltan --glb y --out (o --turnaround)"
glb = os.path.abspath(glb)
if out:
    out = os.path.abspath(out)
    os.makedirs(os.path.dirname(out), exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=glb)

meshes = [o for o in scene.objects if o.type == "MESH"]
if not meshes:
    raise SystemExit("No hay mallas en " + glb)
# Sombrear suave (y subdividir solo para la foto/sprites) da un acabado de cuento pintado
for o in meshes:
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    try:
        bpy.ops.object.shade_smooth()
    except Exception as e:
        print("shade_smooth warn", e)
    if smooth > 0:
        m = o.modifiers.new("Subsurf", "SUBSURF")
        m.levels = smooth
        m.render_levels = smooth

# bounds en mundo
mn = Vector((1e9, 1e9, 1e9))
mx = Vector((-1e9, -1e9, -1e9))
for o in meshes:
    for c in o.bound_box:
        w = o.matrix_world @ Vector(c)
        for i in range(3):
            mn[i] = min(mn[i], w[i])
            mx[i] = max(mx[i], w[i])
center = (mn + mx) / 2
ext = mx - mn
max_dim = max(ext.x, ext.y, ext.z)

# motor
try:
    scene.render.engine = "BLENDER_EEVEE_NEXT"
except Exception:
    scene.render.engine = "BLENDER_EEVEE"
scene.render.film_transparent = not ground
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.render.image_settings.color_depth = "8"
scene.render.resolution_x = size
scene.render.resolution_y = size
scene.render.resolution_percentage = 100
try:
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
except Exception:
    pass
try:
    scene.eevee.taa_render_samples = 32
except Exception:
    pass

# mundo/ambiente
world = bpy.data.worlds.new("W")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes.get("Background")
bg.inputs[0].default_value = (0.78, 0.86, 0.92, 1.0)
bg.inputs[1].default_value = 0.9

# luces
def add_sun(name, rot, energy, color):
    d = bpy.data.lights.new(name, "SUN")
    d.energy = energy
    d.color = color
    try:
        d.angle = math.radians(12)
    except Exception:
        pass
    o = bpy.data.objects.new(name, d)
    o.rotation_euler = rot
    scene.collection.objects.link(o)
    return o


add_sun("key", (math.radians(52), 0, math.radians(38)), 3.2, (1.0, 0.93, 0.82))
add_sun("fill", (math.radians(60), 0, math.radians(-130)), 1.1, (0.72, 0.84, 1.0))

# suelo opcional
if ground:
    bpy.ops.mesh.primitive_plane_add(size=max_dim * 6, location=(center.x, center.y, mn.z - 0.002))
    pl = bpy.context.object
    matg = bpy.data.materials.new("g")
    matg.use_nodes = True
    bs = matg.node_tree.nodes.get("Principled BSDF")
    bs.inputs["Base Color"].default_value = (0.22, 0.30, 0.24, 1)
    bs.inputs["Roughness"].default_value = 0.9
    pl.data.materials.append(matg)

# cámara
camd = bpy.data.cameras.new("Cam")
camd.type = "ORTHO"
camd.ortho_scale = max_dim * 1.5
cam = bpy.data.objects.new("Cam", camd)
scene.collection.objects.link(cam)
scene.camera = cam


def place_camera(yaw_deg, elev_deg):
    e = math.radians(elev_deg)
    y = math.radians(yaw_deg)
    dist = max_dim * 4.0 + 2.0
    dirv = Vector((math.cos(e) * math.cos(y), math.cos(e) * math.sin(y), math.sin(e)))
    cam.location = center + dirv * dist
    cam.rotation_euler = (-dirv).to_track_quat("-Z", "Y").to_euler()
    bpy.context.view_layer.update()
    inv = cam.matrix_world.inverted()
    xs = []
    ys = []
    for cx in (mn.x, mx.x):
        for cy in (mn.y, mx.y):
            for cz in (mn.z, mx.z):
                co = inv @ Vector((cx, cy, cz))
                xs.append(co.x)
                ys.append(co.y)
    w = max(xs) - min(xs)
    h = max(ys) - min(ys)
    ccx = (max(xs) + min(xs)) / 2
    ccy = (max(ys) + min(ys)) / 2
    camd.ortho_scale = max(w, h, 0.01) * ortho_pad
    rot3 = cam.matrix_world.to_3x3()
    cam.location += rot3 @ Vector((ccx, ccy, 0.0))
    bpy.context.view_layer.update()


def render_to(path, yaw_deg):
    place_camera(yaw_deg, elev)
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print("[render] ", path, flush=True)


if turn:
    base = out or os.path.join(os.path.dirname(glb), os.path.splitext(os.path.basename(glb))[0] + "_turn.png")
    stem = os.path.splitext(os.path.basename(base))[0]
    d = os.path.dirname(base)
    os.makedirs(d, exist_ok=True)
    for i, a in enumerate((45, 135, 225, 315)):
        render_to(os.path.join(d, f"{stem}_{i}.png"), a)
else:
    render_to(out, yaw)
print("DONE render_glb_sprite")
