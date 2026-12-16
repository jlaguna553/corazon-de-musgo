#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""Recorta fondos con hy3dgen.rembg y centra cada objeto en un PNG RGBA cuadrado.

Salida: art_pipeline/out_cut/<stem>.png
"""
import argparse
import sys
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
OUT = HERE / "out_cut"
OUT.mkdir(parents=True, exist_ok=True)
REPO = r"C:\Users\jlagu\.gemini\antigravity\scratch\hunyuan3d_pipeline\hunyuan3d_local\repo"
if REPO not in sys.path:
    sys.path.insert(0, REPO)


def center_square(rgba: Image.Image, size=1024, margin=0.07):
    a = np.asarray(rgba)[..., 3]
    ys, xs = np.where(a > 18)
    if len(xs) == 0:
        return rgba.resize((size, size), Image.LANCZOS)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    crop = rgba.crop((x0, y0, x1, y1))
    target = int(size * (1 - 2 * margin))
    scale = min(target / crop.width, target / crop.height)
    nw, nh = max(1, int(crop.width * scale)), max(1, int(crop.height * scale))
    crop = crop.resize((nw, nh), Image.LANCZOS)
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    canvas.alpha_composite(crop, ((size - nw) // 2, (size - nh) // 2))
    return canvas


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("inputs", nargs="+")
    args = ap.parse_args()
    from hy3dgen.rembg import BackgroundRemover
    rembg = BackgroundRemover()
    for p in args.inputs:
        src = Path(p)
        im = Image.open(src).convert("RGB")
        rgba = rembg(im).convert("RGBA")
        out = center_square(rgba)
        dst = OUT / (src.stem + ".png")
        out.save(dst)
        arr = np.asarray(out)
        print(f"[cutout] {src.name} -> {dst.name} alpha>20: {(arr[...,3]>20).mean():.2%}", flush=True)


if __name__ == "__main__":
    main()
