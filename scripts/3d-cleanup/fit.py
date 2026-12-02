# Stage B: fit each reference photo's cutout onto the model's silhouette from
# the matching camera (scale, stretch, rotate, shift; for top/bottom/back also
# 90-degree turns and mirroring), then warp the photo into that camera's frame.
# Each view may list several candidate photos (e.g. both shoes of a pair);
# the best-fitting one wins.
import sys, json, itertools
import numpy as np
from PIL import Image

work, cutdir = sys.argv[1], sys.argv[2]
views = json.loads(sys.argv[3])          # {"lateral": "a.webp" | ["a.webp", "b.webp"], ...}
R = 512
CORNERS = lambda w, h: np.array([[0, w, w, 0], [0, 0, h, h], [1, 1, 1, 1]])

def load_sil(name):
    return np.asarray(Image.open(f"{work}/sil-{name}.png").convert("RGBA").resize((R, R)))[..., 3] > 128

def affine(sx, sy, th, tx, ty, flip):
    c, s = np.cos(th), np.sin(th)
    M = np.array([[c, -s], [s, c]]) @ np.diag([sx, sy]) @ np.diag([-1.0 if flip else 1.0, 1.0])
    return np.array([[M[0, 0], M[0, 1], tx], [M[1, 0], M[1, 1], ty], [0, 0, 1]])

def warp(img, A, size):
    inv = np.linalg.inv(A)
    return img.transform((size, size), Image.AFFINE, tuple(inv[:2].ravel()), resample=Image.BILINEAR)

def iou(alpha_img, A, sil):
    w = np.asarray(warp(alpha_img, A, R)) > 128
    return (w & sil).sum() / max(1, (w | sil).sum())

def fit_one(photo, name, sil, sb):
    pw, ph = photo.size; alpha = photo.getchannel("A")
    rots = [0, np.pi / 2, np.pi, 3 * np.pi / 2] if name in ("bottom", "top") else [0]
    flips = [False, True] if name in ("bottom", "top", "back") else [False]
    best = None
    for th0, flip in itertools.product(rots, flips):
        cc = affine(1, 1, th0, 0, 0, flip) @ CORNERS(pw, ph)
        sx0 = (sb[2] - sb[0]) / np.ptp(cc[0]); sy0 = (sb[3] - sb[1]) / np.ptp(cc[1])
        if th0 in (np.pi / 2, 3 * np.pi / 2): sx0, sy0 = sy0, sx0
        p = [sx0, sy0, th0, 0.0, 0.0]
        cc = affine(*p, flip) @ CORNERS(pw, ph)
        p[3] = sb[0] - cc[0].min(); p[4] = sb[1] - cc[1].min()
        score = iou(alpha, affine(*p, flip), sil)
        steps = [0.03 * p[0], 0.03 * p[1], 0.02, 4.0, 4.0]
        for _ in range(60):
            improved = False
            for k in range(5):
                for sgn in (1, -1):
                    q = list(p); q[k] += sgn * steps[k]
                    sc = iou(alpha, affine(*q, flip), sil)
                    if sc > score: p, score, improved = q, sc, True
            if not improved:
                steps = [s * 0.5 for s in steps]
                if steps[3] < 0.25: break
        # A mirrored shoe is the other foot: only use it if clearly better.
        eff = score - (0.015 if flip and name != "bottom" else 0)
        if best is None or eff > best[0]: best = (eff, score, p, flip)
    return best

report = {}
for name, fnames in views.items():
    if isinstance(fnames, str): fnames = [fnames]
    sil = load_sil(name)
    ys, xs = np.nonzero(sil); sb = (xs.min(), ys.min(), xs.max(), ys.max())
    best = None
    for fname in fnames:
        photo = Image.open(f"{cutdir}/{fname}").convert("RGBA")
        r = fit_one(photo, name, sil, sb)
        if best is None or r[0] > best[0]: best = r + (photo, fname)
    _, score, p, flip, photo, fname = best
    report[name] = [round(float(score), 3), fname, "mirrored" if flip else ""]
    warp(photo, np.diag([8, 8, 1]) @ affine(*p, flip), 4096).save(f"{work}/proj-{name}.png")
    ov = Image.open(f"{work}/sil-{name}.png").convert("RGBA").resize((R, R))
    tint = Image.composite(Image.new("RGBA", ov.size, (255, 0, 0, 90)), Image.new("RGBA", ov.size, (0, 0, 0, 0)), ov.getchannel("A"))
    canvas = Image.new("RGBA", (R, R), (255, 255, 255, 255)); canvas.alpha_composite(warp(photo, affine(*p, flip), R)); canvas.alpha_composite(tint)
    canvas.convert("RGB").save(f"{work}/fit-{name}.jpg")
json.dump(list(views), open(f"{work}/views.json", "w"))
print(json.dumps(report))
