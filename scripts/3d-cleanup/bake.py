# Stage C (Blender): bake each fitted photo onto the model's own UV layout,
# plus a mask = photo coverage x facing x visibility (sun from the camera,
# with shadows, so hidden surfaces don't get the photo smeared onto them).
import bpy, sys, json, mathutils
argv = sys.argv[sys.argv.index("--") + 1:]
work, res = argv[0], int(argv[1])
bpy.ops.wm.open_mainfile(filepath=f"{work}/prep.blend")
sc = bpy.context.scene
S = json.load(open(f"{work}/meta.json"))["ortho_scale"]
o = bpy.data.objects["shoe"]
orig_mat = o.material_slots[0].material

# Save the AI base-colour texture for the merge step.
for n in orig_mat.node_tree.nodes:
    if n.type == 'TEX_IMAGE' and n.image and any(l.to_socket.name == 'Base Color' for l in n.outputs[0].links):
        n.image.filepath_raw = f"{work}/orig.png"; n.image.file_format = 'PNG'; n.image.save()
        print("ORIG", n.image.size[:])

sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
sc.render.bake.margin = 16; sc.render.bake.use_clear = True
world = bpy.data.worlds.new("w"); world.use_nodes = True
world.node_tree.nodes["Background"].inputs[1].default_value = 0.0; sc.world = world
sun_d = bpy.data.lights.new("sun", 'SUN'); sun_d.energy = 1.0; sun_d.angle = 0.0
sun = bpy.data.objects.new("sun", sun_d); sc.collection.objects.link(sun)

mat = bpy.data.materials.new("bake"); mat.use_nodes = True
nt = mat.node_tree; nt.nodes.clear()
tc = nt.nodes.new("ShaderNodeTexCoord")
mul = nt.nodes.new("ShaderNodeVectorMath"); mul.operation = 'MULTIPLY_ADD'
mul.inputs[1].default_value = (1 / S, 1 / S, 0); mul.inputs[2].default_value = (0.5, 0.5, 0)
tex = nt.nodes.new("ShaderNodeTexImage"); tex.extension = 'CLIP'
emit = nt.nodes.new("ShaderNodeEmission"); diff = nt.nodes.new("ShaderNodeBsdfDiffuse")
out = nt.nodes.new("ShaderNodeOutputMaterial")
target = nt.nodes.new("ShaderNodeTexImage")
nt.links.new(tc.outputs["Camera"], mul.inputs[0]); nt.links.new(mul.outputs[0], tex.inputs[0])
nt.links.new(tex.outputs["Color"], emit.inputs["Color"]); nt.links.new(tex.outputs["Alpha"], diff.inputs["Color"])
for slot in o.material_slots: slot.material = mat
nt.nodes.active = target; target.select = True

for name in json.load(open(f"{work}/views.json")):
    cam = bpy.data.objects["cam_" + name]; sc.camera = cam
    sun.rotation_euler = cam.rotation_euler          # light travels along the view direction
    tex.image = bpy.data.images.load(f"{work}/proj-{name}.png")
    tex.image.colorspace_settings.name = 'sRGB'
    # colour
    img = bpy.data.images.new(f"col-{name}", res, res, alpha=False); target.image = img
    nt.links.new(emit.outputs[0], out.inputs[0]); sc.cycles.samples = 1
    bpy.ops.object.bake(type='EMIT')
    img.filepath_raw = f"{work}/col-{name}.png"; img.file_format = 'PNG'; img.save()
    # coverage x facing x visibility
    img2 = bpy.data.images.new(f"msk-{name}", res, res, alpha=False, float_buffer=True); target.image = img2
    img2.colorspace_settings.name = 'Non-Color'
    nt.links.new(diff.outputs[0], out.inputs[0]); sc.cycles.samples = 4
    b = sc.render.bake; b.use_pass_direct = True; b.use_pass_indirect = False; b.use_pass_color = True
    bpy.ops.object.bake(type='DIFFUSE')
    img2.filepath_raw = f"{work}/msk-{name}.exr"; img2.file_format = 'OPEN_EXR'; img2.save()
    print("BAKED", name)

# Ambient occlusion: how much light reaches each spot. Darkens the gaps
# between laces, under overlays and along seams so the shoe reads as solid.
nt.links.new(diff.outputs[0], out.inputs[0])
sc.world.light_settings.distance = 0.035
ao = bpy.data.images.new("ao", res, res, alpha=False, float_buffer=True); ao.colorspace_settings.name = 'Non-Color'
target.image = ao; sc.cycles.samples = 48
bpy.ops.object.bake(type='AO')
ao.filepath_raw = f"{work}/ao.exr"; ao.file_format = 'OPEN_EXR'; ao.save()
print("BAKED ao")
