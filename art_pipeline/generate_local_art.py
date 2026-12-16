#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""Generación local de personajes/objetos/texturas de apoyo (SD 1.5 dreamlike, fp16, RTX 4050).

Se usa como respaldo cuando los servicios de imagen en la nube (Nano Banana/FLUX)
no tienen cuota. Salida en art_pipeline/out_local/*.png

Uso: <hunyuan-venv-python> art_pipeline/generate_local_art.py [--only emma]
"""
import argparse
import time
from pathlib import Path

import torch
from diffusers import StableDiffusionPipeline

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "out_local"
OUT.mkdir(parents=True, exist_ok=True)

STYLE = "storybook illustration, hand painted, soft visible brush strokes, muted warm palette, cool shadows, fantasy game art, clean ink outline"
NEG = "text, watermark, logo, signature, two people, multiple characters, duplicate, split image, extra limbs, extra fingers, deformed, bad anatomy, cropped, out of frame, photorealistic, 3d render, busy background, detailed background, scenery, frame, border, trees, forest, landscape, grass, animal ears, horns, crown, hat, hair, bangs, human face, mouth, lips, nose, blush, glow outline, dark eye mask, raccoon mask, animal face, cat, dog, big anime eyes, blue eyes, colored eyes"

EMMA = ("full body game character sprite of a tiny cute masked forest spirit child, standing, wearing a deep crimson hooded cloak with ragged hem and a round gold clasp, its face is a smooth round cream-white mask with two simple black oval eyes and no mouth, short dark brown hair peeking out of the hood, red tunic, dark leggings, brown boots, holding a thin short pale sword with a gold guard, centered, entire body visible from head to boots, plain flat pale beige background, soft warm rim light, " + STYLE)
EMMA2 = ("cute chibi game sprite of a little masked wanderer, full body centered, wearing a bright crimson hooded cloak with ragged hem and a round gold clasp, face is a perfectly smooth egg-shaped ivory mask with only two black oval eyes, no mouth, no nose, no hair, no ears, no horns, no animal ears, tiny red tunic, dark leggings, brown boots, short pale blade with gold guard held at her side, standing on a plain solid soft light gray background, soft warm rim light, " + STYLE)
EMMA2_BACK = ("cute chibi game sprite seen from behind, a little wanderer walking away in a bright crimson hooded cloak with ragged hem and a round gold clasp, hood covering the head, tiny red tunic, dark leggings, brown boots, short pale blade with gold guard at her side, centered, full body visible, plain solid soft light gray background, soft warm rim light, " + STYLE)
EMMA3 = ("full body cute chibi hero game sprite, standing, bright red hooded cloak with tattered hem and a round gold clasp, round cream-colored porcelain mask face with two small black oval eyes and no mouth, plain smooth pale mask, red tunic, dark leggings, brown boots, holding a short glowing pale sword with gold guard, centered, plain solid light gray background, soft warm rim light, hand painted storybook sprite, soft brush strokes, " + STYLE)
JOBS = [
    ("emma_p1", 512, 512, 1111, EMMA),
    ("emma_p2", 512, 512, 1222, EMMA),
    ("emma_p3", 512, 512, 1333, EMMA),
    ("emma_p4", 512, 640, 1444, EMMA),
    ("emma_b1", 512, 512, 2111,
     "full body game character sprite seen from behind, tiny cute masked forest spirit child walking away, wearing a deep crimson hooded cloak with ragged hem and a round gold clasp, the hood covers the head, short dark brown hair peeking out, red tunic, dark leggings, brown boots, a thin short pale sword with gold guard in the right hand, centered, entire body visible, plain flat pale beige background, soft warm rim light, " + STYLE),
    ("emma_b2", 512, 512, 2222,
     "back view of a tiny cute child in a crimson hooded cape, cloak flowing gently to the side, brown boots, small sword in right hand, full body centered, plain flat pale beige background, storybook painted game sprite, soft warm rim light, " + STYLE),
    ("emma_r1", 512, 512, 5111, EMMA3),
    ("emma_r2", 512, 512, 5222, EMMA3),
    ("emma_r3", 512, 512, 5333, EMMA3),
    ("emma_q1", 512, 512, 3111, EMMA2),
    ("emma_q2", 512, 512, 3222, EMMA2),
    ("emma_q3", 512, 512, 3333, EMMA2),
    ("emma_q4", 512, 512, 3444, EMMA2),
    ("emma_c1", 512, 512, 4111, EMMA2_BACK),
    ("emma_c2", 512, 512, 4222, EMMA2_BACK),
    ("obj_arbol", 512, 512, 404,
     "a single magical golden tree with warm yellow autumn leaves and a twisted mossy trunk, isolated centered on a plain white background, full object visible, no ground shadow, no other objects, " + STYLE),
    ("obj_arco", 512, 512, 505,
     "a single old mossy stone archway ruin, rounded arch made of carved gray stones with hanging ivy, isolated centered on a plain white background, full object visible, no ground shadow, no other objects, " + STYLE),
    ("obj_farol", 512, 512, 606,
     "a single tall wooden lantern post with a curved arm and a small warm glowing amber lamp, green moss at the base, isolated centered on a plain white background, full object visible, no ground shadow, no other objects, " + STYLE),
    ("obj_brasero", 512, 512, 707,
     "a single ornate stone root brazier, a round shallow bowl on a gnarled stone pedestal with a small orange ember glow, isolated centered on a plain white background, full object visible, no ground shadow, no other objects, " + STYLE),
    ("obj_santuario", 512, 512, 808,
     "a single small round domed stone shrine pavilion with a golden rim and little flowers, isolated centered on a plain white background, full object visible, no ground shadow, no other objects, " + STYLE),
    ("obj_roca", 512, 512, 909,
     "a single round boulder covered with green moss and small white flowers, isolated centered on a plain white background, full object visible, no ground shadow, no other objects, " + STYLE),
]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only")
    args = ap.parse_args()
    print("loading dreamlike diffusion...", flush=True)
    pipe = StableDiffusionPipeline.from_pretrained(
        "dreamlike-art/dreamlike-diffusion-1.0",
        torch_dtype=torch.float16,
        safety_checker=None,
        requires_safety_checker=False,
    )
    pipe = pipe.to("cuda")
    pipe.enable_attention_slicing()
    pipe.enable_vae_slicing()
    try:
        pipe.set_progress_bar_config(disable=True)
    except Exception:
        pass
    for name, w, h, seed, prompt in JOBS:
        if args.only and args.only not in name:
            continue
        dst = OUT / f"{name}.png"
        if dst.exists() and not args.only:
            print("skip", name); continue
        t = time.time()
        g = torch.Generator(device="cuda").manual_seed(seed)
        img = pipe(prompt=prompt, negative_prompt=NEG, width=w, height=h, num_inference_steps=24, guidance_scale=7.5, generator=g).images[0]
        img.save(dst)
        print(f"[local] {name} {w}x{h} seed={seed} {time.time() - t:.1f}s -> {dst}", flush=True)


if __name__ == "__main__":
    main()
