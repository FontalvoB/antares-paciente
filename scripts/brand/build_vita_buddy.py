"""Genera las imágenes de Vita (Bubble Buddy) desde el máster transparente.

Uso:  python scripts/brand/build_vita_buddy.py [--web RUTA] [--erp RUTA]

Fuente única: `vita-buddy-1024.png`. Los iconos de las tiendas (AppIcon,
launcher, favicon, PWA) ya salieron de este mismo máster y no se regeneran.
El rostro se separa del cuerpo para poder parpadear: la boca va en `body` y los
ojos en capas. Requiere Pillow, numpy y scipy.
"""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve

HERE = Path(__file__).resolve().parent
APP = HERE.parents[1]
INK = (74, 34, 104, 255)
EYES, EYE_Y, RX, RY = (440, 580), 476.5, 17.3, 27
MOUTH = (463.5, 560), (510, 577), (556.7, 560)
SS = 4


def fill(img, mask):
    """Relleno armónico: continúa los degradados del cuerpo bajo el rostro."""
    a = np.asarray(img, float).copy()
    ys, xs = np.nonzero(mask)
    idx = -np.ones(mask.shape, int)
    idx[ys, xs] = np.arange(len(ys))
    rows, cols, vals = [np.arange(len(ys))], [np.arange(len(ys))], [np.full(len(ys), 4.0)]
    b = np.zeros((len(ys), 3))
    for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        n = idx[ys + dy, xs + dx]
        inside = n >= 0
        rows.append(np.nonzero(inside)[0]); cols.append(n[inside]); vals.append(np.full(inside.sum(), -1.0))
        b[~inside] += a[ys[~inside] + dy, xs[~inside] + dx, :3]
    m = coo_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols)))).tocsr()
    for c in range(3):
        a[ys, xs, c] = spsolve(m, b[:, c])
    return Image.fromarray(np.clip(np.rint(a), 0, 255).astype(np.uint8), "RGBA")


def layer(draw_fn):
    big = Image.new("RGBA", (1024 * SS, 1024 * SS), INK[:3] + (0,))
    draw_fn(ImageDraw.Draw(big))
    return big.resize((1024, 1024), Image.LANCZOS)


def ell(d, x, y, rx, ry, color):
    d.ellipse([(x - rx) * SS, (y - ry) * SS, (x + rx) * SS, (y + ry) * SS], fill=color)


def eyes(kind):
    def go(d):
        for x in EYES:
            if kind == "closed":
                d.rounded_rectangle([(x - 19) * SS, (EYE_Y + 2) * SS, (x + 19) * SS, (EYE_Y + 10) * SS], 4 * SS, fill=INK)
                continue
            gx, gy = (13, -10) if kind == "gaze" else (0, 0)
            ry = 13 if kind == "half" else RY
            y = EYE_Y + (6 if kind == "half" else 0) + gy
            ell(d, x + gx, y, RX, ry, INK)
            ell(d, x + gx + 5, y - ry * 0.4, 6.4, 6.4 if kind != "half" else 4, (206, 194, 222, 255))
    return layer(go)


def mouth(d):
    (x0, y0), (cx, cy), (x1, y1) = MOUTH
    for t in np.linspace(0, 1, 240):
        x = (1 - t) ** 2 * x0 + 2 * t * (1 - t) * cx + t * t * x1
        y = (1 - t) ** 2 * y0 + 2 * t * (1 - t) * cy + t * t * y1
        ell(d, x, y, 5.6, 5.6, INK)


master = Image.open(HERE / "vita-buddy-1024.png").convert("RGBA")
hole = Image.new("L", master.size, 0)
hd = ImageDraw.Draw(hole)
for ex in EYES:
    hd.ellipse([ex - RX - 9, EYE_Y - RY - 9, ex + RX + 9, EYE_Y + RY + 9], fill=255)
hd.rounded_rectangle([450, 546, 570, 584], 14, fill=255)
bare = fill(master, np.asarray(hole) > 0)
body = Image.alpha_composite(bare, layer(mouth))
BOX = master.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()


def place(src, canvas, cx, cy, width, halo=0.0, shadow=0.0):
    """Coloca el recorte del máster con ancho `width` y centro (cx, cy)."""
    w, h = canvas
    out = Image.new("RGBA", canvas, (0, 0, 0, 0))
    scale = width / (BOX[2] - BOX[0])
    height = (BOX[3] - BOX[1]) * scale
    if halo:
        yy, xx = np.mgrid[0:h, 0:w]
        r = np.hypot(xx + 0.5 - cx, yy + 0.5 - cy)
        end = min(cx, cy, w - cx, h - cy)
        t = np.clip((end - r) / (end - width * 0.3), 0, 1)
        g = np.zeros((h, w, 4), np.uint8)
        g[..., :3] = (168, 140, 240)
        g[..., 3] = (halo * 255 * t * t * (3 - 2 * t)).astype(np.uint8)
        out = Image.fromarray(g, "RGBA")
    if shadow:
        s = Image.new("RGBA", canvas, (62, 40, 112, 0))
        by = cy + height / 2
        ImageDraw.Draw(s).ellipse([cx - width * 0.32, by - height * 0.02, cx + width * 0.32, by + height * 0.08],
                                  fill=(62, 40, 112, int(255 * shadow)))
        out.alpha_composite(s.filter(ImageFilter.GaussianBlur(width * 0.035)))
    piece = src.crop(BOX).resize((round(width), round(height)), Image.LANCZOS)
    out.alpha_composite(piece, (round(cx - width / 2), round(cy - height / 2)))
    return out


def save(im, path, **kw):
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path, **({"quality": 90, "alpha_quality": 100, "method": 6} if path.suffix == ".webp" else {"optimize": True}), **kw)


def square(src, n, frac=0.94):
    return place(src, (n, n), n / 2, n / 2, n * frac)


ap = argparse.ArgumentParser()
ap.add_argument("--web", type=Path)
ap.add_argument("--erp", type=Path)
args = ap.parse_args()

pub = APP / "public/brand/vita"
save(square(master, 800), pub / "vita-800.webp")
save(square(body, 512), pub / "expressions/body.webp")
for k in ("open", "half", "closed", "gaze"):
    save(square(eyes(k), 512), pub / f"expressions/eyes-{k}.webp")
# Mismo encuadre que las imágenes que sustituyen: el CSS recorta por porcentaje.
save(place(master, (636, 718), 275, 357, 322, halo=0.30, shadow=0.34), APP / "src/assets/vita/vita-home.webp")
save(place(master, (390, 390), 170, 168, 200, halo=0.30, shadow=0.34), APP / "src/assets/vita/vita-insight.webp")
if args.web:
    d = args.web / "src/assets/vita"
    save(square(master, 256), d / "vita.webp")
    save(square(body, 400), d / "vita-body.webp")
    save(square(eyes("open"), 400), d / "vita-eyes.webp")
if args.erp:
    d = args.erp / "public/brand/vita"
    save(square(master, 256), d / "vita.webp")
    save(square(bare, 512), d / "vita-body.webp")
