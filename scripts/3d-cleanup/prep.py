# Stage A (Blender): import, slim the mesh, set up projection cameras, and
# render each camera's silhouette so the photos can be fitted to it.
import bpy, sys, math, mathutils, json
argv = sys.argv[sys.argv.index("--") + 1:]
src, work, target_tris = argv[0], argv[1], int(argv[2])
turn = float(argv[3]) if len(argv) > 3 else 0.0      # degrees about the vertical axis
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
o = [x for x in bpy.context.scene.objects if x.type == 'MESH'][0]
o.name = "shoe"
bpy.context.view_layer.objects.active = o; o.select_set(True)
if turn:
    # Some generators face the toe the other way: turn it so the toe is +X.
    o.rotation_mode = 'XYZ'
    o.rotation_euler[2] += math.radians(turn)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)

# Merge Tripo's split vertices so decimation behaves, then collapse.
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.remove_doubles(threshold=1e-5); bpy.ops.object.mode_set(mode='OBJECT')
ratio = min(1.0, target_tris / len(o.data.polygons))
m = o.modifiers.new("dec", 'DECIMATE'); m.ratio = ratio; m.use_collapse_triangulate = True
s = o.modifiers.new("smooth", 'LAPLACIANSMOOTH'); s.lambda_factor = 0.4; s.iterations = 1; s.use_volume_preserve = True
bpy.ops.object.modifier_apply(modifier="dec"); bpy.ops.object.modifier_apply(modifier="smooth")
bpy.ops.object.shade_smooth()
print("TRIS", len(o.data.polygons))

sc = bpy.context.scene
bb = [o.matrix_world @ mathutils.Vector(c) for c in o.bound_box]
mn = [min(v[i] for v in bb) for i in range(3)]; mx = [max(v[i] for v in bb) for i in range(3)]
c = mathutils.Vector([(a + b) / 2 for a, b in zip(mn, mx)])
S = 1.25 * max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2])
views = {"lateral": (0, -1, 0), "medial": (0, 1, 0), "bottom": (0, 0, -1), "top": (0, 0, 1), "back": (-1, 0, 0)}
for name, d in views.items():
    d = mathutils.Vector(d)
    cd = bpy.data.cameras.new("cam_" + name); cd.type = 'ORTHO'; cd.ortho_scale = S
    cam = bpy.data.objects.new("cam_" + name, cd); sc.collection.objects.link(cam)
    cam.location = c + d * 5
    if name == "bottom":
        cam.rotation_euler = mathutils.Euler((math.pi, 0, 0))   # looking up, +X stays right
    elif name == "top":
        cam.rotation_euler = mathutils.Euler((0, 0, 0))         # looking down, toe (+X) to the right
    else:
        cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()

sc.render.engine = 'BLENDER_WORKBENCH'
sc.display.shading.light = 'FLAT'; sc.display.shading.color_type = 'SINGLE'
sc.display.shading.single_color = (1, 1, 1)
sc.render.resolution_x = sc.render.resolution_y = 1024
sc.render.film_transparent = True
for name in views:
    sc.camera = bpy.data.objects["cam_" + name]
    sc.render.filepath = f"{work}/sil-{name}.png"
    bpy.ops.render.render(write_still=True)
json.dump({"ortho_scale": S}, open(f"{work}/meta.json", "w"))
bpy.ops.wm.save_as_mainfile(filepath=f"{work}/prep.blend")
