import bpy, sys, os
from mathutils import Vector
argv = sys.argv[sys.argv.index('--') + 1:]
path = argv[0]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=path)
print('OBJECTS:')
for o in bpy.context.scene.objects:
    bb = [o.matrix_world @ Vector(c) for c in o.bound_box] if o.type == 'MESH' else []
    if bb:
        mnx = min(v.x for v in bb); mxx = max(v.x for v in bb); mny = min(v.y for v in bb); mxy = max(v.y for v in bb); mnz = min(v.z for v in bb); mxz = max(v.z for v in bb)
        print(' MESH', o.name, 'verts', len(o.data.vertices), 'polys', len(o.data.polygons), 'bounds', [round(mnx, 3), round(mny, 3), round(mnz, 3)], [round(mxx, 3), round(mxy, 3), round(mxz, 3)], 'mats', [m.name if m else None for m in o.data.materials])
    else:
        print(' ', o.type, o.name)
print('ACTIONS:', [a.name for a in bpy.data.actions])
print('IMAGES:', [(im.name, im.size[0], im.size[1]) for im in bpy.data.images])
