# Find the laces geometrically: they are the cords standing proud of the
# shoe's underlying surface across the lacing area. Compare the mesh with a
# heavily smoothed copy; vertices well outside it in the lace zone are laces.
# Writes the mask as a vertex colour, renders a check image, and bakes the
# mask into the model's UV layout (lacemask.png).
import bpy, sys, json, mathutils, numpy as np
argv = sys.argv[sys.argv.index("--") + 1:]
work, res = argv[0], int(argv[1])
thr = float(argv[2]) if len(argv) > 2 else 0.004
iters = int(argv[3]) if len(argv) > 3 else 10
tag = argv[4] if len(argv) > 4 and argv[4] != "-" else ""
x0, x1, z0 = (float(v) for v in argv[5:8]) if len(argv) > 7 else (0.40, 0.80, 0.45)
bpy.ops.wm.open_mainfile(filepath=f"{work}/prep.blend")
sc = bpy.context.scene
o = bpy.data.objects["shoe"]; me = o.data
n = len(me.vertices)
P = np.empty(n * 3, np.float32); me.vertices.foreach_get("co", P); P = P.reshape(-1, 3)

# Smoothed copy
sm = o.copy(); sm.data = me.copy(); sc.collection.objects.link(sm)
mod = sm.modifiers.new("s", 'LAPLACIANSMOOTH'); mod.lambda_factor = 1.0; mod.iterations = iters; mod.use_volume_preserve = False
dg = bpy.context.evaluated_depsgraph_get(); ev = sm.evaluated_get(dg).to_mesh()
S = np.empty(n * 3, np.float32); ev.vertices.foreach_get("co", S); S = S.reshape(-1, 3)
N = np.empty(n * 3, np.float32); ev.vertices.foreach_get("normal", N); N = N.reshape(-1, 3)
sm.evaluated_get(dg).to_mesh_clear(); bpy.data.objects.remove(sm)

d = ((P - S) * N).sum(1)                     # outward offset from the smooth surface
mn, mx = P.min(0), P.max(0); L = mx - mn
u = (P - mn) / L                             # 0..1 box coords (x: heel->toe, z: up)
zone = (u[:, 0] > x0) & (u[:, 0] < x1) & (np.abs(P[:, 1] - (mn[1] + mx[1]) / 2) < 0.30 * L[1]) & (u[:, 2] > z0)
lace = zone & (d > thr * L[0])
# grow slightly so whole cords are caught, via edge neighbours
E = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get("vertices", E); E = E.reshape(-1, 2)
for _ in range(3):
    g = lace.copy(); g[E[lace[E[:, 0]], 1]] = True; g[E[lace[E[:, 1]], 0]] = True
    lace = g & zone & (d > 0.3 * thr * L[0])
print("LACE verts", int(lace.sum()), "of", n, "zone", int(zone.sum()))

attr = me.color_attributes.new("lace", 'FLOAT_COLOR', 'POINT')
col = np.zeros((n, 4), np.float32); col[:, 3] = 1; col[lace, :3] = 1
attr.data.foreach_set("color", col.ravel())
np.save(f"{work}/lace_vertices.npy", lace)

# Check render: laces red on grey, looking down at the lacing.
sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'VERTEX'
sc.render.resolution_x = 900; sc.render.resolution_y = 600; sc.render.film_transparent = False
cd = bpy.data.cameras.new("chk"); cam = bpy.data.objects.new("chk", cd); sc.collection.objects.link(cam); sc.camera = cam
cd.lens = 50
target = mathutils.Vector((mn[0] + L[0] * 0.55, (mn[1] + mx[1]) / 2, mn[2] + L[2] * 0.7))
dvec = mathutils.Vector((0.25, -0.45, 0.85)).normalized()
cam.location = target + dvec * 1.2; cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
sc.render.filepath = f"{work}/lacecheck{tag}.png"; bpy.ops.render.render(write_still=True)

if tag: raise SystemExit  # trial run: check image only
# Bake the mask into UV space.
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 1
sc.render.bake.margin = 8
mat = bpy.data.materials.new("m"); mat.use_nodes = True; nt = mat.node_tree; nt.nodes.clear()
a = nt.nodes.new("ShaderNodeAttribute"); a.attribute_name = "lace"
em = nt.nodes.new("ShaderNodeEmission"); out = nt.nodes.new("ShaderNodeOutputMaterial")
nt.links.new(a.outputs["Color"], em.inputs["Color"]); nt.links.new(em.outputs[0], out.inputs[0])
tgt = nt.nodes.new("ShaderNodeTexImage"); img = bpy.data.images.new("lm", res, res, alpha=False); img.colorspace_settings.name = 'Non-Color'
tgt.image = img; nt.nodes.active = tgt
for slot in o.material_slots: slot.material = mat
bpy.ops.object.bake(type='EMIT')
img.filepath_raw = f"{work}/lacemask.png"; img.file_format = 'PNG'; img.save()
print("MASK baked")
