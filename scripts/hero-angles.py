#!/usr/bin/env python3
"""Generate extra turntable angles for the landing hero.

For each hero shoe it takes the gallery frames that show the shoe from a
different angle (a 3/4 view, the other side), cuts the flat white studio
background off with the same flood-fill used by hero-cutout.py, then pads
every frame onto the EXISTING hero cutout's canvas — same height, bottom
aligned (the soles all sit on the same line), centred sideways — so the
hero can cross-fade between angles without the shoe jumping.

  python3 scripts/hero-angles.py                 # write into public/hero
  python3 scripts/hero-angles.py --out /tmp/ang  # preview first

Frames are listed by hand because the catalogue is frozen and only some
gallery shots are usable: pair shots and outsole shots are skipped, a
frame whose cut-out comes out fragmented is dropped with a warning, and
`"mirror"` stands in for the far side of a shoe whose gallery only has
pair/outsole extras (the White Cement AJ4 is swoosh-less and near
symmetric, so a flip reads as the real medial side).
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
CUTOUT = ROOT / "scripts" / "hero-cutout.py"
CATALOGUE = ROOT / "data" / "sneakers.json"
PUBLIC_HERO = ROOT / "public" / "hero"
THRESHOLD = "254"  # matches how the original hero cut-outs were made

# Gallery frames (indices into the product's `images`) that show ONE shoe
# from a usable angle, in turntable order: side profile first, then the
# frames that rotate toward the front — a frame that only differs from the
# previous one by a hair goes BEFORE the clearly-turned one, so each step
# of the cross-fade is a small turn rather than a jump.
FRAMES = {
    # Gallery only has pair/outsole extras — flip the (near symmetric) main.
    "air-jordan-4-retro-og-white-cement": [0, "mirror"],
    "asics-gel-kayano-14-pink-glo": [0, 2, 1],
    "jordan-x-travis-scott-air-jordan-1-low-og-medium-olive": [0, 1, 4],
    "nike-air-max-95-og-neon-2025": [0, 1, 4],
    "new-balance-1906r-castlerock-natural-indigo": [0, 5, 1],
    "adidas-samba-og": [0, 1],
}


def cut(src: Path, dst: Path) -> tuple[int, int] | None:
    """Run the shared flood-fill cut-out; returns the size or None on failure."""
    proc = subprocess.run(
        [sys.executable, str(CUTOUT), str(src), str(dst), THRESHOLD],
        capture_output=True, text=True,
    )
    if proc.returncode != 0:
        print(f"  ! cut failed: {proc.stderr.strip().splitlines()[-1] if proc.stderr else 'unknown'}")
        return None
    with Image.open(dst) as im:
        return im.size


def pad_to(im: Image.Image, canvas: tuple[int, int]) -> Image.Image:
    """Bottom-align and centre a cut-out on the shared hero canvas."""
    w, h = canvas
    im = im.copy()
    if im.height > h or im.width > w:
        im.thumbnail((w, h), Image.LANCZOS)
    out = Image.new("RGBA", canvas, (0, 0, 0, 0))
    out.paste(im, ((w - im.width) // 2, h - im.height), im)
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(PUBLIC_HERO))
    args = ap.parse_args()
    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)

    catalogue = json.loads(CATALOGUE.read_text())
    work = Path(tempfile.mkdtemp(prefix="hero-angles-"))
    missing = 0

    for product_id, indices in FRAMES.items():
        product = next((p for p in catalogue if p["id"] == product_id), None)
        if not product:
            print(f"! {product_id}: not in catalogue")
            missing += 1
            continue
        main_path = PUBLIC_HERO / f"{product_id}.webp"
        if not main_path.exists():
            print(f"! {product_id}: no existing hero cut-out at {main_path}")
            missing += 1
            continue
        with Image.open(main_path) as main_im:
            canvas = main_im.size  # every angle shares the hero's exact canvas

        images = product.get("images") or []
        for n, index in enumerate(indices, start=1):
            if n == 1:
                continue  # angle 1 IS the existing hero cut-out
            dst = out_dir / f"{product_id}-a{n}.webp"
            if index == "mirror":
                # The far side of the shoe: a horizontal flip of the main
                # cut-out, which lands on the same canvas for free.
                with Image.open(main_path) as main_im:
                    ImageOps.mirror(main_im.convert("RGBA")).save(
                        dst, "WEBP", quality=88, method=6
                    )
                print(f"✓ {dst.name}  canvas {canvas[0]}×{canvas[1]}  (mirrored main)")
                continue
            if index >= len(images):
                print(f"! {product_id}: frame {index} missing")
                missing += 1
                continue
            raw = work / f"{product_id}-{index}.webp"
            if not raw.exists():
                urllib.request.urlretrieve(images[index], raw)
            cutout = work / f"{product_id}-{index}-cut.webp"
            if cut(raw, cutout) is None:
                missing += 1
                continue
            with Image.open(cutout) as im:
                im = im.convert("RGBA")
                # Reject fragments: a usable angle fills a healthy part of
                # the frame the hero already uses.
                if im.width * im.height < canvas[0] * canvas[1] * 0.18:
                    print(f"! {product_id}: frame {index} cut too small ({im.size}), skipped")
                    missing += 1
                    continue
                padded = pad_to(im, canvas)
            padded.save(dst, "WEBP", quality=88, method=6)
            print(f"✓ {dst.name}  canvas {canvas[0]}×{canvas[1]}  (frame {index})")

    if missing:
        print(f"\n{missing} frame(s) skipped")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
