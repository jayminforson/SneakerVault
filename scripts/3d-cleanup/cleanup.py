#!/usr/bin/env python3
"""Tidy an AI-generated sneaker model (e.g. from Tripo) using real photos.

Slims the mesh, bakes the photos onto every side they show (outer and inner
side, sole, and optionally top and back), colour-shifts the rest of the
texture to match, repaints the lace cords as clean laces, adds contact
shadows and surface relief, makes the materials matte and exports a small
Draco GLB. Check lacecheck*.png / fit-*.jpg in the work folder afterwards.

    python3 scripts/3d-cleanup/cleanup.py MODEL.glb OUT.glb \
        --lateral side.jpg --medial other-side.jpg --sole sole.jpg \
        [--top top.jpg@0-0.5 --top top.jpg@0.5-1] [--back back.jpg@0-0.5 ...] \
        [--metal 0] [--rough 0.6] [--work /tmp/work]

Photos must be on a plain white background:
  --lateral  straight side view, toe pointing RIGHT
  --medial   the opposite side, toe pointing LEFT
  --sole     straight-on sole, any orientation
  --top      straight-down top view, any orientation (optional)
  --back     straight-on heel view (optional)
Add "@from-to" to crop a photo horizontally (fractions of its width), e.g.
"pair.jpg@0-0.5" for the left shoe of a pair. Give several candidates for a
view (e.g. both shoes) and the best-fitting one is used automatically.
--metal: 0 for leather/suede; ~0.35 for silver overlays. --rough: minimum roughness.
--turn 180: use if the fits in fit-lateral.jpg look backwards (the model's toe points left).

Needs Blender 4.5 at /Applications/Blender.app and python3 with Pillow + NumPy.
"""
import argparse, json, os, subprocess, sys, tempfile
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
BLENDER = "/Applications/Blender.app/Contents/MacOS/Blender"

ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument("model"); ap.add_argument("out")
for v in ("lateral", "medial", "sole"): ap.add_argument(f"--{v}", action="append", required=True)
for v in ("top", "back"): ap.add_argument(f"--{v}", action="append", default=[])
ap.add_argument("--metal", type=float, default=0.0); ap.add_argument("--rough", type=float, default=0.6)
ap.add_argument("--work", default=None)
ap.add_argument("--turn", type=float, default=0.0, help="degrees to turn the model if its toe does not point right (e.g. 180)")
a = ap.parse_args()
work = a.work or tempfile.mkdtemp(prefix="shoe-"); cut = f"{work}/cut"; os.makedirs(cut, exist_ok=True)

def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode: sys.exit(f"Step failed: {' '.join(cmd[:4])}\n{r.stdout[-1500:]}\n{r.stderr[-1500:]}")
    return r.stdout

print("1/5 slimming mesh and rendering silhouettes"); run([BLENDER, "-b", "--factory-startup", "--python", f"{HERE}/prep.py", "--", a.model, work, "80000", str(a.turn)])
views = {}
for v, items in (("lateral", a.lateral), ("medial", a.medial), ("bottom", a.sole), ("top", a.top), ("back", a.back)):
    names = []
    for i, spec in enumerate(items):
        path, _, crop = spec.partition("@")
        im = Image.open(path).convert("RGB")
        if crop:
            x0, x1 = (float(x) for x in crop.split("-"))
            im = im.crop((int(im.width * x0), 0, int(im.width * x1), im.height))
        src = f"{cut}/{v}-{i}-src.png"; im.save(src)
        run([sys.executable, "-W", "ignore", f"{REPO}/scripts/hero-cutout.py", src, f"{cut}/{v}-{i}.webp", "254"])
        names.append(f"{v}-{i}.webp")
    if names: views[v] = names
print("2/5 fitting photos:", run([sys.executable, "-W", "ignore", f"{HERE}/fit.py", work, cut, json.dumps(views)]).strip())
print("3/5 baking photos and shadows onto the model"); run([BLENDER, "-b", "--factory-startup", "--python", f"{HERE}/bake.py", "--", work, "2048"])
print("4/5 finding the laces"); run([BLENDER, "-b", "--factory-startup", "--python", f"{HERE}/lacemask.py", "--", work, "2048", "0.004", "10"])
print("5/5 merging textures and exporting"); run([BLENDER, "-b", "--factory-startup", "--python", f"{HERE}/finish.py", "--", work, a.out, str(a.metal), str(a.rough)])
print(f"Done: {a.out} ({os.path.getsize(a.out) / 1e6:.1f} MB). Check the fits in {work}/fit-*.jpg")
