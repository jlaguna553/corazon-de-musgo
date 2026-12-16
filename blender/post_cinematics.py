# -*- coding: utf-8 -*-
"""Postproceso de las cinemáticas: bloom, etalonaje, viñeta, lluvia y rótulos.

Uso:
  python blender/post_cinematics.py intro [--out carpeta]
  python blender/post_cinematics.py boss  [--out carpeta]
"""
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
PROJECT = os.path.dirname(HERE)
FRAME_ROOT = os.path.join(PROJECT, "blender_frames")
W, H = 1280, 720
FPS = 24
FONT_DIR = r"C:\Windows\Fonts"


def font(name, size):
    for fn in (name, "georgia.ttf", "arial.ttf"):
        p = os.path.join(FONT_DIR, fn)
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()


F_TITLE = font("georgiab.ttf", 86)
F_KICK = font("georgiab.ttf", 24)
F_SUB = font("georgiai.ttf", 28)
F_SUB_S = font("georgiai.ttf", 25)
F_SMALL = font("georgia.ttf", 16)
F_B_TITLE = font("georgiab.ttf", 72)
F_B_SUB = font("georgiai.ttf", 26)
F_NARA = font("georgiab.ttf", 118)
F_TAG = font("georgiai.ttf", 19)

_GRID = None


def vignette_mask(strength, inner=0.42, outer=1.04):
    global _GRID
    if _GRID is None:
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        dx = (xx - W / 2) / (W / 2)
        dy = (yy - H / 2) / (H / 2)
        _GRID = np.sqrt(dx * dx + dy * dy) / 1.4142
    r = _GRID
    t = np.clip((r - inner) / (outer - inner), 0, 1)
    t = t * t * (3 - 2 * t)
    return 1.0 - strength * t


VIG_CACHE = {}


def apply_vignette(im, strength):
    key = round(strength, 3)
    if key not in VIG_CACHE:
        VIG_CACHE[key] = vignette_mask(strength)[..., None]
    return im * VIG_CACHE[key]


_RAY_CACHE = {}


def god_rays(im, frame, strength=0.2, src=(0.37, 0.2)):
    key = (round(src[0], 3), round(src[1], 3))
    if key not in _RAY_CACHE:
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        sx, sy = src[0] * W, src[1] * H
        dx = xx - sx
        dy = yy - sy
        ang = np.arctan2(dy, dx)
        r = np.sqrt(dx * dx + dy * dy) / (W * 0.62)
        fall = np.exp(-r * 1.55)
        pat = (0.5 + 0.5 * np.sin(ang * 19.0 + np.sin(ang * 7.0 + 0.7) * 2.2)) ** 2.6
        pat2 = (0.5 + 0.5 * np.sin(ang * 41.0 + 1.3)) ** 2.0
        _RAY_CACHE[key] = (fall * (pat * 0.75 + pat2 * 0.25)).astype(np.float32)
    rays = _RAY_CACHE[key]
    pulse = 0.85 + 0.15 * math.sin(frame * 0.03)
    col = np.array([1.0, 0.76, 0.42], dtype=np.float32)
    return np.clip(im + rays[..., None] * col * strength * pulse, 0, 1)


def letterbox(base, bar=44):
    d = ImageDraw.Draw(base)
    d.rectangle([0, 0, W, bar], fill=(0, 0, 0, 255))
    d.rectangle([0, H - bar, W, H], fill=(0, 0, 0, 255))


def bloom(im, thr, strength, radii=(22, 6), weights=(0.62, 0.38)):
    lum = im[..., 0] * 0.2126 + im[..., 1] * 0.7152 + im[..., 2] * 0.0722
    m = np.clip((lum - thr) / (1.0 - thr + 1e-5), 0, 1)
    bright = (im * m[..., None]).clip(0, 1)
    bimg = Image.fromarray((bright * 255).astype(np.uint8))
    acc = np.zeros_like(im)
    for r, w in zip(radii, weights):
        bl = bimg.filter(ImageFilter.GaussianBlur(r))
        acc += (np.asarray(bl, dtype=np.float32) / 255.0) * w
    glow = np.clip(acc * strength, 0, 1)
    out = 1.0 - (1.0 - im) * (1.0 - glow)
    return out


def grade(im, mode):
    im = np.clip(im, 0, 1)
    lum = (im[..., 0] * 0.2126 + im[..., 1] * 0.7152 + im[..., 2] * 0.0722)[..., None]
    if mode == "intro":
        sat, con, gamma = 1.18, 1.07, 0.95
        tint = np.array([1.035, 1.0, 0.965], dtype=np.float32)
    elif mode == "nara":
        sat, con, gamma = 1.17, 1.09, 0.94
        tint = np.array([1.06, 1.0, 0.92], dtype=np.float32)
    else:
        sat, con, gamma = 1.24, 1.11, 0.94
        tint = np.array([1.0, 1.0, 1.045], dtype=np.float32)
    im = lum + (im - lum) * sat
    im = np.clip(im, 0, 1) ** gamma
    im = (im - 0.5) * con + 0.5
    im = im * tint
    return np.clip(im, 0, 1)


def fade_window(t, t0, t1, fin=0.35, fout=0.35):
    if t < t0 or t > t1:
        return 0.0
    a = min(1.0, (t - t0) / max(fin, 1e-3))
    b = min(1.0, (t1 - t) / max(fout, 1e-3))
    return max(0.0, min(a, b))


def ease(x):
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)


def draw_spaced(draw, xy, text, fnt, fill, spacing=0.0, anchor="mm", stroke_width=0, stroke_fill=None):
    widths = [draw.textlength(ch, font=fnt) for ch in text]
    total = sum(widths) + spacing * max(0, len(text) - 1)
    x, y = xy
    if anchor[0] == "m":
        x -= total / 2
    elif anchor[0] == "r":
        x -= total
    for ch, w in zip(text, widths):
        draw.text((x, y), ch, font=fnt, fill=fill, anchor="l" + anchor[1], stroke_width=stroke_width, stroke_fill=stroke_fill)
        x += w + spacing
    return total


def text_layer(text, fnt, xy, fill, spacing=0.0, stroke=0, stroke_fill=(8, 10, 14), glow=None, glow_radius=14, anchor="mm"):
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    if glow is not None:
        gl = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        gd = ImageDraw.Draw(gl)
        draw_spaced(gd, xy, text, fnt, glow + (255,), spacing, anchor)
        gl = gl.filter(ImageFilter.GaussianBlur(glow_radius))
        layer.alpha_composite(gl)
    d = ImageDraw.Draw(layer)
    sw = stroke
    draw_spaced(d, xy, text, fnt, fill + (255,), spacing, anchor, stroke_width=sw, stroke_fill=(stroke_fill + (255,)) if stroke else None)
    return layer


def layer_alpha(layer, a):
    if a >= 0.998:
        return layer
    r, g, b, al = layer.split()
    al = al.point(lambda v: int(v * a))
    return Image.merge("RGBA", (r, g, b, al))


def band(base, band_h, max_alpha):
    """Franja oscura degradada en la parte inferior para los subtítulos."""
    if max_alpha <= 0.01:
        return
    h = int(band_h)
    grad = np.zeros((h, 1, 4), dtype=np.uint8)
    for i in range(h):
        t = i / (h - 1)
        a = int(234 * (t ** 1.4) * max_alpha)
        grad[i, 0] = (4, 8, 12, a)
    grad = np.repeat(grad, W, axis=1)
    gl = Image.fromarray(grad, "RGBA")
    base.alpha_composite(gl, (0, H - h))


def tint_frame(base, alpha, color=(4, 8, 12)):
    if alpha <= 0.01:
        return
    overlay = Image.new("RGBA", (W, H), color + (int(255 * alpha),))
    base.alpha_composite(overlay)


def make_rain(frame_idx, count=110):
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for i in range(count):
        r = np.random.default_rng(9000 + i)
        x0 = float(r.uniform(-60, W + 80))
        speed = float(r.uniform(18, 34))
        ln = float(r.uniform(16, 46))
        alpha = int(r.uniform(18, 68))
        y0 = float(r.uniform(0, H + 120))
        y = (y0 + frame_idx * speed) % (H + 140) - 70
        x = x0 - (frame_idx * speed * 0.22) % 140
        d.line([(x, y), (x - ln * 0.28, y + ln)], fill=(190, 218, 255, alpha), width=1)
    return layer.filter(ImageFilter.GaussianBlur(0.5))


# ---------------------------------------------------------------------------
def process_intro():
    src_dir = os.path.join(FRAME_ROOT, "intro")
    out_dir = os.path.join(FRAME_ROOT, "intro_post")
    os.makedirs(out_dir, exist_ok=True)
    files = sorted(f for f in os.listdir(src_dir) if f.endswith(".png"))
    n = len(files)
    dur = n / FPS
    for fi, fn in enumerate(files):
        t = fi / FPS
        im = np.asarray(Image.open(os.path.join(src_dir, fn)).convert("RGB"), dtype=np.float32) / 255.0
        im = bloom(im, thr=0.60, strength=0.78)
        im = grade(im, "intro")
        im = apply_vignette(im, 0.52)
        # grano suave
        rng = np.random.default_rng(1000 + fi)
        im = np.clip(im + rng.normal(0, 0.008, im.shape).astype(np.float32), 0, 1)
        base = Image.fromarray((im * 255).astype(np.uint8)).convert("RGBA")

        # textos de prólogo (tercio inferior)
        blocks = [
            (0.45, 2.35, "EL ÁRBOL DE AURORA HA ENMUDECIDO", ["Cuando su lumbre se apagó, la niebla devoró los caminos", "y hasta las flores olvidaron su nombre."]),
            (2.55, 4.45, "ERES NARA", ["la última portadora de la Capa Roja."]),
            (4.65, 6.55, "REÚNE LAS 16 ESQUIRLAS DE AURORA", ["y enciende los tres altares antes del alba."]),
        ]
        max_a = 0.0
        for t0, t1, kick, lines in blocks:
            a = fade_window(t, t0, t1, 0.4, 0.4)
            if a <= 0.002:
                continue
            max_a = max(max_a, a)
        band(base, 272, max_a)
        for t0, t1, kick, lines in blocks:
            a = fade_window(t, t0, t1, 0.4, 0.4)
            if a <= 0.002:
                continue
            y = H - 194
            k = text_layer(kick, F_KICK, (W / 2, y), (248, 224, 172), spacing=7, stroke=3, stroke_fill=(6, 9, 12), glow=(255, 196, 110), glow_radius=12)
            base.alpha_composite(layer_alpha(k, a))
            for j, ln in enumerate(lines):
                sl = text_layer(ln, F_SUB, (W / 2, y + 58 + j * 38), (252, 245, 228), spacing=1.5, stroke=3, stroke_fill=(6, 9, 12))
                base.alpha_composite(layer_alpha(sl, a))

        # tarjeta de título
        ta = fade_window(t, 6.95, dur + 1.0, 0.8, 0.01)
        if ta > 0.002:
            tint_frame(base, 0.34 * ta)
            # ornamentos
            orn = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            od = ImageDraw.Draw(orn)
            cy = int(H * 0.5)
            # estrella superior (rombo dibujado: Georgia no trae el glifo ✦)
            star_y = cy - 160
            od.polygon([(W / 2, star_y - 11), (W / 2 + 8, star_y), (W / 2, star_y + 11), (W / 2 - 8, star_y)], fill=(246, 222, 164, 240))
            od.line([(W / 2 - 70, star_y), (W / 2 - 20, star_y)], fill=(246, 222, 164, 150), width=2)
            od.line([(W / 2 + 20, star_y), (W / 2 + 70, star_y)], fill=(246, 222, 164, 150), width=2)
            draw_spaced(od, (W / 2, cy - 62), "UN CUENTO DE LA CAPA ROJA", font("georgiab.ttf", 18), (246, 222, 164, 230), 7, "mm")
            draw_spaced(od, (W / 2, cy + 12), "CORAZÓN DE MUSGO", F_TITLE, (252, 238, 208, 255), 7, "mm", stroke_width=4, stroke_fill=(10, 8, 10, 230))
            # línea con rombo
            lw = 210
            od.line([(W / 2 - 40 - lw, cy + 76), (W / 2 - 40, cy + 76)], fill=(246, 222, 164, 200), width=2)
            od.line([(W / 2 + 40, cy + 76), (W / 2 + 40 + lw, cy + 76)], fill=(246, 222, 164, 200), width=2)
            od.polygon([(W / 2, cy + 67), (W / 2 + 8, cy + 76), (W / 2, cy + 85), (W / 2 - 8, cy + 76)], fill=(250, 226, 170, 240))
            draw_spaced(od, (W / 2, cy + 116), "CRÓNICAS DE LA CAPA ROJA", font("georgia.ttf", 24), (250, 236, 212, 240), 10, "mm")
            draw_spaced(od, (W / 2, cy + 164), "La luz no se recupera. Se enciende.", F_TAG, (240, 214, 172, 228), 1.5, "mm", stroke_width=3, stroke_fill=(8, 8, 12, 220))
            # resplandor del título
            gl = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            gd = ImageDraw.Draw(gl)
            draw_spaced(gd, (W / 2, cy + 12), "CORAZÓN DE MUSGO", F_TITLE, (255, 190, 100, 190), 7, "mm")
            gl = gl.filter(ImageFilter.GaussianBlur(16))
            base.alpha_composite(layer_alpha(gl, ta))
            base.alpha_composite(layer_alpha(orn, ta))

        letterbox(base, 44)

        # fundidos globales
        g = 1.0
        if t < 0.5:
            g = ease(t / 0.5)
        if t > dur - 0.42:
            g = min(g, max(0.0, (dur - t) / 0.42))
        if g < 0.999:
            black = Image.new("RGBA", (W, H), (0, 0, 0, int(255 * (1 - g))))
            base.alpha_composite(black)

        base.convert("RGB").save(os.path.join(out_dir, fn.replace(".png", ".jpg")), "JPEG", quality=93)
        if fi % 20 == 0 or fi == n - 1:
            print(f"POST intro {fi + 1}/{n}", flush=True)


def process_boss():
    src_dir = os.path.join(FRAME_ROOT, "boss")
    out_dir = os.path.join(FRAME_ROOT, "boss_post")
    os.makedirs(out_dir, exist_ok=True)
    files = sorted(f for f in os.listdir(src_dir) if f.endswith(".png"))
    n = len(files)
    dur = n / FPS
    for fi, fn in enumerate(files):
        t = fi / FPS
        im = np.asarray(Image.open(os.path.join(src_dir, fn)).convert("RGB"), dtype=np.float32) / 255.0
        im = bloom(im, thr=0.52, strength=0.95, radii=(26, 7), weights=(0.62, 0.38))
        im = grade(im, "boss")
        im = apply_vignette(im, 0.62)
        rng = np.random.default_rng(2000 + fi)
        im = np.clip(im + rng.normal(0, 0.010, im.shape).astype(np.float32), 0, 1)
        base = Image.fromarray((im * 255).astype(np.uint8)).convert("RGBA")

        # lluvia
        rain_a = ease((t - 0.15) / 0.8)
        if rain_a > 0.01:
            rain = make_rain(fi)
            base.alpha_composite(layer_alpha(rain, rain_a))

        # título final
        ta = fade_window(t, 4.05, dur + 1.0, 0.55, 0.01)
        if ta > 0.002:
            tint_frame(base, 0.3 * ta)
            band(base, 230, ta)
            y = H - 172
            orn = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            od = ImageDraw.Draw(orn)
            draw_spaced(od, (W / 2, y - 56), "GUARDIÁN DEL CORAZÓN DE VALDELUZ", font("georgiab.ttf", 17), (246, 204, 160, 235), 7, "mm")
            # resplandor rojo cálido
            gl = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            gd = ImageDraw.Draw(gl)
            draw_spaced(gd, (W / 2, y + 4), "EL GUARDIÁN DE MUSGO", F_B_TITLE, (255, 110, 80, 190), 5, "mm")
            gl = gl.filter(ImageFilter.GaussianBlur(14))
            base.alpha_composite(layer_alpha(gl, ta))
            draw_spaced(od, (W / 2, y + 4), "EL GUARDIÁN DE MUSGO", F_B_TITLE, (252, 236, 208, 255), 5, "mm", stroke_width=4, stroke_fill=(10, 8, 10, 235))
            od.line([(W / 2 - 190, y + 58), (W / 2 - 20, y + 58)], fill=(246, 190, 150, 200), width=2)
            od.line([(W / 2 + 20, y + 58), (W / 2 + 190, y + 58)], fill=(246, 190, 150, 200), width=2)
            od.polygon([(W / 2, y + 51), (W / 2 + 7, y + 58), (W / 2, y + 65), (W / 2 - 7, y + 58)], fill=(250, 190, 150, 240))
            draw_spaced(od, (W / 2, y + 92), "Corazón de musgo y brasas rojas", F_B_SUB, (246, 236, 224, 240), 1.5, "mm", stroke_width=3, stroke_fill=(8, 8, 12, 220))
            base.alpha_composite(layer_alpha(orn, ta))

        letterbox(base, 44)

        g = 1.0
        if t < 0.55:
            g = ease(t / 0.55)
        if t > dur - 0.42:
            g = min(g, max(0.0, (dur - t) / 0.42))
        if g < 0.999:
            black = Image.new("RGBA", (W, H), (0, 0, 0, int(255 * (1 - g))))
            base.alpha_composite(black)

        base.convert("RGB").save(os.path.join(out_dir, fn.replace(".png", ".jpg")), "JPEG", quality=93)
        if fi % 20 == 0 or fi == n - 1:
            print(f"POST boss {fi + 1}/{n}", flush=True)




def process_nara():
    src_dir = os.path.join(FRAME_ROOT, "nara")
    out_dir = os.path.join(FRAME_ROOT, "nara_post")
    os.makedirs(out_dir, exist_ok=True)
    files = sorted(f for f in os.listdir(src_dir) if f.endswith(".png"))
    n = len(files)
    dur = n / FPS
    for fi, fn in enumerate(files):
        t = fi / FPS
        im = np.asarray(Image.open(os.path.join(src_dir, fn)).convert("RGB"), dtype=np.float32) / 255.0
        im = bloom(im, thr=0.55, strength=0.95, radii=(26, 7), weights=(0.62, 0.38))
        im = grade(im, "nara")
        im = god_rays(im, fi, strength=0.2, src=(0.36, 0.2))
        im = apply_vignette(im, 0.56)
        rng = np.random.default_rng(3000 + fi)
        im = np.clip(im + rng.normal(0, 0.009, im.shape).astype(np.float32), 0, 1)
        base = Image.fromarray((im * 255).astype(np.uint8)).convert("RGBA")

        # leyenda inferior [0.5, 2.35]
        a1 = fade_window(t, 0.5, 2.35, 0.4, 0.4)
        band(base, 268, a1)
        if a1 > 0.002:
            y = H - 198
            k = text_layer("LA ÚLTIMA PORTADORA", F_KICK, (W / 2, y), (248, 224, 172), spacing=7, stroke=3, stroke_fill=(6, 9, 12), glow=(255, 196, 110), glow_radius=12)
            base.alpha_composite(layer_alpha(k, a1))
            for j, ln in enumerate(["«Cuando el Árbol de Aurora quedó en silencio,", "solo una Capa Roja siguió caminando.»"]):
                sl = text_layer(ln, F_SUB, (W / 2, y + 58 + j * 38), (252, 245, 228), spacing=1.5, stroke=3, stroke_fill=(6, 9, 12))
                base.alpha_composite(layer_alpha(sl, a1))

        # tarjeta de personaje [2.75, final]
        ta = fade_window(t, 2.75, dur + 1.0, 0.75, 0.01)
        if ta > 0.002:
            tint_frame(base, 0.3 * ta)
            band(base, 430, ta)
            orn = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            od = ImageDraw.Draw(orn)
            cy = int(H * 0.60)
            draw_spaced(od, (W / 2, cy - 104), "PORTADORA DE LA CAPA ROJA", font("georgiab.ttf", 19), (246, 222, 164, 235), 8, "mm", stroke_width=3, stroke_fill=(8, 8, 12, 220))
            draw_spaced(od, (W / 2, cy - 8), "NARA", F_NARA, (252, 236, 196, 255), 14, "mm", stroke_width=5, stroke_fill=(10, 8, 10, 235))
            lw = 190
            od.line([(W / 2 - 46 - lw, cy + 68), (W / 2 - 46, cy + 68)], fill=(246, 214, 150, 210), width=2)
            od.line([(W / 2 + 46, cy + 68), (W / 2 + 46 + lw, cy + 68)], fill=(246, 214, 150, 210), width=2)
            od.polygon([(W / 2, cy + 58), (W / 2 + 9, cy + 68), (W / 2, cy + 78), (W / 2 - 9, cy + 68)], fill=(250, 222, 160, 245))
            draw_spaced(od, (W / 2, cy + 108), "La llama que recuerda el alba", font("georgiai.ttf", 28), (252, 244, 228, 245), 1.5, "mm", stroke_width=3, stroke_fill=(6, 8, 12, 225))
            draw_spaced(od, (W / 2, cy + 160), "VALDELUZ LA RECUERDA", font("georgia.ttf", 15), (232, 204, 156, 210), 7, "mm", stroke_width=2, stroke_fill=(6, 8, 12, 200))
            gl = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            gd = ImageDraw.Draw(gl)
            draw_spaced(gd, (W / 2, cy - 8), "NARA", F_NARA, (255, 196, 110, 200), 14, "mm")
            gl = gl.filter(ImageFilter.GaussianBlur(20))
            base.alpha_composite(layer_alpha(gl, ta))
            base.alpha_composite(layer_alpha(orn, ta))

        letterbox(base, 48)

        g = 1.0
        if t < 0.55:
            g = ease(t / 0.55)
        if t > dur - 0.45:
            g = min(g, max(0.0, (dur - t) / 0.45))
        if g < 0.999:
            base.alpha_composite(Image.new("RGBA", (W, H), (0, 0, 0, int(255 * (1 - g)))))

        base.convert("RGB").save(os.path.join(out_dir, fn.replace(".png", ".jpg")), "JPEG", quality=93)
        if fi % 20 == 0 or fi == n - 1:
            print(f"POST nara {fi + 1}/{n}", flush=True)


if __name__ == "__main__":
    mode = sys.argv[1] if len(sys.argv) > 1 else "intro"
    if mode == "intro":
        process_intro()
    elif mode == "boss":
        process_boss()
    elif mode == "nara":
        process_nara()
    else:
        print("uso: post_cinematics.py intro|boss|nara")
