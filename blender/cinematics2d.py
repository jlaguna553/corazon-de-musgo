#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""Cinemáticas 2D de Corazón de Musgo (arte de cuento pintado, 1280x720, 24 fps).

Uso:
  python blender/cinematics2d.py intro [--preview 20,120] [--out carpeta]
  python blender/cinematics2d.py emma  [--preview ...]
  python blender/cinematics2d.py boss  [--preview ...]

Genera fotogramas PNG en blender_frames2d/<modo>/ para montar con ffmpeg y
el audio procedural de blender/make_audio.py.
"""
import math
import os
import random
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1280, 720
FPS = 24
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT_ROOT = os.path.join(ROOT, "blender_frames2d")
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


F_KICK = font("georgiab.ttf", 22)
F_KICK_S = font("georgiab.ttf", 18)
F_SUB = font("georgiai.ttf", 27)
F_SMALL = font("georgia.ttf", 15)
F_TITLE = font("georgiab.ttf", 88)
F_EMMA = font("georgiab.ttf", 128)
F_BOSS = font("georgiab.ttf", 72)
F_TAG = font("georgiai.ttf", 20)
F_PHASE = font("georgiai.ttf", 30)


# ------------------------------------------------------------------ utilidades
def clamp(x, a=0.0, b=1.0):
    return a if x < a else b if x > b else x


def smooth(t):
    t = clamp(t)
    return t * t * (3 - 2 * t)


def ease_out(t):
    t = clamp(t)
    return 1 - (1 - t) ** 3


def lerp(a, b, t):
    return a + (b - a) * t


def fade_window(t, t0, t1, fin=0.35, fout=0.35):
    if t < t0 or t > t1:
        return 0.0
    return min(clamp((t - t0) / fin), clamp((t1 - t) / fout))


def layer_alpha(layer, a):
    if a >= 0.999:
        return layer
    if a <= 0.001:
        return Image.new("RGBA", layer.size, (0, 0, 0, 0))
    alpha = layer.getchannel("A").point(lambda v: int(v * a))
    out = layer.copy()
    out.putalpha(alpha)
    return out


_GLOW = {}


def glow_sprite(rgb, radius, max_alpha=255, power=1.9):
    radius = max(2, int(radius))
    max_alpha = int(clamp(max_alpha, 0, 255))
    key = (tuple(rgb), radius, max_alpha, power)
    if key not in _GLOW:
        S = radius * 2
        yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
        d = np.sqrt((xx - radius) ** 2 + (yy - radius) ** 2) / radius
        a = np.clip(1 - d, 0, 1) ** power
        spr = np.zeros((S, S, 4), dtype=np.uint8)
        spr[..., 0] = rgb[0]
        spr[..., 1] = rgb[1]
        spr[..., 2] = rgb[2]
        spr[..., 3] = (a * max_alpha).astype(np.uint8)
        _GLOW[key] = Image.fromarray(spr, "RGBA")
    return _GLOW[key]


def add_glow(base, cx, cy, radius, rgb, max_alpha=255, power=1.9):
    spr = glow_sprite(rgb, radius, max_alpha, power)
    base.alpha_composite(spr, (int(cx - radius), int(cy - radius)))


def text_spaced(draw, cx, cy, s, fnt, fill, spacing=0, align="center", sw=0, sf=None):
    widths = [fnt.getlength(ch) for ch in s]
    total = sum(widths) + spacing * max(0, len(s) - 1)
    if align == "center":
        x = cx - total / 2
    elif align == "right":
        x = cx - total
    else:
        x = cx
    asc, desc = fnt.getmetrics()
    top = cy - (asc + desc) / 2
    for ch, wd in zip(s, widths):
        draw.text((x, top), ch, font=fnt, fill=fill, stroke_width=sw, stroke_fill=sf)
        x += wd + spacing
    return total


def glow_text(base, cx, cy, s, fnt, rgb, spacing=8, radius=20, alpha=180, stroke=4, stroke_fill=(10, 8, 10, 235)):
    gl = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(gl)
    widths = [fnt.getlength(ch) for ch in s]
    total = sum(widths) + spacing * max(0, len(s) - 1)
    x = cx - total / 2
    asc, desc = fnt.getmetrics()
    top = cy - (asc + desc) / 2
    for ch, wd in zip(s, widths):
        gd.text((x, top), ch, font=fnt, fill=rgb + (alpha,))
        x += wd + spacing
    gl = gl.filter(ImageFilter.GaussianBlur(radius))
    base.alpha_composite(gl)


def band(base, y0, y1, alpha, color=(0, 0, 0)):
    if alpha <= 0.003:
        return
    h = max(1, int(y1 - y0))
    arr = np.zeros((h, W, 4), dtype=np.uint8)
    arr[..., 0], arr[..., 1], arr[..., 2] = color
    arr[..., 3] = int(255 * alpha)
    base.alpha_composite(Image.fromarray(arr, "RGBA"), (0, int(y0)))


def draw_caption(base, cx, y, kicker, lines, alpha, color=(252, 245, 229), kicker_color=(248, 222, 166), kfont=F_KICK, lfont=F_SUB):
    if alpha <= 0.003:
        return
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    od = ImageDraw.Draw(ov)
    # banda suave ajustada al ancho real del texto
    widest = max([lfont.getlength(l) + (len(l) - 1) * 1.2 for l in lines] + [kfont.getlength(kicker) + max(0, len(kicker) - 1) * 5.5] + [200])
    bw = min(W * 0.46, widest / 2 + 70)
    bh = 74 + len(lines) * 38
    bd = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(bd).rounded_rectangle([cx - bw, y - 24, cx + bw, y + bh - 26], radius=40, fill=(5, 9, 11, 175))
    bd = bd.filter(ImageFilter.GaussianBlur(24))
    ov.alpha_composite(bd)
    if kicker:
        text_spaced(od, cx, y, kicker, kfont, kicker_color + (255,), spacing=5.5, sw=3, sf=(6, 8, 12, 235))
    for i, ln in enumerate(lines):
        text_spaced(od, cx, y + 48 + i * 38, ln, lfont, color + (255,), spacing=1.2, sw=3, sf=(6, 8, 12, 240))
    base.alpha_composite(layer_alpha(ov, alpha))


def draw_title_card(base, alpha, kicker, title, subtitle, tagline, title_font=F_TITLE, title_spacing=5, y=H // 2, gold=(252, 236, 198)):
    if alpha <= 0.003:
        return
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    band(ov, y - 150, y + 150, 0.52 * alpha)
    glow_text(base, W / 2, y - 6, title, title_font, (255, 196, 110), spacing=title_spacing, radius=20, alpha=int(190 * alpha))
    od = ImageDraw.Draw(ov)
    asc, desc = title_font.getmetrics()
    if kicker:
        text_spaced(od, W / 2, y - (asc + desc) * 0.5 - 72, kicker, F_KICK, (246, 222, 164, 245), spacing=8, sw=3, sf=(8, 8, 12, 225))
    # línea decorativa con rombo
    ly = y + (asc + desc) * 0.5 - 12
    od.line([(W / 2 - 240, ly), (W / 2 - 46, ly)], fill=(246, 214, 150, 210), width=2)
    od.line([(W / 2 + 46, ly), (W / 2 + 240, ly)], fill=(246, 214, 150, 210), width=2)
    od.polygon([(W / 2, ly - 9), (W / 2 + 9, ly), (W / 2, ly + 9), (W / 2 - 9, ly)], fill=(250, 222, 160, 245))
    # título principal con brillo + sombra
    text_spaced(od, W / 2, y - 6, title, title_font, gold + (255,), spacing=title_spacing, sw=5, sf=(10, 8, 10, 240))
    text_spaced(od, W / 2, y + 84, subtitle, font("georgiai.ttf", 27), (252, 244, 228, 248), spacing=4, sw=3, sf=(6, 8, 12, 235))
    if tagline:
        text_spaced(od, W / 2, y + 128, tagline, font("georgiai.ttf", 20), (240, 214, 172, 238), spacing=1.4, sw=3, sf=(6, 8, 12, 230))
    base.alpha_composite(layer_alpha(ov, alpha))


# ------------------------------------------------------------------ pintura de fondo
def arr_img(arr):
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB").convert("RGBA")


def make_sky(stops, glows=(), size=(W, H)):
    """stops: [(pos 0-1, (r,g,b)), ...]; glows: [(cx, cy, rx, ry, (r,g,b), strength)]"""
    w, h = size
    ys = np.linspace(0, 1, h, dtype=np.float32)
    ps = [s[0] for s in stops]
    arr = np.zeros((h, w, 3), dtype=np.float32)
    for c in range(3):
        arr[..., c] = np.interp(ys, ps, [s[1][c] for s in stops])[:, None]
    if glows:
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        for cx, cy, rx, ry, col, strength in glows:
            d = ((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2
            g = np.exp(-d * 1.7) * strength
            for c in range(3):
                arr[..., c] += g * col[c]
    return arr_img(arr)


def make_hills(top_pts, top_col, bot_col, blur=0.0, y_bottom=H):
    mask = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(mask)
    d.polygon([(0, H)] + top_pts + [(W, H)], fill=255)
    if blur > 0:
        mask = mask.filter(ImageFilter.GaussianBlur(blur))
    ymin = max(0, int(min(p[1] for p in top_pts)) - 4)
    grad = Image.new("RGBA", (W, H), (0, 0, 0, 255))
    gd = ImageDraw.Draw(grad)
    for y in range(ymin, H):
        f = clamp((y - ymin) / max(1, (y_bottom - ymin)))
        col = tuple(int(lerp(top_col[c], bot_col[c], f)) for c in range(3))
        gd.line([(0, y), (W, y)], fill=col + (255,))
    out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    out.paste(grad, (0, 0), mask)
    return out


def hill_points(seed, base_y, amp, freq=1.0, n=70, x0=-40, x1=W + 40):
    rng = random.Random(seed)
    ph = [rng.uniform(0, 6.28) for _ in range(4)]
    pts = []
    for i in range(n + 1):
        x = x0 + (x1 - x0) * i / n
        y = base_y + amp * (
            0.55 * math.sin(x * freq / W * 6.283 + ph[0])
            + 0.3 * math.sin(x * freq * 2.3 / W * 6.283 + ph[1])
            + 0.15 * math.sin(x * freq * 4.1 / W * 6.283 + ph[2])
        )
        pts.append((x, y))
    return pts


def make_aurora_tree(size=600, seed=7):
    """Árbol de Aurora pintado en capas: tronco, ramas, copa dorada con brillo y hojas."""
    S = int(size)
    Ht = S
    img = Image.new("RGBA", (S, Ht), (0, 0, 0, 0))
    rng = random.Random(seed)
    cx = S * 0.5
    ground = Ht * 0.97
    canopy_c = (cx + S * 0.01, Ht * 0.31)
    # halo
    add_glow(img, canopy_c[0], canopy_c[1], int(S * 0.44), (255, 190, 96), 105, 1.6)
    add_glow(img, canopy_c[0], canopy_c[1], int(S * 0.28), (255, 224, 150), 95, 1.7)
    d = ImageDraw.Draw(img)

    def spine_x(y):
        return cx + math.sin((ground - y) / Ht * 3.0) * S * 0.012 + (ground - y) * 0.015

    # raíces
    for sgn in (-1, 1):
        for j in range(3):
            rx = cx + sgn * (S * 0.025 + j * S * 0.018)
            rx2 = cx + sgn * (S * 0.12 + j * S * 0.045)
            d.polygon(
                [(rx - sgn * S * 0.012, ground - S * 0.075), (rx + sgn * S * 0.03, ground - S * 0.06),
                 (rx2 + sgn * S * 0.024, ground + 2), (rx2 - sgn * S * 0.03, ground + 2)],
                fill=(46, 36, 30, 255),
            )
    # tronco
    trunk_top = Ht * 0.49
    ys = [ground - (ground - trunk_top) * i / 14 for i in range(15)]
    left, right = [], []
    for i, y in enumerate(ys):
        f = i / 14
        w = lerp(S * 0.062, S * 0.017, f)
        x = spine_x(y)
        left.append((x - w, y))
        right.append((x + w, y))
    d.polygon(left + right[::-1], fill=(60, 46, 36, 255))
    # luces del tronco
    inner_l = [(x + 0.3 * (cx - x) + (cx - (cx - x)) * 0, y) for x, y in left]
    hi = [(spine_x(y) - (spine_x(y) - lx) * 0.55, y) for (lx, y) in left]
    hi2 = [(spine_x(y) - (spine_x(y) - lx) * 0.1, y) for (lx, y) in left]
    d.polygon(hi + hi2[::-1], fill=(96, 74, 54, 255))
    d.line([(spine_x(ground - S * 0.1) + S * 0.004, ground - S * 0.1), (spine_x(trunk_top) + S * 0.004, trunk_top)], fill=(120, 92, 64, 220), width=max(2, int(S * 0.006)))

    # ramas
    tips = []
    for i in range(8):
        a = -1.02 + 2.04 * i / 7
        base_y = lerp(Ht * 0.56, Ht * 0.43, (i % 2) * 0.6)
        bx, by = spine_x(base_y), base_y
        tx = cx + math.sin(a * 1.32) * S * 0.31
        ty = Ht * 0.265 - math.cos(a) * S * 0.045 + (i % 3) * S * 0.015
        mx = (bx + tx) / 2 + math.sin(a) * S * 0.035
        my = (by + ty) / 2 - S * 0.025
        pts = []
        for j in range(11):
            f = j / 10
            x = (1 - f) ** 2 * bx + 2 * (1 - f) * f * mx + f * f * tx
            y = (1 - f) ** 2 * by + 2 * (1 - f) * f * my + f * f * ty
            pts.append((x, y))
        for j in range(10):
            w0 = lerp(S * 0.024, S * 0.005, j / 10)
            w1 = lerp(S * 0.022, S * 0.004, (j + 1) / 10)
            x0, y0 = pts[j]
            x1, y1 = pts[j + 1]
            d.line([(x0, y0), (x1, y1)], fill=(52, 40, 32, 255), width=max(2, int(w0 * 2)))
            d.line([(x0, y0 - w0 * 0.25), (x1, y1 - w1 * 0.25)], fill=(94, 72, 52, 255), width=max(1, int(w0 * 0.9)))
        tips.append((tx, ty))

    # copa
    can = Image.new("RGBA", (S, Ht), (0, 0, 0, 0))
    cd = ImageDraw.Draw(can)
    ccy = canopy_c[1]
    golds = [(255, 206, 102), (243, 176, 66), (255, 226, 146), (226, 148, 50), (255, 192, 82), (208, 130, 44)]
    # ramas visibles hasta las puntas
    for tx, ty in tips:
        cd.ellipse([tx - S * 0.018, ty - S * 0.024, tx + S * 0.018, ty + S * 0.018], fill=(238, 168, 62, 255))
    for i in range(86):
        a = rng.uniform(0, math.tau)
        rr = rng.uniform(0, 1) ** 0.55
        bx = canopy_c[0] + math.cos(a) * rr * S * 0.315
        by = ccy + math.sin(a) * rr * S * 0.205
        r = S * (0.032 + rng.random() * 0.05)
        cd.ellipse([bx - r, by - r * 0.86, bx + r, by + r * 0.86], fill=rng.choice(golds) + (255,))
    # sombras parte baja
    for i in range(24):
        ang = rng.uniform(0.2, math.pi - 0.2)
        rr = rng.uniform(0.15, 0.98)
        bx = canopy_c[0] + math.cos(ang) * rr * S * 0.28
        by = ccy + abs(math.sin(ang)) * rr * S * 0.17
        r = S * (0.034 + rng.random() * 0.042)
        cd.ellipse([bx - r, by - r * 0.78, bx + r, by + r * 0.78], fill=(158, 92, 34, 225))
    # luces parte alta
    for i in range(34):
        bx = canopy_c[0] + rng.uniform(-0.29, 0.06) * S
        by = ccy - rng.uniform(0.02, 0.2) * S
        r = S * (0.016 + rng.random() * 0.04)
        cd.ellipse([bx - r, by - r, bx + r, by + r], fill=rng.choice([(255, 238, 174, 225), (255, 248, 212, 215), (255, 218, 128, 220)]))
    # hojas sueltas
    for i in range(120):
        a = rng.uniform(0, math.tau)
        rr = S * (0.16 + rng.random() * 0.24)
        bx = canopy_c[0] + math.cos(a) * rr
        by = ccy + math.sin(a) * rr * 0.66
        r = rng.uniform(1.2, 3.0)
        cd.ellipse([bx - r, by - r, bx + r, by + r], fill=(255, 238, 176, 235))
    glow = can.filter(ImageFilter.GaussianBlur(max(2, S * 0.028)))
    img.alpha_composite(glow)
    img.alpha_composite(can.filter(ImageFilter.GaussianBlur(0.7)))
    return img


def make_dark_tree(size=360, seed=3, color=(10, 24, 26)):
    S = int(size)
    Ht = int(S * 1.25)
    img = Image.new("RGBA", (S, Ht), (0, 0, 0, 0))
    rng = random.Random(seed)
    d = ImageDraw.Draw(img)
    cx = S * 0.5
    ground = Ht * 0.98
    # tronco
    d.polygon([(cx - S * 0.055, ground), (cx - S * 0.035, ground - S * 0.5), (cx + S * 0.03, ground - S * 0.5), (cx + S * 0.06, ground)], fill=color + (255,))
    # ramas
    for i in range(4):
        a = -0.9 + 1.8 * i / 3
        tx = cx + math.sin(a) * S * 0.32
        ty = Ht * 0.28 - math.cos(a) * S * 0.06
        d.line([(cx, Ht * 0.48), (tx, ty)], fill=color + (255,), width=max(3, int(S * 0.035)))
    # copa
    for i in range(26):
        a = rng.uniform(0, math.tau)
        rr = rng.uniform(0, 1) ** 0.6
        bx = cx + math.cos(a) * rr * S * 0.36
        by = Ht * 0.27 + math.sin(a) * rr * S * 0.2
        r = S * (0.08 + rng.random() * 0.09)
        d.ellipse([bx - r, by - r * 0.86, bx + r, by + r * 0.86], fill=color + (255,))
    return img.filter(ImageFilter.GaussianBlur(1.2))


def draw_ember_leaf(draw, x, y, s, col, rot=0.0):
    draw.ellipse([x - s, y - s * 0.45, x + s, y + s * 0.45], fill=col)


# ------------------------------------------------------------------ Emma (cutout 2D)
def draw_emma(base, x, y, s, t, pose="walk", facing=1, sword=True, lantern=False, walk_phase=0.0, outline=3):
    """Emma de la Capa Roja, estilo cutout con contorno, sombreado y capa al viento."""
    RED = (176, 42, 54)
    DARK = (112, 26, 36)
    LIGHT = (222, 82, 86)
    OUT = (44, 14, 18)
    MASK = (245, 232, 204)
    MASK_SH = (212, 186, 154)
    EYE = (32, 22, 26)
    GOLD = (240, 190, 94)
    BLADE = (238, 230, 210)

    bob = -abs(math.sin(walk_phase)) * 1.5 if pose == "walk" else math.sin(t * 1.5) * 0.9
    yy = y + bob * s
    lw = max(2, int(outline * s * 0.55))

    def P(px, py):
        return (x + px * s * facing, yy + py * s)

    # sombra suave
    sh = glow_sprite((4, 8, 8), int(max(10, 22 * s)), 120, 1.3)
    base.alpha_composite(sh, (int(x - 22 * s), int(y - 8 * s)))

    d = ImageDraw.Draw(base)
    leg_sw = math.sin(walk_phase) * 5.0 if pose == "walk" else 0.0
    # piernas / botas
    for k, off in enumerate((-4.2, 4.4)):
        lx = off + (leg_sw if k == 1 else -leg_sw)
        top = (-15 if pose == "walk" else -13)
        d.line([P(off * 0.7, top), P(lx, -1.5)], fill=OUT, width=max(3, int(5.6 * s)))
        d.line([P(off * 0.7, top), P(lx, -1.5)], fill=(54, 40, 46), width=max(2, int(3.4 * s)))
        bx, by = P(lx, -1.2)
        d.ellipse([bx - 3.0 * s, by - 2.6 * s, bx + 3.0 * s, by + 1.4 * s], fill=OUT)

    # cola de la capa al viento (detrás)
    sw1 = math.sin(t * 2.0) * 5 + math.sin(t * 3.1 + 1.1) * 2.4
    tail = [(-5.5, -43), (-18, -43 + sw1 * 0.5), (-27, -34 + sw1), (-30, -21 + sw1 * 0.8), (-22, -15 + sw1 * 0.4), (-12, -19), (-6, -26)]
    # la cola ondea hacia atrás (opuesto a facing)
    tail = [(px * facing, py) for px, py in tail]
    d.polygon([P(px, py) for px, py in tail], fill=DARK, outline=OUT)
    d.line([P(tail[1][0], tail[1][1]), P(tail[2][0], tail[2][1]), P(tail[3][0], tail[3][1])], fill=OUT, width=lw)

    # cuerpo campana
    hem = math.sin(t * 1.8) * 1.2
    body = [(-8.5, -46), (-14, -28), (-19 + hem, -7), (-12, -9), (-6, -3), (0, -7), (6, -3), (12, -9), (19 + hem, -7), (14, -28), (8.5, -46)]
    d.polygon([P(px, py) for px, py in body], fill=OUT)
    body_in = [(-7.2, -44), (-12, -28), (-16.2 + hem, -9), (-10.5, -11), (-5, -6), (0, -9.5), (5, -6), (10.5, -11), (16.2 + hem, -9), (12, -28), (7.2, -44)]
    d.polygon([P(px, py) for px, py in body_in], fill=RED)
    # luz y sombra del manto
    hi = [(-6.6, -43), (-10.4, -28), (-13.8 + hem, -11), (-8.8, -13), (-3, -8), (-3.4, -24), (-1.5, -42)]
    d.polygon([P(px, py) for px, py in hi], fill=LIGHT)
    shd = [(5.5, -42), (8, -28), (11.6 + hem, -10.5), (14.6 + hem, -10), (10.6, -28), (7.2, -44)]
    d.polygon([P(px, py) for px, py in shd], fill=DARK)
    # jirones del borde
    for k, px in enumerate((-14, -6.5, 1.5, 9)):
        tipx = px + math.sin(t * 2.2 + k) * 1.6
        d.polygon([P(px - 2, -9), P(tipx, -1 + (k % 2) * 1.5), P(px + 2.2, -9)], fill=DARK, outline=OUT)

    # cinta / bufanda al viento
    rib_y = -45
    for k in range(6):
        fx = -9 - k * 3.6
        fy = rib_y + math.sin(t * 2.6 - k * 0.75) * 2.2 + k * 0.9
        if k == 0:
            d.ellipse([P(fx, fy)[0] - 2.2 * s, P(fx, fy)[1] - 2.2 * s, P(fx, fy)[0] + 2.2 * s, P(fx, fy)[1] + 2.2 * s], fill=DARK, outline=OUT)
        else:
            prev = (-9 - (k - 1) * 3.6, rib_y + math.sin(t * 2.6 - (k - 1) * 0.75) * 2.2 + (k - 1) * 0.9)
            d.line([P(*prev), P(fx, fy)], fill=DARK, width=max(3, int(4.2 * s)))
            d.line([P(*prev), P(fx, fy)], fill=RED, width=max(1, int(1.8 * s)))

    # brazo y espada
    d.ellipse([P(7.2, -36)[0] - 3.6 * s, P(7.2, -36)[1] - 5.2 * s, P(7.2, -36)[0] + 3.6 * s, P(7.2, -36)[1] + 5.2 * s], fill=DARK, outline=OUT)
    hand = (10.5, -25)
    hx, hy = P(*hand)
    d.ellipse([hx - 2.7 * s, hy - 2.7 * s, hx + 2.7 * s, hy + 2.7 * s], fill=OUT)
    d.ellipse([hx - 1.8 * s, hy - 1.8 * s, hx + 1.8 * s, hy + 1.8 * s], fill=MASK)
    if sword:
        ang = math.radians(62 if pose == "walk" else 82)  # hacia abajo
        swing = math.sin(walk_phase) * 0.05 if pose == "walk" else math.sin(t * 1.2) * 0.015
        dx = -math.sin(ang + swing) * facing
        dy = math.cos(ang + swing)
        tip = (hand[0] + dx * 33, hand[1] + dy * 33)
        d.line([P(*hand), P(*tip)], fill=OUT, width=max(4, int(4.4 * s)))
        d.line([P(*hand), P(*tip)], fill=BLADE, width=max(2, int(2.4 * s)))
        # guarda y pomo
        gx, gy = hand[0] - dy * 4.5, hand[1] + dx * 4.5
        d.line([P(gx - dx * 0.7, gy - dy * 0.7), P(gx + dx * 0.7, gy + dy * 0.7)], fill=OUT, width=max(3, int(3.6 * s)))
        d.line([P(gx - dx * 0.55, gy - dy * 0.55), P(gx + dx * 0.55, gy + dy * 0.55)], fill=GOLD, width=max(2, int(2.0 * s)))
        pom = (hand[0] - dx * 4.2, hand[1] - dy * 4.2)
        d.ellipse([P(*pom)[0] - 1.8 * s, P(*pom)[1] - 1.8 * s, P(*pom)[0] + 1.8 * s, P(*pom)[1] + 1.8 * s], fill=GOLD, outline=OUT)
        # runa dorada en la hoja
        rx, ry = P(hand[0] + dx * 9, hand[1] + dy * 9)
        d.ellipse([rx - 1.4 * s, ry - 1.4 * s, rx + 1.4 * s, ry + 1.4 * s], fill=(255, 206, 120))

    # capucha y cabeza
    hx0, hy0 = P(0, -53.5)
    r = 11.4 * s
    d.ellipse([hx0 - r, hy0 - r * 1.04, hx0 + r, hy0 + r * 0.94], fill=OUT)
    r2 = (10.1) * s
    d.ellipse([hx0 - r2, hy0 - r2 * 1.02, hx0 + r2, hy0 + r2 * 0.9], fill=RED)
    # luz capucha
    d.ellipse([hx0 - r2 * 0.82, hy0 - r2 * 0.98, hx0 - r2 * 0.1, hy0 - r2 * 0.1], fill=LIGHT)
    # punta de capucha hacia atrás
    tx = -12.5 * facing
    d.polygon([P(-4, -63), P(tx, -67 + math.sin(t * 2.1) * 1.2), P(-6, -55)], fill=DARK, outline=OUT)

    # máscara (girada hacia adelante)
    fx, fy = -2.6, -52.6
    mw, mh = 6.6, 7.6
    mx0, my0 = P(fx, fy)
    d.ellipse([mx0 - mw * s, my0 - mh * s, mx0 + mw * s, my0 + mh * s], fill=OUT)
    d.ellipse([mx0 - (mw - 1.0) * s, my0 - (mh - 1.0) * s, mx0 + (mw - 0.8) * s, my0 + (mh - 1.0) * s], fill=MASK)
    d.ellipse([mx0 - 0.4 * s, my0 + 0.4 * s, mx0 + (mw - 0.8) * s, my0 + (mh - 1.2) * s], fill=MASK_SH)
    # ojos
    for k, ex in enumerate((-3.2, 1.2)):
        px, py = P(fx + ex, fy - 1.2)
        blink = 1.0
        if pose != "walk" and (t % 4.2) > 4.05:
            blink = 0.25
        d.ellipse([px - 1.5 * s, py - 2.2 * s * blink, px + 1.5 * s, py + 2.2 * s * blink], fill=EYE)
        if blink > 0.5:
            d.ellipse([px - 0.6 * s, py - 1.4 * s, px + 0.1 * s, py - 0.7 * s], fill=(255, 255, 255))

    # broche dorado
    bx0, by0 = P(0, -40.5)
    d.ellipse([bx0 - 2.4 * s, by0 - 2.4 * s, bx0 + 2.4 * s, by0 + 2.4 * s], fill=GOLD, outline=OUT)

    # farol en la mano izquierda (opcional)
    if lantern:
        lx, ly = P(-12, -22)
        d.line([P(-8, -33), (lx, ly)], fill=OUT, width=max(3, int(3.2 * s)))
        add_glow(base, lx, ly, int(46 * s), (255, 200, 110), 150, 1.8)
        d.ellipse([lx - 4.6 * s, ly - 5.6 * s, lx + 4.6 * s, ly + 5.6 * s], fill=(64, 52, 44, 255), outline=OUT)
        d.ellipse([lx - 3.0 * s, ly - 4.0 * s, lx + 3.0 * s, ly + 4.2 * s], fill=(255, 220, 140, 255))


# ------------------------------------------------------------------ Guardián de Musgo
def draw_guardian(base, cx, base_y, s, t, rise=1.0, eyes=0.0, arm_raise=0.0, core=0.0, slump=0.0):
    """Guardián de Musgo pintado en 2D: rocas de musgo, coraza, núcleo, astas y flores."""
    d = ImageDraw.Draw(base)
    OUT = (14, 26, 24)
    GREENS = [(44, 68, 56), (58, 86, 62), (74, 104, 72), (36, 56, 48), (64, 92, 64)]
    SHADOW = (24, 40, 36)
    LIGHT = (98, 132, 92)
    rng = random.Random(77)
    bob = math.sin(t * 1.5) * 2.5
    lift = -rise * 34 + (1 - rise) * 48 + slump * 22

    def G(px, py):
        return (cx + px * s, base_y + (py + lift + bob) * s + (1 - rise) * 26)

    # astas / ramas tras la cabeza
    for sgn in (-1, 1):
        pts = [G(sgn * 15, -125), G(sgn * 28, -148), G(sgn * 34, -170), G(sgn * 48, -184)]
        for i in range(len(pts) - 1):
            d.line([pts[i], pts[i + 1]], fill=(30, 46, 38, 255), width=max(2, int((6 - i) * s)))
        # ramitas
        for k in range(3):
            bx, by = pts[1 + (k % 2)]
            ex = bx + sgn * (10 + k * 5) * s
            ey = by - (8 + k * 4) * s
            d.line([(bx, by), (ex, ey)], fill=(30, 46, 38, 255), width=max(1, int(2.4 * s)))
            # hongos luminosos
            col = [(255, 170, 200), (140, 240, 220), (255, 214, 120)][k % 3]
            add_glow(base, ex, ey, int(16 * s), col, 180, 1.8)
            d.ellipse([ex - 2.6 * s, ey - 2.6 * s, ex + 2.6 * s, ey + 2.6 * s], fill=col + (255,), outline=OUT)

    # brazos (cadenas de rocas)
    for sgn in (-1, 1):
        sh = G(sgn * 46, -98)
        el = (sh[0] + sgn * (26 + arm_raise * 6) * s, sh[1] + (24 - arm_raise * 34) * s)
        hd = (el[0] + sgn * (15 - arm_raise * 12) * s, el[1] + (28 - arm_raise * 46) * s)
        d.line([sh, el], fill=OUT, width=int(22 * s))
        d.line([sh, el], fill=(52, 78, 58, 255), width=int(15 * s))
        d.line([el, hd], fill=OUT, width=int(20 * s))
        d.line([el, hd], fill=(44, 68, 52, 255), width=int(13 * s))
        for (gx, gy), rr in ((sh, 19), (el, 17), (hd, 16)):
            d.ellipse([gx - rr * s, gy - rr * s, gx + rr * s, gy + rr * s], fill=OUT)
            d.ellipse([gx - (rr - 1.5) * s, gy - (rr - 1.2) * s, gx + (rr - 1.5) * s, gy + (rr - 1.2) * s], fill=(62, 92, 66, 255))
            d.ellipse([gx - rr * 0.72 * s, gy - rr * 0.8 * s, gx - rr * 0.05 * s, gy - rr * 0.15 * s], fill=(92, 126, 86, 255))
        # garras
        for k in (-1, 0, 1):
            d.polygon([(hd[0] + k * 5 * s - 2.5 * s, hd[1] + 8 * s), (hd[0] + k * 6.5 * s + sgn * 2 * s, hd[1] + (24 + 4 * (k == 0)) * s), (hd[0] + k * 5 * s + 3 * s, hd[1] + 8 * s)], fill=OUT)

    # cuerpo (rocas redondas de musgo)
    body = [
        (0, -72, 52), (-28, -40, 34), (28, -40, 34), (-30, -98, 30), (30, -100, 30),
        (0, -114, 38), (-12, -50, 34), (14, -52, 34), (0, -34, 34),
    ]
    for bx, by, rr in body:
        gx, gy = G(bx, by)
        d.ellipse([gx - rr * s, gy - rr * s, gx + rr * s, gy + rr * s], fill=OUT)
    for bx, by, rr in body:
        gx, gy = G(bx, by)
        d.ellipse([gx - (rr - 2) * s, gy - (rr - 2) * s, gx + (rr - 2) * s, gy + (rr - 2) * s], fill=rng.choice(GREENS) + (255,))
        d.ellipse([gx - rr * 0.82 * s, gy - rr * 0.88 * s, gx - rr * 0.1 * s, gy - rr * 0.22 * s], fill=LIGHT + (255,))
        d.ellipse([gx + rr * 0.05 * s, gy + rr * 0.28 * s, gx + rr * 0.72 * s, gy + rr * 0.8 * s], fill=SHADOW + (255,))

    # coraza de musgo en el pecho
    plates = [(-19, -86, 20, 22), (15, -88, 21, 22), (0, -66, 25, 20), (-28, -68, 14, 15), (28, -70, 14, 15)]
    for px, py, rx, ry in plates:
        gx, gy = G(px, py)
        d.ellipse([gx - rx * s, gy - ry * s, gx + rx * s, gy + ry * s], fill=OUT)
        d.ellipse([gx - (rx - 1.6) * s, gy - (ry - 1.6) * s, gx + (rx - 1.6) * s, gy + (ry - 1.6) * s], fill=(66, 98, 66, 255))
        d.ellipse([gx - rx * 0.7 * s, gy - ry * 0.8 * s, gx - rx * 0.05 * s, gy - ry * 0.05 * s], fill=(104, 140, 92, 255))

    # núcleo / grieta luminosa
    kx, ky = G(0, -78)
    if core > 0.02:
        add_glow(base, kx, ky, int(88 * s), (110, 236, 208), int(core * 200), 1.7)
        add_glow(base, kx, ky, int(46 * s), (255, 240, 190), int(core * 220), 1.8)
        beat = 0.5 + 0.5 * math.sin(t * 6.2)
        rr = (17 + 2 * beat) * s
        d.ellipse([kx - rr, ky - rr * 1.1, kx + rr, ky + rr * 1.1], fill=(255, 232, 160, 255), outline=(86, 190, 168, 255))
        d.ellipse([kx - rr * 0.5, ky - rr * 0.6, kx - rr * 0.05, ky - rr * 0.1], fill=(255, 250, 224, 255))
    else:
        add_glow(base, kx, ky, int(30 * s), (120, 236, 208), 110 + int(30 * math.sin(t * 3.2)), 2.0)
        d.line([G(-7, -84), G(0, -76), G(7, -85)], fill=(150, 236, 210, 255), width=max(2, int(3 * s)))
        d.line([G(0, -76), G(2, -68)], fill=(120, 216, 188, 255), width=max(1, int(2.2 * s)))

    # cabeza
    hx, hy = G(0, -126)
    d.ellipse([hx - 32 * s, hy - 27 * s, hx + 32 * s, hy + 27 * s], fill=OUT)
    d.ellipse([hx - 30 * s, hy - 25 * s, hx + 30 * s, hy + 25 * s], fill=(46, 70, 54, 255))
    d.ellipse([hx - 25 * s, hy - 22 * s, hx + 4 * s, hy - 2 * s], fill=(78, 108, 74, 255))
    # musgo en la frente
    for k, (mx, my, rr) in enumerate([(-18, -18, 8), (-4, -22, 9), (12, -19, 7), (22, -10, 6)]):
        d.ellipse([hx + mx * s - rr * s, hy + my * s - rr * s * 0.8, hx + mx * s + rr * s, hy + my * s + rr * s * 0.8], fill=(104, 142, 86, 255))
    # ojos
    for sgn in (-1, 1):
        ex, ey = hx + sgn * 12 * s, hy - 4 * s
        if eyes > 0.08:
            add_glow(base, ex, ey, int((26 + 8 * eyes) * s), (255, 84, 60), int(190 * eyes), 1.7)
            d.ellipse([ex - 5.6 * s, ey - 4.0 * s, ex + 5.6 * s, ey + 4.0 * s], fill=(255, 96, 70, 255))
            d.ellipse([ex - 2.2 * s, ey - 2.0 * s, ex + 2.0 * s, ey + 1.6 * s], fill=(255, 214, 180, 255))
        else:
            d.line([(ex - 6 * s, ey + 1 * s), (ex + 6 * s, ey + 1 * s)], fill=(20, 30, 26, 255), width=max(2, int(3.4 * s)))
    # boca
    d.arc([hx - 13 * s, hy + 4 * s, hx + 13 * s, hy + 20 * s], start=15, end=165, fill=(14, 22, 20, 255), width=max(2, int(4 * s)))
    # flores en los hombros
    for (fx, fy, col) in [(-46, -118, (240, 154, 184)), (36, -130, (150, 232, 202)), (52, -104, (242, 212, 124)), (-34, -142, (200, 164, 232))]:
        gx, gy = G(fx, fy)
        add_glow(base, gx, gy, int(15 * s), col, 160, 1.9)
        for k in range(5):
            a = k / 5 * math.tau + 0.3
            px, py = gx + math.cos(a) * 4.2 * s, gy + math.sin(a) * 4.2 * s
            d.ellipse([px - 3 * s, py - 3 * s, px + 3 * s, py + 3 * s], fill=col + (255,), outline=OUT)
        d.ellipse([gx - 2.4 * s, gy - 2.4 * s, gx + 2.4 * s, gy + 2.4 * s], fill=(255, 246, 210, 255))


# ------------------------------------------------------------------ vegetación y partículas
def draw_grass(base, t, base_y, palette, seed=1, n=120, hmax=64, x0=-20, x1=W + 20, outline=True):
    if outline:
        d0 = ImageDraw.Draw(base)
        rng = random.Random(seed)
        for i in range(n):
            x = x0 + (x1 - x0) * (i + rng.random() * 0.8) / n
            h = rng.uniform(hmax * 0.35, hmax)
            ph = rng.random() * 6.28
            sway = math.sin(t * 1.7 + x * 0.008 + ph) * h * 0.17
            col = rng.choice(palette)
            w = h * 0.055
            d0.polygon([(x - w - 1.5, base_y + 8), (x + w + 1.5, base_y + 8), (x + sway + w * 0.4 + 1.5, base_y - h - 1.5), (x + sway - w * 0.4 - 1.5, base_y - h - 1.5)], fill=(10, 22, 18, 255))
            d0.polygon([(x - w, base_y + 8), (x + w, base_y + 8), (x + sway + w * 0.35, base_y - h), (x + sway - w * 0.35, base_y - h)], fill=col + (255,))
    else:
        d = ImageDraw.Draw(base)
        rng = random.Random(seed)
        for i in range(n):
            x = x0 + (x1 - x0) * (i + rng.random() * 0.8) / n
            h = rng.uniform(hmax * 0.35, hmax)
            ph = rng.random() * 6.28
            sway = math.sin(t * 1.7 + x * 0.008 + ph) * h * 0.17
            col = rng.choice(palette)
            w = h * 0.055
            d.polygon([(x - w, base_y + 8), (x + w, base_y + 8), (x + sway + w * 0.35, base_y - h), (x + sway - w * 0.35, base_y - h)], fill=col + (255,))


def draw_flower(base, x, y, s, color, t, ph=0.0, center=(255, 240, 170)):
    d = ImageDraw.Draw(base)
    sway = math.sin(t * 1.8 + ph) * 2.2 * s
    d.line([(x, y), (x + sway, y - 14 * s)], fill=(34, 76, 46, 255), width=max(1, int(2 * s)))
    fx, fy = x + sway, y - 14 * s
    for k in range(5):
        a = k / 5 * math.tau + ph
        px, py = fx + math.cos(a) * 4.2 * s, fy + math.sin(a) * 4.2 * s
        d.ellipse([px - 3.4 * s, py - 3.0 * s, px + 3.4 * s, py + 3.0 * s], fill=color + (255,), outline=(30, 44, 34, 255))
    d.ellipse([fx - 2.2 * s, fy - 2.2 * s, fx + 2.2 * s, fy + 2.2 * s], fill=center + (255,))


def draw_motes(base, t, seed, n, area, colors, rmin=1.2, rmax=3.4, rise=18, drift=16, max_alpha=220, twinkle=0.5):
    x0, x1, y0, y1 = area
    rng = random.Random(seed)
    span = y1 - y0
    for i in range(n):
        bx = rng.uniform(x0, x1)
        by = rng.uniform(y0, y1)
        ph = rng.uniform(0, 6.28)
        sp = rng.uniform(0.55, 1.5)
        rr = rng.uniform(rmin, rmax)
        col = rng.choice(colors)
        a = max_alpha * (0.55 + 0.45 * math.sin(t * twinkle * 1.6 * sp + ph))
        y = y0 + ((by - y0 - t * rise * sp) % span + span) % span
        x = bx + math.sin(t * 0.5 * sp + ph) * drift + math.sin(t * 0.23 + ph * 2) * 8
        if a > 6:
            add_glow(base, x, y, int(rr * 4.2), col, int(a), 2.1)


def draw_lantern_post(base, x, y, s, lit, t, ph=0.0):
    d = ImageDraw.Draw(base)
    OUT = (34, 26, 22)
    # sombra
    base.alpha_composite(glow_sprite((4, 8, 8), int(24 * s), 110, 1.3), (int(x - 24 * s), int(y - 8 * s)))
    # poste
    d.line([(x, y), (x + 4 * s, y - 46 * s)], fill=OUT, width=max(2, int(7 * s)))
    d.line([(x, y), (x + 4 * s, y - 46 * s)], fill=(96, 76, 54, 255), width=max(1, int(3.4 * s)))
    d.arc([x + 2 * s, y - 58 * s, x + 20 * s, y - 42 * s], start=180, end=330, fill=OUT, width=max(2, int(4 * s)))
    # farol
    lx, ly = x + 16 * s, y - 40 * s
    if lit:
        fl = 0.85 + 0.15 * math.sin(t * 8 + ph)
        add_glow(base, lx, ly, int(64 * s * fl), (255, 200, 110), 170, 1.7)
        add_glow(base, lx, ly, int(26 * s), (255, 244, 200), 190, 1.8)
    d.rectangle([lx - 6 * s, ly - 8 * s, lx + 6 * s, ly + 8 * s], fill=OUT)
    d.rectangle([lx - 4.4 * s, ly - 6.2 * s, lx + 4.4 * s, ly + 6.2 * s], fill=(255, 216, 132, 255) if lit else (58, 70, 74, 255))
    if lit:
        d.ellipse([lx - 2.2 * s, ly - 4 * s, lx + 2.2 * s, ly + 4 * s], fill=(255, 250, 224, 255))
    d.polygon([(lx - 8 * s, ly - 8 * s), (lx + 8 * s, ly - 8 * s), (lx, ly - 15 * s)], fill=OUT)


def draw_foliage_frame(base, t, seed=5, side="left", color=(8, 22, 24)):
    rng = random.Random(seed)
    d = ImageDraw.Draw(base)
    if side == "left":
        pts = [(-20, -20), (190, -20), (150, 30), (90, 40), (60, 90), (20, 130), (-20, 170)]
    else:
        pts = [(W + 20, -20), (W - 180, -20), (W - 140, 32), (W - 80, 42), (W - 56, 96), (W - 16, 140), (W + 20, 180)]
    off = math.sin(t * 0.9 + (0 if side == "left" else 1.7)) * 4
    pts = [(px + off if side == "left" else px + off, py + math.sin(t * 1.1 + px * 0.01) * 2) for px, py in pts]
    d.polygon(pts, fill=color + (255,))
    # hojas colgantes
    for i in range(14):
        bx = (rng.uniform(-10, 170) if side == "left" else rng.uniform(W - 170, W + 10))
        by = rng.uniform(-10, 95)
        ln = rng.uniform(18, 52)
        sway = math.sin(t * 1.3 + i) * 6
        d.ellipse([bx - 10 + sway, by - 2, bx + 10 + sway, by + ln], fill=color + (255,))


def rain_layer(base, t, intensity=1.0, seed=11, slant=0.18, color=(196, 226, 232), alpha=110):
    rng = random.Random(seed)
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for i in range(int(170 * intensity)):
        x = rng.uniform(-80, W + 80)
        y0 = rng.uniform(-80, H)
        sp = rng.uniform(720, 1100)
        ln = rng.uniform(14, 34)
        ph = rng.random()
        yy = (y0 + t * sp) % (H + 120) - 60
        xx = x - yy * slant
        a = int(alpha * rng.uniform(0.35, 1.0))
        d.line([(xx, yy), (xx - ln * slant, yy + ln)], fill=color + (a,), width=1 if rng.random() < 0.7 else 2)
    base.alpha_composite(layer)


# ------------------------------------------------------------------ look final
def make_vignette(strength=0.5, inner=0.42, outer=1.04):
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    dx = (xx - W / 2) / (W / 2)
    dy = (yy - H / 2) / (H / 2)
    r = np.sqrt(dx * dx + dy * dy) / 1.4142
    t = np.clip((r - inner) / (outer - inner), 0, 1)
    t = t * t * (3 - 2 * t)
    arr = np.zeros((H, W, 4), dtype=np.uint8)
    arr[..., 3] = (t * strength * 255).astype(np.uint8)
    return Image.fromarray(arr, "RGBA")


VIGNETTE = make_vignette(0.55)
GRAINS = [np.random.default_rng(300 + i).normal(0, 1, (H, W, 1)).astype(np.float32) for i in range(4)]


def finish_look(base, fi, tint=(1.0, 1.0, 1.0), grain=5.0, contrast=1.04, sat=1.05):
    arr = np.asarray(base.convert("RGB"), dtype=np.float32)
    tint = np.array(tint, dtype=np.float32)
    arr *= tint
    grey = arr.mean(axis=2, keepdims=True)
    arr = grey + (arr - grey) * sat
    arr = (arr - 128) * contrast + 128
    arr += GRAINS[fi % len(GRAINS)] * grain
    out = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB").convert("RGBA")
    out.alpha_composite(VIGNETTE)
    return out


def zoom_crop(base, z, cx=W / 2, cy=H / 2):
    if abs(z - 1.0) < 0.001:
        return base
    w = int(W / z)
    h = int(H / z)
    x0 = int(clamp(cx - cx / z, 0, W - w))
    y0 = int(clamp(cy - cy / z, 0, H - h))
    return base.crop((x0, y0, x0 + w, y0 + h)).resize((W, H), Image.LANCZOS)


def finalize(base, t, dur, bar=44, fade_in=0.5, fade_out=0.45):
    d = ImageDraw.Draw(base)
    d.rectangle([0, 0, W, bar], fill=(0, 0, 0, 255))
    d.rectangle([0, H - bar, W, H], fill=(0, 0, 0, 255))
    g = 1.0
    if t < fade_in:
        g = smooth(t / fade_in)
    if t > dur - fade_out:
        g = min(g, clamp((dur - t) / fade_out))
    if g < 0.999:
        base.alpha_composite(Image.new("RGBA", (W, H), (0, 0, 0, int(255 * (1 - g)))))
    return base


# ------------------------------------------------------------------ escena: intro del mundo
def build_intro():
    DUR = 10.5
    N = int(DUR * FPS) + 1
    # cielo crepuscular
    sky = make_sky(
        [(0.0, (10, 20, 36)), (0.32, (26, 48, 68)), (0.55, (72, 96, 100)), (0.72, (168, 140, 108)), (0.82, (244, 196, 130)), (1.0, (120, 104, 70))],
        glows=[(W * 0.72, H * 0.44, 430, 330, (255, 176, 90), 0.55), (W * 0.24, H * 0.68, 320, 180, (180, 210, 200), 0.18)],
    )
    sky = sky.filter(ImageFilter.GaussianBlur(0.6))
    bg = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    bg.alpha_composite(sky)
    d = ImageDraw.Draw(bg)
    rng = random.Random(101)
    # estrellas
    stars = [(rng.uniform(0, W), rng.uniform(20, H * 0.5), rng.uniform(0.8, 2.0), rng.uniform(0, 6.28)) for _ in range(90)]
    for sx, sy, sr, ph in stars:
        a = 110 + int(80 * math.sin(ph))
        d.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=(236, 236, 220, a))

    far = make_hills(hill_points(21, H * 0.57, 34, 1.1), (48, 86, 92), (36, 64, 62))
    bg.alpha_composite(far)
    # árbol de aurora
    tree = make_aurora_tree(470, seed=11)
    bg.alpha_composite(tree, (int(W * 0.72 - 235), int(H * 0.695 - 470)))
    mid = make_hills(hill_points(33, H * 0.69, 28, 1.4), (30, 64, 58), (22, 46, 40))
    bg.alpha_composite(mid)
    near = make_hills(hill_points(47, H * 0.755, 20, 1.9), (26, 52, 42), (16, 34, 28))
    bg.alpha_composite(near)
    # suelo / pradera
    ground = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(ground)
    gd.rectangle([0, int(H * 0.75), W, H], fill=(24, 52, 36, 255))
    # manchas de hierba
    for i in range(260):
        x = rng.uniform(-20, W + 20)
        y = rng.uniform(H * 0.76, H)
        f = (y - H * 0.76) / (H * 0.24)
        rx = rng.uniform(22, 90) * (0.5 + f)
        ry = rx * rng.uniform(0.2, 0.38)
        col = rng.choice([(30, 64, 42), (38, 76, 48), (46, 86, 52), (26, 56, 40), (52, 88, 54)])
        gd.ellipse([x - rx, y - ry, x + rx, y + ry], fill=col + (255,))
    bg.alpha_composite(ground)
    # luces cálidas sobre la hierba cerca del árbol
    add_glow(bg, W * 0.72, H * 0.74, 360, (255, 190, 110), 70, 1.8)

    # camino
    path = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    pd = ImageDraw.Draw(path)
    pts = [(70, H + 20), (300, 660), (470, 615), (620, 575), (740, 540), (830, 512)]
    widths = [128, 92, 62, 42, 30, 18]
    left, right = [], []
    for (px, py), w in zip(pts, widths):
        left.append((px - w / 2, py))
        right.append((px + w / 2, py))
    pd.polygon(left + right[::-1], fill=(198, 172, 120, 255))
    pd.line([(p[0], p[1] - 3) for p in pts], fill=(232, 208, 154, 255), width=3)
    # lomitos de sombra en el camino
    for i in range(28):
        px = rng.uniform(100, 800)
        py = rng.uniform(520, 720)
        w = rng.uniform(8, 34)
        pd.ellipse([px - w, py - w * 0.2, px + w, py + w * 0.2], fill=(160, 136, 94, 130))
    bg.alpha_composite(path)

    # flores lejanas / medias
    flowers_static = []
    for i in range(64):
        y = rng.uniform(H * 0.77, H * 0.94)
        x = rng.uniform(0, W)
        f = (y - H * 0.75) / (H * 0.25)
        flowers_static.append((x, y, 0.5 + f * 0.7, rng.choice([(250, 240, 220), (248, 206, 140), (240, 150, 176), (196, 176, 240)]), rng.uniform(0, 6.28)))
    # árboles oscuros enmarcando
    left_tree = make_dark_tree(350, 3, (10, 26, 26))
    right_tree = make_dark_tree(300, 8, (10, 24, 24))
    bg.alpha_composite(left_tree, (-240, 60))
    bg.alpha_composite(right_tree, (W - 110, 86))

    # camino recorrido por Emma (bezier simple por tramos)
    epath = [(90, H + 10), (300, 668), (470, 622), (620, 582), (742, 548), (820, 520)]

    def sample_path(tn):
        tn = clamp(tn) * (len(epath) - 1)
        i = int(min(len(epath) - 2, math.floor(tn)))
        f = tn - i
        ax, ay = epath[i]
        bx, by = epath[i + 1]
        return lerp(ax, bx, f), lerp(ay, by, f)

    lanterns = [(360, 640, 1.05), (540, 592, 0.86), (688, 552, 0.7)]

    def render(fi):
        t = fi / FPS
        img = bg.copy()
        # árbol latiendo suavemente
        # (el árbol ya está pintado; añadimos destello pulsante en la copa)
        tx, ty = W * 0.72, H * 0.695 - 470 + 470 * 0.31
        add_glow(img, tx, ty, 250, (255, 200, 110), int(40 + 12 * math.sin(t * 1.3)), 2.0)
        # flores medias con vaivén
        for fx, fy, fs, fcol, fph in flowers_static:
            draw_flower(img, fx, fy, fs, fcol, t, fph)
        # hierba de fondo
        draw_grass(img, t, 706, [(40, 84, 52), (52, 98, 58), (34, 72, 46), (64, 108, 64)], seed=9, n=110, hmax=40, outline=False)
        # Emma caminando
        walk_start, walk_end = 0.35, 8.2
        p = clamp((t - walk_start) / (walk_end - walk_start))
        pe = smooth(p) * 0.97
        ex, ey = sample_path(pe)
        es = lerp(1.46, 0.94, smooth(p))
        walking = 0.35 < t < walk_end
        if walking:
            pose = "walk"
            wp = t * 8.6
        else:
            pose = "hero"
            wp = 0.0
        # faroles se encienden cuando Emma pasa cerca
        for i, (lx, ly, ls) in enumerate(lanterns):
            lit = ex > lx - 34
            if lit:
                # chispa al encenderse
                dt_lit = max(0.0, (t - (walk_start + (walk_end - walk_start) * 0.2)))
                pulse = 0.86 + 0.14 * math.sin(t * 7 + i)
                add_glow(img, lx + 16 * ls, ly - 40 * ls, int(80 * ls * pulse), (255, 198, 110), 110, 1.9)
            draw_lantern_post(img, lx, ly, ls, lit, t, ph=i * 1.7)
        draw_emma(img, ex, ey, es, t, pose=pose, facing=1, sword=True, walk_phase=wp, outline=3)
        if walking:
            # polvillo de pasos
            add_glow(img, ex - 8 * es, ey - 2, 12, (230, 214, 176), 70, 2.0)
        # hierba y flores delanteras
        draw_grass(img, t, 722, [(52, 106, 60), (70, 124, 68), (44, 90, 56), (86, 138, 76)], seed=15, n=80, hmax=62)
        # motas doradas y luciérnagas
        draw_motes(img, t, 31, 42, (0, W, 120, H * 0.82), [(255, 216, 130), (255, 236, 170), (240, 200, 120)], 1.0, 2.8, rise=10, drift=22, max_alpha=200)
        draw_motes(img, t, 32, 20, (0, W, H * 0.45, H * 0.9), [(150, 236, 206), (240, 236, 160)], 0.9, 2.2, rise=6, drift=26, max_alpha=170)

        # marcos de follaje
        draw_foliage_frame(img, t, 5, "left", (8, 20, 22))
        draw_foliage_frame(img, t, 6, "right", (8, 20, 22))

        # etalonaje + zoom suave
        img = finish_look(img, fi, tint=(1.04, 1.0, 0.93), grain=5.0, contrast=1.05, sat=1.07)
        img = zoom_crop(img, 1.0 + 0.035 * smooth(t / DUR), cx=W * 0.57, cy=H * 0.52)

        # rótulos
        blocks = [
            (0.45, 3.0, "EL JARDÍN PINTADO", ["Valdeluz no era un reino: era un cuento", "que se pintaba solo."]),
            (3.15, 5.7, "UNA NOCHE DEJÓ DE PASAR LA PÁGINA", ["Llegó el Silencio y la niebla empezó a borrar", "los colores."]),
            (5.85, 8.05, "ERES EMMA", ["la última portadora de la Capa Roja."]),
        ]
        for t0, t1, k, lines in blocks:
            a = fade_window(t, t0, t1, 0.35, 0.4)
            if a > 0.002:
                draw_caption(img, W / 2, 150, k, lines, a, kfont=F_KICK if len(k) < 30 else F_KICK_S)
        ta = fade_window(t, 8.25, DUR + 0.5, 0.55, 0.01)
        if ta > 0.002:
            img.alpha_composite(layer_alpha(Image.new("RGBA", (W, H), (6, 12, 14, 255)), 0.38 * ta))
            draw_title_card(img, ta, "UN CUENTO DE LA CAPA ROJA", "CORAZÓN DE MUSGO", "CRÓNICAS DE LA CAPA ROJA", "La luz no se recupera. Se enciende.", y=H // 2 - 4)
        finalize(img, t, DUR, bar=44)
        return img

    return render, N


# ------------------------------------------------------------------ escena: Emma
def build_emma():
    DUR = 6.0
    N = int(DUR * FPS) + 1
    sky = make_sky(
        [(0.0, (8, 18, 32)), (0.4, (20, 46, 64)), (0.72, (52, 86, 88)), (0.86, (96, 116, 96)), (1.0, (24, 46, 44))],
        glows=[(W * 0.34, H * 0.34, 440, 320, (255, 176, 90), 0.5), (W * 0.86, H * 0.72, 360, 260, (70, 120, 120), 0.2)],
    ).filter(ImageFilter.GaussianBlur(0.6))
    bg = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    bg.alpha_composite(sky)
    d = ImageDraw.Draw(bg)
    rng = random.Random(202)
    stars = [(rng.uniform(0, W), rng.uniform(20, H * 0.52), rng.uniform(0.8, 2.2), rng.uniform(0, 6.28)) for _ in range(120)]
    for sx, sy, sr, ph in stars:
        d.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=(236, 236, 220, 115 + int(70 * math.sin(ph))))

    # árboles lejanos
    far = make_hills(hill_points(61, H * 0.66, 30, 1.0), (24, 52, 60), (18, 38, 44))
    bg.alpha_composite(far)
    # árbol pequeño a lo lejos derecha
    small_tree = make_aurora_tree(280, seed=23)
    bg.alpha_composite(small_tree, (int(W * 0.86 - 140), int(H * 0.67 - 280)))
    # árbol principal
    tree = make_aurora_tree(640, seed=7)
    tree_x, tree_bottom = W * 0.38, H * 0.82
    bg.alpha_composite(tree, (int(tree_x - 320), int(tree_bottom - 640)))

    # colinas medias
    mid = make_hills(hill_points(73, H * 0.78, 24, 1.3), (22, 50, 48), (14, 34, 32))
    bg.alpha_composite(mid)
    # niebla cálida sobre el horizonte
    add_glow(bg, W * 0.38, H * 0.72, 420, (255, 196, 120), 55, 1.7)

    # ladera/roca primer plano
    ridge = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    rd = ImageDraw.Draw(ridge)
    # colina general desde y 590
    rd.polygon([(0, H), (0, 640), (260, 612), (520, 632), (760, 600), (900, 612), (1120, 574), (W, 590), (W, H)], fill=(18, 40, 36, 255))
    rd.polygon([(0, H), (0, 690), (330, 660), (650, 690), (980, 652), (W, 676), (W, H)], fill=(12, 30, 28, 255))
    # roca-mirador a la derecha
    rd.polygon([(840, 640), (872, 582), (940, 560), (1042, 566), (1108, 596), (1124, 640), (1010, 654), (900, 650)], fill=(20, 34, 38, 255), outline=(10, 18, 22, 255))
    rd.polygon([(872, 582), (940, 560), (1042, 566), (1070, 586), (960, 580), (892, 598)], fill=(44, 62, 64, 255))
    rd.polygon([(900, 588), (980, 572), (1046, 578), (1000, 592), (940, 594)], fill=(66, 86, 82, 255))
    # musgo
    for i in range(18):
        mx = rng.uniform(870, 1110)
        my = rng.uniform(570, 648)
        rr = rng.uniform(6, 20)
        rd.ellipse([mx - rr, my - rr * 0.5, mx + rr, my + rr * 0.5], fill=(38, 70, 50, 255))
    bg.alpha_composite(ridge)

    # flores y hierba de la ladera (estáticas con vaivén en render)
    flower_pts = []
    for i in range(46):
        fy = rng.uniform(614, 704)
        fx = rng.uniform(20, 830)
        fs = 0.55 + (fy - 600) / 140 * 0.65
        flower_pts.append((fx, fy, fs, rng.choice([(248, 236, 210), (252, 208, 138), (244, 158, 184), (190, 176, 240), (250, 244, 226)]), rng.uniform(0, 6.28)))
    leaf_sprites_n = 34
    leaves = [(rng.uniform(0, 1), rng.uniform(0, 1), rng.uniform(0, 6.28), rng.uniform(0.6, 1.4)) for _ in range(leaf_sprites_n)]

    def render(fi):
        t = fi / FPS
        img = bg.copy()
        # resplandor pulsante de la copa
        tx, ty = tree_x, tree_bottom - 640 + 640 * 0.31
        pulse = 0.9 + 0.1 * math.sin(t * 1.4)
        add_glow(img, tx, ty, int(310 * pulse), (255, 200, 112), 70, 1.9)
        # rayos de luz desde la copa
        rays = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        rdraw = ImageDraw.Draw(rays)
        for k in range(7):
            a = 0.55 + k * 0.16
            x0 = tx + math.cos(a) * 90
            y0 = ty + math.sin(a) * 30
            x1 = x0 + math.cos(a) * 720
            y1 = y0 + math.sin(a) * 720 + 220
            wv = 34 + 12 * math.sin(t * 0.7 + k)
            rdraw.polygon([(x0 - 14, y0), (x0 + 14, y0), (x1 + wv * 3, y1), (x1 - wv * 3, y1)], fill=(255, 214, 140, 16 + int(8 * math.sin(t * 0.8 + k * 1.7))))
        rays = rays.filter(ImageFilter.GaussianBlur(24))
        img.alpha_composite(rays)

        # flores de la ladera
        for fx, fy, fs, fcol, fph in flower_pts:
            draw_flower(img, fx, fy, fs, fcol, t, fph)

        # hierba trasera
        draw_grass(img, t, 668, [(36, 78, 50), (48, 92, 56), (30, 66, 44)], seed=3, n=80, hmax=38, outline=False)

        # farol junto a la roca
        draw_lantern_post(img, 812, 640, 0.9, True, t, ph=0.4)

        # Emma heroína en la roca
        ex, ey = 964, 592
        # halo de contorno cálido (luz de borde del árbol)
        add_glow(img, ex - 20, ey - 100, 120, (255, 196, 120), 36, 2.0)
        draw_emma(img, ex, ey, 3.05, t, pose="hero", facing=-1, sword=True, walk_phase=0.0, outline=3.4)

        # hierba y flores delante de la roca
        draw_grass(img, t, 716, [(48, 98, 58), (66, 118, 66), (40, 84, 54), (80, 130, 72)], seed=8, n=95, hmax=64)

        # hojas doradas cayendo y luciérnagas
        leaf_draw = ImageDraw.Draw(img)
        for bx, by, ph, sp in leaves:
            x = (bx * (W + 160) - t * 38 * sp + math.sin(t * 1.2 + ph) * 34) % (W + 160) - 80
            y = ((by * (H + 60) + t * 42 * sp + math.sin(t * 0.9 + ph) * 22) % (H + 60)) - 30
            col = (255, 222, 140) if int(ph * 10) % 2 == 0 else (250, 188, 96)
            draw_ember_leaf(leaf_draw, x, y, 3.4 + sp * 2.2, col + (235,))
            add_glow(img, x, y, 14, col, 60, 2.0)
        draw_motes(img, t, 71, 46, (W * 0.05, W * 0.85, 80, H * 0.82), [(255, 218, 132), (255, 238, 176), (246, 204, 120)], 1.1, 3.0, rise=8, drift=26, max_alpha=205)
        draw_motes(img, t, 72, 18, (0, W, H * 0.5, H * 0.92), [(150, 238, 208), (240, 238, 170)], 0.9, 2.2, rise=4, drift=24, max_alpha=170)

        # follaje enmarcando
        draw_foliage_frame(img, t, 9, "left", (8, 20, 22))
        # ramas derecha más ligeras
        d2 = ImageDraw.Draw(img)
        d2.polygon([(W + 20, -20), (W - 110, -20), (W - 70, 44), (W - 26, 72), (W + 20, 108)], fill=(8, 20, 22, 255))

        img = finish_look(img, fi, tint=(1.05, 1.0, 0.91), grain=5.0, contrast=1.05, sat=1.07)
        img = zoom_crop(img, 1.0 + 0.095 * smooth(t / DUR), cx=W * 0.46, cy=H * 0.5)

        # texto
        a1 = fade_window(t, 0.45, 2.35, 0.35, 0.35)
        if a1 > 0.002:
            draw_caption(img, W / 2, H - 190, "LA ÚLTIMA PORTADORA",
                         ["«Cuando el Árbol de Aurora quedó en silencio,", "solo una Capa Roja siguió caminando.»"], a1, lfont=font("georgiai.ttf", 26))
        ta = fade_window(t, 2.6, DUR + 0.5, 0.65, 0.01)
        if ta > 0.002:
            img.alpha_composite(layer_alpha(Image.new("RGBA", (W, H), (6, 12, 14, 255)), 0.3 * ta))
            band(img, H - 330, H, 0.44 * ta)
            ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            od = ImageDraw.Draw(ov)
            cy = int(H * 0.6)
            text_spaced(od, W / 2, cy - 108, "PORTADORA DE LA CAPA ROJA", font("georgiab.ttf", 19), (246, 222, 164, 240), spacing=8, sw=3, sf=(8, 8, 12, 225))
            glow_text(img, W / 2, cy - 2, "EMMA", F_EMMA, (255, 196, 110), spacing=18, radius=24, alpha=int(190 * ta), stroke=5, stroke_fill=(10, 8, 10, 235))
            text_spaced(od, W / 2, cy - 2, "EMMA", F_EMMA, (252, 236, 198, 255), spacing=18, sw=5, sf=(10, 8, 10, 240))
            ly = cy + 84
            od.line([(W / 2 - 236, ly), (W / 2 - 46, ly)], fill=(246, 214, 150, 215), width=2)
            od.line([(W / 2 + 46, ly), (W / 2 + 236, ly)], fill=(246, 214, 150, 215), width=2)
            od.polygon([(W / 2, ly - 9), (W / 2 + 9, ly), (W / 2, ly + 9), (W / 2 - 9, ly)], fill=(250, 222, 160, 248))
            text_spaced(od, W / 2, cy + 128, "La última pincelada de la Capa Roja", font("georgiai.ttf", 29), (252, 244, 228, 248), spacing=1.4, sw=3, sf=(6, 8, 12, 235))
            text_spaced(od, W / 2, cy + 178, "VALDELUZ LA RECUERDA", font("georgia.ttf", 15), (232, 204, 156, 220), spacing=7, sw=2, sf=(6, 8, 12, 210))
            img.alpha_composite(layer_alpha(ov, ta))
        finalize(img, t, DUR, bar=48, fade_in=0.55, fade_out=0.45)
        return img

    return render, N


# ------------------------------------------------------------------ escena: Guardián (La Danza del Corazón)
def build_boss():
    DUR = 6.5
    N = int(DUR * FPS) + 1
    sky = make_sky(
        [(0.0, (3, 9, 16)), (0.4, (8, 22, 34)), (0.68, (16, 42, 48)), (0.82, (28, 62, 58)), (1.0, (8, 18, 18))],
        glows=[(W * 0.78, H * 0.34, 320, 240, (190, 150, 80), 0.22), (W * 0.5, H * 0.78, 520, 180, (30, 80, 80), 0.3)],
    ).filter(ImageFilter.GaussianBlur(0.8))
    bg = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    bg.alpha_composite(sky)
    rng = random.Random(303)

    # árbol de aurora muy lejano y tenue tras el bosque
    tree = make_aurora_tree(230, seed=19)
    tree.putalpha(tree.getchannel("A").point(lambda v: int(v * 0.55)))
    bg.alpha_composite(tree, (int(W * 0.8 - 115), int(H * 0.44 - 230)))

    # siluetas de bosque enemigo
    far = make_hills(hill_points(81, H * 0.62, 34, 1.6), (10, 24, 28), (8, 18, 20))
    bg.alpha_composite(far)
    for i, (tx, ty, ts, sd) in enumerate([(90, 425, 430, 4), (300, 445, 330, 5), (980, 420, 440, 6), (1180, 445, 350, 7), (700, 420, 260, 9)]):
        tr = make_dark_tree(ts, sd, (7, 18, 20))
        bg.alpha_composite(tr, (tx - ts // 2, ty - int(ts * 1.25)))

    # suelo del claro mojado
    ground = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(ground)
    gd.rectangle([0, 468, W, H], fill=(12, 26, 24, 255))
    gd.ellipse([W * 0.5 - 620, 452, W * 0.5 + 620, 760], fill=(18, 36, 32, 255))
    # anillo de runas del claro
    gd.ellipse([W / 2 - 430, 548, W / 2 + 430, 706], outline=(90, 168, 148, 80), width=4)
    gd.ellipse([W / 2 - 330, 572, W / 2 + 330, 684], outline=(90, 168, 148, 46), width=3)
    # manchas húmedas / reflejos
    for i in range(34):
        px = rng.uniform(40, W - 40)
        py = rng.uniform(500, 700)
        rx = rng.uniform(24, 96)
        ry = rx * rng.uniform(0.12, 0.24)
        gd.ellipse([px - rx, py - ry, px + rx, py + ry], fill=(28, 56, 52, 130))
        gd.ellipse([px - rx * 0.6, py - ry * 0.4, px + rx * 0.15, py + ry * 0.2], fill=(70, 116, 104, 55))
    # hierba oscura en los bordes
    for i in range(60):
        side = i % 2
        bx = rng.uniform(0, 180) if side == 0 else rng.uniform(W - 180, W)
        by = rng.uniform(480, 720)
        gd.ellipse([bx - 60, by - 20, bx + 60, by + 24], fill=(10, 24, 22, 220))
    bg.alpha_composite(ground)

    # posiciones
    boss_x, boss_y, boss_s = 706, 600, 1.32
    emma_x, emma_y, emma_s = 168, 668, 1.62
    braziers = [(322, 580, 0.96), (648, 626, 1.08), (1004, 586, 0.98)]

    # flores y hierba lejanas
    flower_bg = []
    for i in range(26):
        fx = rng.uniform(20, W - 20)
        fy = rng.uniform(600, 704)
        if abs(fx - W / 2) < 300:
            continue
        flower_bg.append((fx, fy, rng.uniform(0.5, 0.9), rng.choice([(150, 232, 202), (240, 170, 196), (244, 214, 126)]), rng.uniform(0, 6.28)))

    def render(fi):
        t = fi / FPS
        img = bg.copy()
        # niebla baja
        for i, (fx, fy, fr) in enumerate([(260, 540, 360), (900, 520, 400), (640, 500, 460)]):
            add_glow(img, fx + math.sin(t * 0.25 + i) * 30, fy, fr, (130, 190, 186), 20, 1.6)

        # braseros (apagados, con brasas latiendo)
        for i, (bx, by, bs) in enumerate(braziers):
            add_glow(img, bx, by - 44 * bs, int(60 * bs), (255, 150, 90), int(34 + 18 * math.sin(t * 3 + i * 1.3)), 1.9)
            # pedestal de raíz y cuenco
            d = ImageDraw.Draw(img)
            d.polygon([(bx - 11 * bs, by + 10 * bs), (bx - 7 * bs, by - 16 * bs), (bx + 7 * bs, by - 16 * bs), (bx + 11 * bs, by + 10 * bs)], fill=(22, 34, 30, 255), outline=(8, 16, 14, 255))
            d.ellipse([bx - 30 * bs, by - 14 * bs, bx + 30 * bs, by + 10 * bs], fill=(26, 38, 34, 255), outline=(10, 18, 16, 255))
            d.ellipse([bx - 22 * bs, by - 22 * bs, bx + 22 * bs, by - 4 * bs], fill=(40, 54, 44, 255), outline=(10, 18, 16, 255))
            # ascuas
            for k in range(3):
                ex = bx + math.sin(t * 2 + k * 2 + i) * 12 * bs
                ey = by - (28 + 8 * math.sin(t * 4 + k + i)) * bs
                add_glow(img, ex, ey, int(10 * bs), (255, 140, 80), 110, 2.0)

        # Emma de espaldas mirando al Guardián
        draw_emma(img, emma_x, emma_y, emma_s, t, pose="hero", facing=1, sword=True, outline=2.6)

        # Guardián: sube, abre ojos y alza los brazos
        rise = smooth((t - 0.2) / 2.2)
        eyes = smooth((t - 1.35) / 1.1)
        raise_t = smooth((t - 2.55) / 1.15) * (1 - 0.25 * smooth((t - 4.2) / 0.5))
        core = 0.35 + 0.55 * smooth((t - 2.9) / 1.4) + 0.08 * math.sin(t * 3)
        # sombra
        img.alpha_composite(glow_sprite((2, 6, 6), 150, 150, 1.4), (int(boss_x - 150), int(boss_y - 62)))
        draw_guardian(img, boss_x, boss_y, boss_s, t, rise=rise, eyes=eyes, arm_raise=raise_t, core=core, slump=0.0)

        # onda de choque al alzar los brazos
        for k, t0 in enumerate([3.55, 3.95]):
            dt = t - t0
            if 0 <= dt < 0.85:
                f = dt / 0.85
                rx = 120 + f * 520
                ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
                ImageDraw.Draw(ov).ellipse([boss_x - rx, boss_y - 14 - rx * 0.26, boss_x + rx, boss_y - 14 + rx * 0.26], outline=(255, 190, 130, int(150 * (1 - f))), width=max(2, int(7 * (1 - f)) + 1))
                img.alpha_composite(ov.filter(ImageFilter.GaussianBlur(2)))

        # flores/hierba primer plano
        for fx, fy, fs, fcol, fph in flower_bg:
            draw_flower(img, fx, fy, fs, fcol, t, fph)
        draw_grass(img, t, 716, [(16, 40, 32), (24, 52, 40), (12, 32, 28), (30, 62, 46)], seed=17, n=100, hmax=58)

        # motas teal/doradas
        draw_motes(img, t, 91, 34, (0, W, H * 0.45, H * 0.9), [(150, 236, 208), (120, 214, 190), (240, 230, 170)], 1.0, 2.6, rise=6, drift=22, max_alpha=185)
        add_glow(img, boss_x, boss_y - 150 * boss_s * 0.66, 140, (255, 130, 90), int(24 * eyes), 1.8)

        # lluvia
        rain_layer(img, t, intensity=0.75 + 0.35 * smooth(t / DUR), seed=12, slant=0.2, alpha=105)

        # follaje enmarcando
        draw_foliage_frame(img, t, 4, "left", (4, 12, 14))
        draw_foliage_frame(img, t, 5, "right", (4, 12, 14))

        img = finish_look(img, fi, tint=(0.97, 1.01, 1.03), grain=6.0, contrast=1.07, sat=1.02)
        img = zoom_crop(img, 1.0 + 0.06 * smooth(t / DUR), cx=W * 0.54, cy=H * 0.55)

        # texto
        a1 = fade_window(t, 0.4, 2.25, 0.35, 0.35)
        if a1 > 0.002:
            draw_caption(img, W / 2, H - 176, "EN EL CLARO DEL BOSQUE NOCTURNO", ["Tres braseros apagados.", "Un corazón que aún late."], a1)
        ta = fade_window(t, 3.3, DUR + 0.5, 0.55, 0.01)
        if ta > 0.002:
            img.alpha_composite(layer_alpha(Image.new("RGBA", (W, H), (4, 8, 10, 255)), 0.35 * ta))
            band(img, H - 290, H, 0.55 * ta)
            ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            od = ImageDraw.Draw(ov)
            cy = int(H * 0.66)
            text_spaced(od, W / 2, cy - 78, "GUARDIÁN DEL CORAZÓN DE VALDELUZ", F_KICK_S, (244, 218, 164, 240), spacing=6.5, sw=3, sf=(8, 8, 12, 225))
            glow_text(img, W / 2, cy, "EL GUARDIÁN DE MUSGO", F_BOSS, (255, 150, 104), spacing=1.5, radius=22, alpha=int(150 * ta), stroke=4, stroke_fill=(10, 8, 10, 235))
            text_spaced(od, W / 2, cy, "EL GUARDIÁN DE MUSGO", F_BOSS, (255, 240, 218, 255), spacing=1.5, sw=4, sf=(10, 8, 10, 242))
            ly = cy + 66
            od.line([(W / 2 - 210, ly), (W / 2 - 42, ly)], fill=(246, 214, 150, 215), width=2)
            od.line([(W / 2 + 42, ly), (W / 2 + 210, ly)], fill=(246, 214, 150, 215), width=2)
            od.polygon([(W / 2, ly - 9), (W / 2 + 9, ly), (W / 2, ly + 9), (W / 2 - 9, ly)], fill=(250, 222, 160, 248))
            text_spaced(od, W / 2, cy + 106, "La Danza del Corazón", font("georgiai.ttf", 31), (252, 244, 228, 250), spacing=1.4, sw=3, sf=(6, 8, 12, 235))
            text_spaced(od, W / 2, cy + 152, "ESQUIVA  ·  SIEMBRA  ·  FLORECE", font("georgia.ttf", 14), (232, 204, 156, 225), spacing=6, sw=2, sf=(6, 8, 12, 210))
            img.alpha_composite(layer_alpha(ov, ta))
        finalize(img, t, DUR, bar=48, fade_in=0.55, fade_out=0.45)
        return img

    return render, N


BUILDERS = {"intro": build_intro, "emma": build_emma, "boss": build_boss}


def main():
    args = sys.argv[1:]
    if not args or args[0] not in BUILDERS:
        print("uso: cinematics2d.py intro|emma|boss [--preview f1,f2,...] [--out dir]")
        return
    mode = args[0]
    preview = None
    outdir = os.path.join(OUT_ROOT, mode)
    i = 1
    while i < len(args):
        if args[i] == "--preview" and i + 1 < len(args):
            preview = [int(v) for v in args[i + 1].split(",")]
            i += 2
        elif args[i] == "--out" and i + 1 < len(args):
            outdir = args[i + 1]
            i += 2
        else:
            i += 1
    os.makedirs(outdir, exist_ok=True)
    render, total = BUILDERS[mode]()
    frames = preview if preview else list(range(total))
    for fi in frames:
        fi = max(0, min(total - 1, fi))
        img = render(fi).convert("RGB")
        img.save(os.path.join(outdir, f"{fi:04d}.png"), "PNG")
        if preview or fi % 20 == 0 or fi == total - 1:
            print(f"{mode} {fi + 1}/{total}", flush=True)
    print("DONE", mode, "->", outdir, flush=True)


if __name__ == "__main__":
    main()
