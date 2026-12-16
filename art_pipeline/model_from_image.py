#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""Convierte una hoja/figura (PNG generado por IA) en un GLB con Hunyuan3D-2 local.

- Modo single: una sola vista (modelo mini-turbo).
- Modo multiview: front + left + back (modelo mv-turbo, más fiel).
- Baja VRAM (RTX 4050 6 GB): pipeline ya probado en este equipo.
- Pinta con proyección multi-vista (xatlas) para textura PBR incrustada.

Uso (con el Python del pipeline Hunyuan):
  <hunyuan-venv-python> art_pipeline/model_from_image.py --input img.png --out out.glb --faces 12000
  ... --front f.png --left l.png --back b.png --out out.glb
"""
import argparse
import os
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
REPO = Path(os.environ.get("HUNYUAN3D_REPO") or r"C:\Users\jlagu\.gemini\antigravity\scratch\hunyuan3d_pipeline\hunyuan3d_local\repo")
if str(REPO) not in sys.path:
    sys.path.insert(0, str(REPO))

from hunyuan_lowvram import (  # noqa: E402
    bake_multiview_uv_texture,
    clear_vram,
    prepare_rgba,
    run_pipe_low_vram,
)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", help="Imagen RGBA para modo single")
    ap.add_argument("--front")
    ap.add_argument("--left")
    ap.add_argument("--back")
    ap.add_argument("--out", required=True, help="GLB final con textura")
    ap.add_argument("--faces", type=int, default=12000, help="Máximo de caras tras decimar")
    ap.add_argument("--octree", type=int, default=256)
    ap.add_argument("--steps", type=int, default=5)
    ap.add_argument("--tex", type=int, default=1024)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--metallic", type=float, default=0.0)
    ap.add_argument("--roughness", type=float, default=0.62)
    ap.add_argument("--shape-only", action="store_true")
    ap.add_argument("--skip-shape", action="store_true", help="Reusa <out>_shape.glb si existe")
    args = ap.parse_args()

    import torch
    from hy3dgen.shapegen import Hunyuan3DDiTFlowMatchingPipeline

    out = Path(args.out).resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    shape_path = out.with_name(out.stem + "_shape.glb")

    multi = bool(args.front and args.left and args.back)
    if multi:
        views_img = {
            "front": prepare_rgba(Path(args.front)),
            "left": prepare_rgba(Path(args.left)),
            "back": prepare_rgba(Path(args.back)),
        }
        shape_input = views_img
        all_views = views_img
        primary = views_img["front"]
    else:
        if not args.input:
            raise SystemExit("Falta --input (o --front/--left/--back)")
        img = prepare_rgba(Path(args.input))
        shape_input = img
        all_views = {"front": img}
        primary = img

    if not args.skip_shape or not shape_path.exists():
        dtype = torch.float16 if torch.cuda.is_available() else torch.float32
        t0 = time.time()
        if multi:
            print("=== Hunyuan3D-2mv (3 vistas, low-VRAM) ===", flush=True)
            pipe = Hunyuan3DDiTFlowMatchingPipeline.from_pretrained(
                "tencent/Hunyuan3D-2mv",
                subfolder="hunyuan3d-dit-v2-mv-turbo",
                variant="fp16",
                use_safetensors=True,
                device="cpu",
                dtype=dtype,
            )
            pipe.enable_flashvdm(replace_vae=False)
        else:
            print("=== Hunyuan3D-2mini (1 vista, low-VRAM) ===", flush=True)
            pipe = Hunyuan3DDiTFlowMatchingPipeline.from_pretrained(
                "tencent/Hunyuan3D-2mini",
                subfolder="hunyuan3d-dit-v2-mini-turbo",
                use_safetensors=False,
                device="cpu",
                dtype=dtype,
            )
            pipe.enable_flashvdm(topk_mode="merge", replace_vae=False)
        mesh = run_pipe_low_vram(
            pipe,
            shape_input,
            num_inference_steps=args.steps,
            octree_resolution=args.octree,
            num_chunks=8000,
            seed=args.seed,
        )
        mesh.export(str(shape_path))
        print(f"[shape] {shape_path.name}: {len(mesh.vertices)} verts, {len(mesh.faces)} faces, {time.time() - t0:.1f}s", flush=True)
        del pipe, mesh, shape_input
        clear_vram()
    else:
        print(f"[shape] Reusando {shape_path}", flush=True)

    if args.shape_only:
        # copia forma como salida si se pidió solo forma
        import shutil
        shutil.copyfile(shape_path, out)
        print("[done] shape-only ->", out, flush=True)
        return

    # bake multi-vista sobre la malla (decima a args.faces)
    t1 = time.time()
    bake_multiview_uv_texture(
        shape_path,
        all_views,
        out,
        tex_size=args.tex,
        metallic=args.metallic,
        roughness=args.roughness,
        max_faces=args.faces,
    )
    print(f"[done] {out} ({out.stat().st_size / 1e6:.2f} MB) en {time.time() - t1:.1f}s", flush=True)


if __name__ == "__main__":
    main()
