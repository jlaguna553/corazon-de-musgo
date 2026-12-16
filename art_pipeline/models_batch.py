#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""Lote Hunyuan3D-2 local: PNG recortado -> GLB con textura PBR (xatlas).

Carga el modelo una sola vez y procesa todos los trabajos en secuencia,
liberando VRAM entre piezas. Salida: models/<name>.glb

Uso: <hunyuan-venv-python> art_pipeline/models_batch.py [--only nombre]
"""
import argparse
import sys
import time
from pathlib import Path

import torch

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
OUT = ROOT / "models"
OUT.mkdir(exist_ok=True)
CUT = HERE / "out_cut"
REPO = Path(r"C:\Users\jlagu\.gemini\antigravity\scratch\hunyuan3d_pipeline\hunyuan3d_local\repo")
for p in (str(HERE), str(REPO)):
    if p not in sys.path:
        sys.path.insert(0, p)

from hunyuan_lowvram import bake_multiview_uv_texture, clear_vram, prepare_rgba, run_pipe_low_vram  # noqa: E402
from hy3dgen.shapegen import Hunyuan3DDiTFlowMatchingPipeline  # noqa: E402

JOBS = [
    # nombre, archivo corte, caras máx, octree, pasos, seed
    ("emma", "emma.png", 14000, 256, 5, 42),
    ("arbol_aurora", "obj_arbol.png", 10000, 224, 5, 43),
    ("farol_aurora", "obj_farol.png", 9000, 224, 5, 45),
    ("brasero_raiz", "obj_brasero.png", 9000, 224, 5, 46),
    ("santuario", "obj_santuario.png", 10000, 224, 5, 47),
    ("roca_musgo", "obj_roca.png", 8000, 192, 5, 48),
]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only")
    ap.add_argument("--skip-existing", action="store_true")
    args = ap.parse_args()
    dtype = torch.float16 if torch.cuda.is_available() else torch.float32
    print("Cargando Hunyuan3D-2mini turbo (low-VRAM)...", flush=True)
    t0 = time.time()
    pipe = Hunyuan3DDiTFlowMatchingPipeline.from_pretrained(
        "tencent/Hunyuan3D-2mini",
        subfolder="hunyuan3d-dit-v2-mini-turbo",
        use_safetensors=False,
        device="cpu",
        dtype=dtype,
    )
    pipe.enable_flashvdm(topk_mode="merge", replace_vae=False)
    print(f"Modelo listo en {time.time() - t0:.1f}s", flush=True)
    rembg = None
    try:
        from hy3dgen.rembg import BackgroundRemover
        rembg = BackgroundRemover()
    except Exception as e:
        print("rembg no disponible:", e, flush=True)

    for name, fn, faces, octree, steps, seed in JOBS:
        if args.only and args.only not in name:
            continue
        out = OUT / f"{name}.glb"
        if args.skip_existing and out.exists():
            print("skip", out, flush=True); continue
        src = CUT / fn
        if not src.exists():
            print("FALTA corte:", src, flush=True); continue
        img = prepare_rgba(src, rembg)
        t = time.time()
        mesh = run_pipe_low_vram(pipe, img, num_inference_steps=steps, octree_resolution=octree, num_chunks=8000, seed=seed)
        shape = HERE / "out_cut" / f"{name}_shape.glb"
        mesh.export(str(shape))
        print(f"[shape] {name}: {len(mesh.vertices)} verts, {len(mesh.faces)} faces, {time.time() - t:.1f}s", flush=True)
        del mesh
        clear_vram()
        t2 = time.time()
        bake_multiview_uv_texture(shape, {"front": img}, out, tex_size=1024, metallic=0.0, roughness=0.62, max_faces=faces)
        print(f"[glb] {name} -> {out} ({out.stat().st_size / 1e6:.2f} MB, bake {time.time() - t2:.1f}s)", flush=True)
        del img
        clear_vram()


if __name__ == "__main__":
    main()
