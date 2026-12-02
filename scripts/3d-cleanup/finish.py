# Stage D (Blender): merge baked photos with a colour-corrected AI texture,
# make materials matte, and export a compressed GLB.
import bpy, sys, json, numpy as np
argv = sys.argv[sys.argv.index("--") + 1:]
work, out_glb, metal_scale, rough_min = argv[0], argv[1], float(argv[2]), float(argv[3])
res = int(argv[4]) if len(argv) > 4 else 2048
lace_hex = argv[5] if len(argv) > 5 and argv[5] != "-" else ""     # optional fixed lace colour, e.g. f2f2ee
# Web delivery: the relief map is fine detail, so it ships at half size;
# textures go out as WebP, which is much smaller than JPEG at the same look.
import os as _os
NORMAL_RES = int(_os.environ.get("NORMAL_RES", "1024"))
MR_RES = int(_os.environ.get("MR_RES", "512"))
IMG_FORMAT = _os.environ.get("IMG_FORMAT", "WEBP")
IMG_QUALITY = int(_os.environ.get("IMG_QUALITY", "80"))
bpy.ops.wm.open_mainfile(filepath=f"{work}/prep.blend")
o = bpy.data.objects["shoe"]; mat = o.material_slots[0].material; nt = mat.node_tree

def px(img):
    a = np.empty(img.size[0] * img.size[1] * 4, dtype=np.float32); img.pixels.foreach_get(a)
    return a.reshape(img.size[1], img.size[0], 4)

orig = bpy.data.images.load(f"{work}/orig.png"); orig.scale(res, res); O = px(orig)[..., :3]
# Each texel takes its colour from the photos that see it best: weights grow
# steeply with how squarely a camera faces the surface (cos^4), so the most
# head-on photo dominates and neighbouring photos blend in softly at the seams.
# Only surfaces no photo sees reasonably (cos < ~0.2) fall back to the AI texture.
num = np.zeros_like(O); den = np.zeros(O.shape[:2], np.float32); Wc = np.zeros(O.shape[:2], np.float32)
for name in json.load(open(f"{work}/views.json")):
    C = px(bpy.data.images.load(f"{work}/col-{name}.png"))[..., :3]
    M = px(bpy.data.images.load(f"{work}/msk-{name}.exr"))[..., 0]
    hi = np.percentile(M[M > 1e-4], 99) if (M > 1e-4).any() else 1.0
    m = np.clip(M / hi, 0, 1)
    w = m ** 4 * (m > 0.18)
    num += w[..., None] * C; den += w
    Wc = np.maximum(Wc, np.clip((m - 0.18) / 0.22, 0, 1))
P = num / np.maximum(den, 1e-6)[..., None]
W = Wc

# Colour-correct the AI texture by shifting each of its colour families
# toward what the photos show for that family. Shifts (not a single global
# matrix) keep the AI texture's own contrast and shading.
sel = W > 0.9
X = O[sel]; Y = P[sel]
rng = np.random.default_rng(0)
if len(X) > 120000:
    idx = rng.choice(len(X), 120000, replace=False); X, Y = X[idx], Y[idx]
K = 14
cent = X[rng.choice(len(X), K, replace=False)]
for _ in range(15):
    lab = np.argmin(((X[:, None, :] - cent[None]) ** 2).sum(-1), 1)
    cent = np.stack([X[lab == k].mean(0) if (lab == k).any() else cent[k] for k in range(K)])
shift = np.stack([(Y[lab == k] - X[lab == k]).mean(0) if (lab == k).sum() > 50 else np.zeros(3) for k in range(K)])
flat = O.reshape(-1, 3)
d2 = ((flat[:, None, :] - cent[None]) ** 2).sum(-1)
soft = np.exp(-(d2 - d2.min(1, keepdims=True)) / 0.004); soft /= soft.sum(1, keepdims=True)
Ocm = np.clip(flat + soft @ shift, 0, 1).reshape(O.shape).astype(np.float32)
print("COLOUR SHIFT coverage", round(float(sel.mean()), 3))
F = Wc[..., None] * P + (1 - Wc[..., None]) * Ocm
def blur(a, r):
    # three box passes ~ gaussian; separable, numpy only
    for _ in range(3):
        for ax in (0, 1):
            c = np.cumsum(np.pad(a, [(r + 1, r) if i == ax else (0, 0) for i in range(2)], mode="edge"), axis=ax)
            a = (np.take(c, range(2 * r + 1, c.shape[ax]), axis=ax) - np.take(c, range(0, c.shape[ax] - 2 * r - 1), axis=ax)) / (2 * r + 1)
    return a

# Laces: the AI's lace cords rarely line up with the laces in the top photo,
# so painting the photo onto them looks like a print. Instead give the cords
# themselves a clean lace colour (sampled from the photo) with a fine weave.
import os
if os.path.exists(f"{work}/lacemask.png"):
    lm = bpy.data.images.load(f"{work}/lacemask.png")
    if lm.size[0] != res: lm.scale(res, res)
    LM = np.clip(blur(px(lm)[..., 0], max(1, res // 1024)) * 1.4, 0, 1)
    sel = (LM > 0.6) & (W > 0.4)
    src = P
    if sel.sum() <= 200:            # no photo over the laces: use the cords' own colour
        sel = LM > 0.6; src = F
    if sel.sum() > 200:
        cand = src[sel]; lumc = cand @ np.array([0.299, 0.587, 0.114], np.float32)
        lace_col = np.median(cand[lumc >= np.percentile(lumc, 60)], axis=0)
        if lace_hex: lace_col = np.array([int(lace_hex[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)
        yy, xx = np.mgrid[0:res, 0:res].astype(np.float32)
        weave = 0.94 + 0.06 * np.sin((xx + yy) * (2 * np.pi / max(3, res / 512))) * np.sin((xx - yy) * (2 * np.pi / max(3, res / 512)))
        lace = np.clip(lace_col[None, None, :] * weave[..., None], 0, 1)
        a = (LM * 0.92)[..., None]
        F = F * (1 - a) + lace * a
        print("LACE colour", np.round(lace_col * 255).astype(int).tolist(), "texels", int(sel.sum()))

# Contact shadows from the real geometry (gaps between laces, under overlays).
if __import__("os").path.exists(f"{work}/ao.exr"):
    aoimg = bpy.data.images.load(f"{work}/ao.exr")
    if aoimg.size[0] != res: aoimg.scale(res, res)
    AO = px(aoimg)[..., 0]
    F = F * (0.45 + 0.55 * np.clip(AO, 0, 1))[..., None]

# Surface relief: fine detail in the photo (lace edges, weave, stitching,
# perforations) becomes a normal map, so it catches light like real fabric.
lum = F @ np.array([0.299, 0.587, 0.114], np.float32)
height = lum - blur(lum, max(2, res // 512))
height = np.clip(height, -0.25, 0.25)
dy, dx = np.gradient(height)
k = 6.0 * res / 2048
n = np.stack([-dx * k, -dy * k, np.ones_like(dx)], -1)
n /= np.linalg.norm(n, axis=-1, keepdims=True)
nimg = bpy.data.images.new("normal", res, res, alpha=False); nimg.colorspace_settings.name = 'Non-Color'
nimg.pixels.foreach_set(np.concatenate([n * 0.5 + 0.5, np.ones(n.shape[:2] + (1,), np.float32)], -1).astype(np.float32).ravel())

final = bpy.data.images.new("basecolor", res, res, alpha=False)
final.pixels.foreach_set(np.concatenate([F, np.ones(F.shape[:2] + (1,), np.float32)], -1).ravel())
final.filepath_raw = f"{work}/basecolor.png"; final.file_format = 'PNG'; final.save()

# Rewire the material: new base colour, tamer metal/roughness, no volume.
bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
for n in list(nt.nodes):
    if n.type == 'TEX_IMAGE' and n.image:
        targets = [l.to_socket for l in n.outputs[0].links]
        if any(t.name == 'Base Color' for t in targets):
            n.image = final; n.image.colorspace_settings.name = 'sRGB'
        elif any(t.node.type == 'SEPARATE_COLOR' for t in targets):
            img = n.image; img.scale(MR_RES, MR_RES); a = px(img)
            a[..., 1] = np.maximum(a[..., 1], rough_min)   # roughness (G)
            a[..., 2] *= metal_scale                        # metallic (B)
            new = bpy.data.images.new("mr", MR_RES, MR_RES, alpha=False); new.colorspace_settings.name = 'Non-Color'
            new.pixels.foreach_set(a.ravel()); n.image = new
        else:
            for l in list(n.outputs[0].links): nt.links.remove(l)
            nt.nodes.remove(n)
nm = nt.nodes.new("ShaderNodeNormalMap"); nm.space = 'TANGENT'; nm.inputs["Strength"].default_value = 1.0
ntex = nt.nodes.new("ShaderNodeTexImage"); ntex.image = nimg
nt.links.new(ntex.outputs["Color"], nm.inputs["Color"]); nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
if nimg.size[0] != NORMAL_RES: nimg.scale(NORMAL_RES, NORMAL_RES)
for key in ("Transmission Weight", "Coat Weight"):
    if key in bsdf.inputs: bsdf.inputs[key].default_value = 0.0
if "Specular IOR Level" in bsdf.inputs: bsdf.inputs["Specular IOR Level"].default_value = 0.35
outn = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
for l in list(outn.inputs['Volume'].links): nt.links.remove(l)
for n in [n for n in nt.nodes if n.type in ('VOLUME_ABSORPTION', 'VOLUME_SCATTER', 'PRINCIPLED_VOLUME')]: nt.nodes.remove(n)
for slot in o.material_slots: slot.material = mat

for ob in list(bpy.data.objects):
    if ob.name != "shoe": bpy.data.objects.remove(ob)
bpy.ops.export_scene.gltf(filepath=out_glb, export_format='GLB', use_selection=False,
    export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6,
    export_image_format=IMG_FORMAT, export_image_quality=IMG_QUALITY,
    export_draco_position_quantization=12, export_draco_normal_quantization=8, export_draco_texcoord_quantization=12,
    export_cameras=False, export_lights=False)
print("EXPORTED", out_glb)
