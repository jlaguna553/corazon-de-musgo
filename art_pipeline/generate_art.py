#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""Generador de arte del escenario y personajes (v0.6).

Nota: Nano Banana (Gemini image) estaba sin cuota accesible en esta máquina
(Antigravity 429, Gemini CLI OAuth caducado). Se usa como respaldo el Space
público FLUX.1-schnell de Hugging Face vía gradio_client, sin claves.

Salida: art_pipeline/out/*.png (fuente) y assets/escena_ruinas/*.jpg optimizados.
Uso: .venv/Scripts/python.exe art_pipeline/generate_art.py [--only nombre]
"""
import argparse
import os
import shutil
import sys
import time
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = Path(__file__).resolve().parent / "out"
WEB = ROOT / "assets" / "escena_ruinas"
OUT.mkdir(parents=True, exist_ok=True)
WEB.mkdir(parents=True, exist_ok=True)

STYLE = "Hand-painted storybook fantasy game art, soft visible brush strokes, low contrast, muted warm palette with cool blue-violet shadows, gentle ink outlines, original artwork."

PROMPTS = [
    ("escena_estanque", (1280, 720), 11,
     "Hand-painted storybook fantasy game environment, isometric diorama seen from above at 35 degree elevation rotated 45 degrees. A terraced garden clearing among the ruins of a magical abbey: a winding pale dirt path crossing a wide sunny clearing in the foreground, two clear turquoise ponds (one small pond at left fed by a slim waterfall pouring from a mossy stone cliff, one round pond at center), a dark round cave doorway in a mossy rock mound at the right, three height levels separated by old mossy stone walls and boulders, lush grass, wildflowers, ferns and reeds at the water edges, dense painted trees and huge leaves framing the top corners, a strong warm golden sun glow at the top center with soft light rays, floating fireflies and petals. No characters, no people, no UI, no text, no borders, no watermark. " + STYLE),
    ("concepto_4_ideas", (1024, 576), 21,
     "Concept art sheet with 4 DIFFERENT storybook fantasy game environment ideas arranged in a 2x2 grid, each panel showing one pleasant sunny clearing with a path, 2-3 height levels with mossy stone walls or cliffs, a pond or stream, and dense painted trees on the edges. All four use the same game camera: seen from above at 35 degrees elevation, rotated 45 degrees, almost no perspective, like a painted diorama. Four different color moods: golden meadow, lavender marsh with a bell tower, wheat field, teal night forest. No characters, no UI, no text, no labels. " + STYLE),
    ("hoja_objetos", (1024, 1024), 31,
     "A 3 by 4 grid of 12 separate isolated game objects on a pure white background, evenly spaced, each object centered in its own cell, hand-painted storybook style, warm sunset palette, strong clean readable silhouette, no shadows on the background, no text, no labels. Row 1: an old magical tree with golden autumn leaves; a mossy stone archway; a carved stone column with teal glowing runes. Row 2: a round moss-covered boulder; an ornate stone root brazier with a small ember; a tall wooden lantern post with a warm glowing lamp. Row 3: a small round domed shrine pavilion; a curved wooden footbridge; a clump of reeds with lily pads. Row 4: a cluster of glowing turquoise mushrooms; a wildflower bush with pink and white flowers; a crumbled mossy ruin wall. " + STYLE),
    ("emma_front", (768, 1152), 41,
     "Full body hand-painted storybook character concept of a small brave girl hero, seen from the front, standing in a relaxed heroic pose: deep crimson hooded cape with tattered hem and a round gold clasp, round cream-colored mask face with two simple dark oval eyes and no mouth, short dark brown hair peeking from the hood, red tunic, dark leggings, brown boots, a short pale silver sword with a small gold guard held in one hand, playful chibi proportions, warm rim light from upper left, clean pale warm gray plain background, whole body visible from head to boots, no ground shadow, no text, no UI. " + STYLE),
    ("emma_back", (768, 1152), 43,
     "Full body hand-painted storybook character concept of the same small brave girl hero seen from behind, walking away: deep crimson hooded cape flowing softly to the side with a tattered hem, round gold clasp, short dark brown hair peeking from the hood, red tunic, dark leggings, brown boots, short pale silver sword with gold guard in her right hand, playful chibi proportions, clean pale warm gray plain background, whole body visible from head to boots, no ground shadow, no text, no UI. " + STYLE),
    ("emma_hoja_personaje", (1024, 1024), 47,
     "Character reference sheet of one small brave girl hero in a crimson hooded cape with a round cream mask face and two dark oval eyes, on a plain pale background: large full body front view in the center, back view at the left, side profile view at the right, and a row of four small head expressions at the bottom (neutral, happy, surprised, determined). Same character, same colors, red cape with gold clasp, red tunic, brown boots, small silver sword. No text, no labels, no watermark. " + STYLE),
    ("texturas_hoja", (1024, 1024), 53,
     "Paint texture sample sheet: 8 square hand-painted material swatches arranged in a neat 2 by 4 grid with clean edges: lush meadow grass with tiny flowers, pale sandy dirt path, mossy limestone stone blocks, soft green moss, rippling turquoise pond water, old warm wooden planks, pink wildflowers among grass, white waterfall foam. Painterly brush strokes, rich detail, even studio lighting, no text, no labels. " + STYLE),
]


def gen(client, name, size, seed, prompt):
    w, h = size
    for attempt in range(3):
        try:
            t = time.time()
            out = client.predict(
                prompt=prompt, seed=seed + attempt, randomize_seed=False,
                width=w, height=h, num_inference_steps=4, api_name="/infer",
            )
            p = out[0] if isinstance(out, (tuple, list)) else out
            p = p if isinstance(p, str) else getattr(p, "path", None)
            if not p or not os.path.exists(p):
                print("  no path", out); continue
            dst = OUT / f"{name}.png"
            Image.open(p).convert("RGB").save(dst)
            print(f"[gen] {name} {w}x{h} seed={seed + attempt} {time.time() - t:.1f}s -> {dst}", flush=True)
            return dst
        except Exception as e:
            print(f"[gen] {name} attempt {attempt} ERR {type(e).__name__}: {str(e)[:180]}", flush=True)
            time.sleep(4)
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only")
    args = ap.parse_args()
    from gradio_client import Client
    c = Client("black-forest-labs/FLUX.1-schnell", verbose=False)
    for name, size, seed, prompt in PROMPTS:
        if args.only and args.only not in name:
            continue
        dst = OUT / f"{name}.png"
        if dst.exists() and not args.only:
            print("[gen] skip existing", name); continue
        gen(c, name, size, seed, prompt)
    # copias web optimizadas
    mapping = {
        "escena_estanque": ("escena_base.jpg", 88),
        "concepto_4_ideas": ("proceso_concepto.jpg", 84),
        "hoja_objetos": ("proceso_objetos.jpg", 84),
        "emma_front": ("proceso_emma_frente.jpg", 86),
        "emma_hoja_personaje": ("proceso_emma_hoja.jpg", 84),
        "texturas_hoja": ("proceso_texturas.jpg", 84),
    }
    for src, (dstn, q) in mapping.items():
        p = OUT / f"{src}.png"
        if p.exists():
            Image.open(p).convert("RGB").save(WEB / dstn, "JPEG", quality=q, optimize=True)
            print("[web]", dstn)


if __name__ == "__main__":
    main()
