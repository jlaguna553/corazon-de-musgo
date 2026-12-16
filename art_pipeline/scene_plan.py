#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""Plano en metros + grayblock + máscaras de la escena «Ruinas del Estanque».

Replica el paso profesional del video:
  1) concepto pintado (assets/escena_ruinas/escena_base.jpg)
  2) plano en metros y bloqueo con formas grises (plano_grayblock.jpg)
  3) máscaras para agua animada y zona caminable (water_mask.png / walkmask.png)
  4) datos de escena para el motor (escena_plan.json)

Salida en assets/escena_ruinas/.
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
ART = ROOT / "art_pipeline" / "out"
WEB = ROOT / "assets" / "escena_ruinas"
WEB.mkdir(parents=True, exist_ok=True)
SRC = ART / "escena_estanque.png"
im = Image.open(SRC).convert("RGB")
W, H = im.size
arr = np.asarray(im).astype(np.int16)
R, G, B = arr[..., 0], arr[..., 1], arr[..., 2]

# ------------------------------------------------------------------ agua (segmentación)
yy0, xx0 = np.mgrid[0:H, 0:W].astype(np.float32)
nx0, ny0 = xx0 / W, yy0 / H
zone0 = (((nx0 - 0.172) / 0.145) ** 2 + ((ny0 - 0.55) / 0.15) ** 2 < 1) | (((nx0 - 0.635) / 0.20) ** 2 + ((ny0 - 0.775) / 0.17) ** 2 < 1) | (((nx0 - 0.655) / 0.08) ** 2 + ((ny0 - 0.415) / 0.08) ** 2 < 1)
water_bool = ((B > R + 26) & (G > R + 18) & (B > 105) & (G > 100)) | (zone0 & (B > R + 12) & (G > R + 10) & (B > 55) & (G > 60) & (B >= G - 18))
wm = Image.fromarray((water_bool * 255).astype(np.uint8), "L")
# limpiar ruido y suavizar bordes
wm = wm.filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(1.2))
alpha = np.asarray(wm).astype(np.float32)
alpha = np.clip((alpha - 28) * 2.2, 0, 255)
# limitar a las dos zonas de estanque (evitar brillos azulados del cielo/toldos)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
nx, ny = xx / W, yy / H
pond_zone = np.zeros((H, W), dtype=bool)
pond_zone |= ((nx - 0.172) / 0.135) ** 2 + ((ny - 0.55) / 0.135) ** 2 < 1
pond_zone |= ((nx - 0.635) / 0.195) ** 2 + ((ny - 0.775) / 0.165) ** 2 < 1
pond_zone |= ((nx - 0.655) / 0.075) ** 2 + ((ny - 0.415) / 0.075) ** 2 < 1
alpha = np.where(pond_zone, alpha, 0)
wm_final = Image.fromarray(alpha.astype(np.uint8), "L")
water_rgba = Image.new("RGBA", (W, H), (255, 255, 255, 0))
water_rgba.putalpha(wm_final)
water_rgba.save(WEB / "water_mask.png")

# ------------------------------------------------------------------ zonas (normalizado 0..1)
# Polígono caminable principal (mide las zonas abiertas del claro y senderos)
walk_poly = [
    (0.09, 0.86), (0.14, 0.73), (0.21, 0.665), (0.27, 0.60), (0.30, 0.52), (0.335, 0.445),
    (0.42, 0.375), (0.50, 0.345), (0.56, 0.36), (0.615, 0.44), (0.66, 0.475), (0.735, 0.515),
    (0.80, 0.50), (0.90, 0.495), (0.955, 0.555), (0.975, 0.65), (0.94, 0.745), (0.87, 0.81),
    (0.80, 0.90), (0.70, 0.965), (0.55, 0.975), (0.36, 0.975), (0.18, 0.96), (0.075, 0.94),
]
# watermark (zona no caminable: muros, cubiertas, copas)
no_walk_poly = []
# obstáculos circulares (x, y, r) en normalizado: estanques ya los quita water_mask; aquí muros/rocas/props
obstacles = [
    {"x": 0.652, "y": 0.412, "r": 0.078, "why": "Estanque circular elevado"},
    {"x": 0.846, "y": 0.49, "r": 0.06, "why": "Puerta-cueva"},
    {"x": 0.50, "y": 0.385, "r": 0.028, "why": "Arco pequeño"},
    {"x": 0.887, "y": 0.665, "r": 0.028, "why": "Rocas"},
    {"x": 0.897, "y": 0.722, "r": 0.022, "why": "Rocas"},
    {"x": 0.435, "y": 0.765, "r": 0.03, "why": "Roca junto al estanque"},
    {"x": 0.135, "y": 0.72, "r": 0.028, "why": "Roca"},
    {"x": 0.64, "y": 0.632, "r": 0.03, "why": "Rocas del estanque"},
]
# props 3D (sprites de Hunyuan3D+Blender) colocados en el diorama
props = [
    {"id": "arbol_aurora", "name": "Árbol de Aurora (joven)", "sprite": "props/arbol_aurora.png", "x": 0.318, "y": 0.605, "h": 0.35, "collider": 0.04},
    {"id": "farol_1", "name": "Farol de Aurora (3D)", "sprite": "props/farol_aurora.png", "x": 0.565, "y": 0.53, "h": 0.15, "collider": 0.018},
    {"id": "farol_2", "name": "Farol de Aurora (3D)", "sprite": "props/farol_aurora.png", "x": 0.748, "y": 0.655, "h": 0.15, "collider": 0.018},
    {"id": "roca", "name": "Roca de musgo (3D)", "sprite": "props/roca_musgo.png", "x": 0.295, "y": 0.79, "h": 0.09, "collider": 0.03},
]
# el poligón caminable se recorta con el agua y con los colliders de props
walk_mask = Image.new("L", (W, H), 0)
ImageDraw.Draw(walk_mask).polygon([(x * W, y * H) for x, y in walk_poly], fill=255)
# excluir agua (dilatada 6px) y obstáculos
wm_dil = wm_final.filter(ImageFilter.MaxFilter(11))
wa = np.asarray(walk_mask).astype(np.float32) / 255.0
wa *= 1.0 - np.asarray(wm_dil).astype(np.float32) / 255.0
# excluir terrazas altas de arriba (muros y copas): mantener solo y>0.33 y fuera de zonas altas
for ob in obstacles + [{"x": pr["x"], "y": pr["y"], "r": pr["collider"]} for pr in props]:
    d = np.sqrt(((nx - ob["x"]) / 1.0) ** 2 + ((ny - ob["y"]) / 0.80) ** 2)
    wa *= np.clip((d - ob["r"]) / (ob["r"] * 0.28), 0, 1)
# bloquear la franja superior de muros/cubiertas
upper_block = (ny < 0.345)
wa[upper_block] = 0
wa_img = Image.fromarray((np.clip(wa, 0, 1) * 255).astype(np.uint8), "L").filter(ImageFilter.GaussianBlur(2.0))
walkmask_save = Image.new("RGBA", (max(1, W // 2), max(1, H // 2)), (255, 255, 255, 0))
walkmask_save.putalpha(wa_img.resize((W // 2, H // 2), Image.BILINEAR))
walkmask_save.save(WEB / "walkmask.png")

# ------------------------------------------------------------------ grayblock (bloqueo en grises)
GB = Image.new("RGB", (W, H), (26, 28, 31))
d = ImageDraw.Draw(GB)
f_small = ImageFont.truetype(r"C:\Windows\Fonts\segoeui.ttf", 13)
f_med = ImageFont.truetype(r"C:\Windows\Fonts\segoeuib.ttf", 16)
f_big = ImageFont.truetype(r"C:\Windows\Fonts\georgiab.ttf", 30)
f_label = ImageFont.truetype(r"C:\Windows\Fonts\segoeuib.ttf", 12)


def P(x, y):
    return (x * W, y * H)


# suelos y terrazas (bloques planos)
d.polygon([P(0.02, 0.42), P(0.30, 0.14), P(0.60, 0.02), P(0.995, 0.02), P(0.995, 0.99), P(0.015, 0.99), P(0.015, 0.60)], fill=(78, 82, 84))
# terraza alta izquierda (muros)
d.polygon([P(0.0, 0.0), P(0.40, 0.0), P(0.40, 0.30), P(0.31, 0.40), P(0.15, 0.42), P(0.05, 0.48), P(0.0, 0.42)], fill=(52, 56, 60))
d.polygon([P(0.0, 0.0), P(0.52, 0.0), P(0.52, 0.18), P(0.40, 0.30), P(0.40, 0.0)], fill=(42, 46, 50))
# terraza arco superior
d.polygon([P(0.42, 0.10), P(0.55, 0.03), P(0.62, 0.08), P(0.61, 0.26), P(0.52, 0.33), P(0.40, 0.30)], fill=(58, 62, 66))
# cúpula / montículo derecho
d.ellipse([P(0.74, 0.33)[0], P(0.74, 0.33)[1], P(0.99, 0.60)[0], P(0.99, 0.60)[1]], fill=(66, 70, 66))
# estanques (agua = azul grisáceo)
d.ellipse([P(0.095, 0.455)[0], P(0.095, 0.455)[1], P(0.30, 0.665)[0], P(0.30, 0.665)[1]], fill=(92, 122, 140), outline=(190, 200, 205), width=3)
d.ellipse([P(0.50, 0.635)[0], P(0.50, 0.635)[1], P(0.795, 0.925)[0], P(0.795, 0.925)[1]], fill=(92, 122, 140), outline=(190, 200, 205), width=3)
d.ellipse([P(0.59, 0.355)[0], P(0.59, 0.355)[1], P(0.72, 0.48)[0], P(0.72, 0.48)[1]], fill=(92, 122, 140), outline=(190, 200, 205), width=3)
# sendero
d.polygon([P(x, y) for x, y in walk_poly], fill=(152, 148, 138), outline=(212, 208, 196), width=2)
# camino principal resaltado
d.polygon([P(0.30, 0.60), P(0.40, 0.52), P(0.52, 0.47), P(0.58, 0.40), P(0.60, 0.48), P(0.55, 0.58), P(0.50, 0.72), P(0.42, 0.90), P(0.29, 0.93), P(0.24, 0.78)], fill=(188, 180, 162))
# escalinata derecha
for i in range(6):
    y0 = 0.60 + i * 0.028
    d.polygon([P(0.72 + i * 0.012, y0), P(0.86 + i * 0.010, y0 - 0.015), P(0.875 + i * 0.010, y0 + 0.004), P(0.735 + i * 0.012, y0 + 0.02)], fill=(170, 166, 156), outline=(110, 110, 108))
# cascada
d.polygon([P(0.122, 0.335), P(0.158, 0.335), P(0.150, 0.42), P(0.19, 0.47), P(0.165, 0.50), P(0.14, 0.455)], fill=(176, 214, 226), outline=(230, 240, 244))
for i in range(8):
    yy0 = 0.35 + i * 0.018
    d.line([P(0.132 + i * 0.0015, yy0), P(0.143 + i * 0.0018, yy0 + 0.035)], fill=(232, 244, 248), width=2)
# puerta-cueva y arco
d.pieslice([P(0.80, 0.40)[0], P(0.80, 0.40)[1], P(0.895, 0.56)[0], P(0.895, 0.56)[1]], 180, 360, fill=(22, 24, 28), outline=(188, 188, 184), width=5)
d.rectangle([P(0.80, 0.48)[0], P(0.80, 0.48)[1], P(0.895, 0.565)[0], P(0.895, 0.565)[1]], fill=(22, 24, 28), outline=(188, 188, 184), width=5)
d.pieslice([P(0.335, 0.215)[0], P(0.335, 0.215)[1], P(0.425, 0.33)[0], P(0.425, 0.33)[1]], 180, 360, fill=(24, 26, 30), outline=(200, 200, 196), width=5)
# props: marcadores
for pr in props:
    x, y = P(pr["x"], pr["y"])
    r = max(10, pr["h"] * H * 0.28)
    d.ellipse([x - r, y - r * 0.55, x + r, y + r * 0.35], fill=(210, 170, 96), outline=(255, 235, 190), width=2)
    d.line([(x, y - r * 0.55), (x, y - r * 1.35)], fill=(255, 230, 160), width=2)
    d.ellipse([x - 12, y - r * 1.35 - 22, x + 12, y - r * 1.35 + 2], fill=(255, 214, 130), outline=(70, 46, 18), width=2)
# rejilla métrica 1m (26m x 14.6m)
mx_m, my_m = 26.0, 14.6
step = W / mx_m
for i in range(0, 27):
    x = i * step
    d.line([(x, 0), (x, H)], fill=(255, 255, 255, 255) if False else (92, 98, 102), width=1)
    if i % 2 == 0:
        d.text((x + 3, H - 18), f"{i}m", fill=(210, 214, 216), font=f_small)
for j in range(0, 15):
    y = j * (H / my_m)
    d.line([(0, y), (W, y)], fill=(92, 98, 102), width=1)

# etiquetas
def tag(x, y, text, sub="", bg=(16, 18, 20)):
    tw = d.textlength(text, font=f_label)
    sw = d.textlength(sub, font=f_small) if sub else 0
    w0 = max(tw, sw) + 16
    rect = P(x, y)
    d.rounded_rectangle([rect[0], rect[1], rect[0] + w0, rect[1] + (34 if sub else 20)], radius=7, fill=(16, 18, 20), outline=(220, 190, 120), width=1)
    d.text((rect[0] + 8, rect[1] + 4), text, fill=(246, 228, 190), font=f_label)
    if sub:
        d.text((rect[0] + 8, rect[1] + 18), sub, fill=(200, 204, 208), font=f_small)


tag(0.035, 0.045, "TERRAZA ALTA · +2,2 m", "muros de musgo y copas (no transitable)")
tag(0.43, 0.055, "ARCO NORTE · +1,2 m", "piedra y musgo · 3,2 m de luz")
tag(0.70, 0.305, "MONTAÑA DEL ESTE · +1,8 m", "puerta-cueva + cúpula de musgo")
tag(0.335, 0.40, "SENDERO PRINCIPAL · 0,0 m", "tierra batida · 3,4 m de ancho")
tag(0.09, 0.675, "ESTANQUE DEL OESTE · −0,4 m", "cascada de 1,8 m · 4,2 × 3,2 m")
tag(0.555, 0.945, "ESTANQUE DEL CLARO · −0,4 m", "7,6 × 6,0 m · nenúfares y juncos")
tag(0.80, 0.60, "ESCALINATA · 0,0 → +1,2 m", "losa de piedra")
# leyenda e info de cámara
lx, ly = W - 402, 14
d.rounded_rectangle([lx, ly, W - 14, ly + 104], radius=10, fill=(14, 16, 18), outline=(120, 140, 140), width=1)
d.text((lx + 14, ly + 8), "RUINAS DEL ESTANQUE · BLOQUEO EN METROS", fill=(248, 232, 196), font=f_med)
d.text((lx + 14, ly + 32), "Cámara: elevación 35° · giro 45° · FOV 15°  (base 26 × 14,6 m)", fill=(206, 214, 216), font=f_small)
d.text((lx + 14, ly + 50), "Emma mide 1,66 m · 3 niveles · 3 masas de agua · 1 cascada", fill=(206, 214, 216), font=f_small)
d.rectangle([lx + 14, ly + 72, lx + 30, ly + 86], fill=(92, 122, 140), outline=(200, 208, 212)); d.text((lx + 36, ly + 70), "Agua", fill=(206, 214, 216), font=f_small)
d.rectangle([lx + 80, ly + 72, lx + 96, ly + 86], fill=(188, 180, 162), outline=(230, 226, 214)); d.text((lx + 102, ly + 70), "Sendero", fill=(206, 214, 216), font=f_small)
d.rectangle([lx + 158, ly + 72, lx + 174, ly + 86], fill=(210, 170, 96), outline=(255, 235, 190)); d.text((lx + 180, ly + 70), "Props (Hunyuan3D → sprite)", fill=(206, 214, 216), font=f_small)

GB.save(WEB / "plano_grayblock.jpg", "JPEG", quality=88)

# ------------------------------------------------------------------ JSON de escena
plan = {
    "title": "Ruinas del Estanque",
    "subtitle": "Pradera de Valdeluz · El Jardín que Recuerda",
    "version": "0.6",
    "camera": {"elevation_deg": 35, "yaw_deg": 45, "fov_deg": 15},
    "meters": {"width": mx_m, "height": my_m, "emma": 1.66},
    "layers": ["terreno", "manchas de musgo", "objetos 3D", "agua animada", "cascada", "caja de luz", "partículas"],
    "walk_polygon": walk_poly,
    "obstacles": obstacles,
    "props": props,
    "water": {
        "mask": "water_mask.png",
        "walkmask": "walkmask.png",
        "waterfall_poly": [[0.119, 0.332], [0.160, 0.332], [0.164, 0.37], [0.153, 0.425], [0.177, 0.455], [0.205, 0.475], [0.196, 0.502], [0.152, 0.492], [0.135, 0.455], [0.132, 0.395]],
        "ponds": [{"name": "Estanque del Oeste", "x": 0.195, "y": 0.565, "rx": 0.100, "ry": 0.105}, {"name": "Estanque del Claro", "x": 0.642, "y": 0.78, "rx": 0.155, "ry": 0.145}, {"name": "Estanque circular", "x": 0.655, "y": 0.415, "rx": 0.062, "ry": 0.058}],
    },
    "levels": [
        {"name": "Terraza alta noroeste", "height_m": 2.2, "note": "muros de musgo, copas y arbolado; no transitable"},
        {"name": "Arco norte y montaña del este", "height_m": 1.2, "note": "arco de piedra, puerta-cueva y cúpula de musgo"},
        {"name": "Claro y sendero principal", "height_m": 0.0, "note": "zona de juego, caminos de tierra y escalinata"},
        {"name": "Estanques", "height_m": -0.4, "note": "dos estanques del claro (3 masas contando el circular) y cascada de 1,8 m"},
    ],
    "credits": {
        "concepto_escena": "FLUX.1-schnell (Space público HF) · respaldo de Nano Banana sin cuota",
        "modelos_3d": "Hunyuan3D-2 local (mini turbo, low-VRAM) + horneado UV xatlas",
        "sprites": "Blender 5.2 headless · cámara ortográfica 35°/45°",
        "personaje_3d": "Hunyuan3D-2 + rig y animaciones por código en Blender",
    },
}
(WEB / "escena_plan.json").write_text(json.dumps(plan, ensure_ascii=False, indent=2), encoding="utf-8")
print("scene_plan OK · water pixels:", int((alpha > 120).sum()), "· walk pixels:", int((np.asarray(wa_img) > 128).sum()))
