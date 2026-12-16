#!/usr/bin/env python3
"""
Reproducible Low-VRAM (6 GB RTX 4050) Tencent Hunyuan3D-2 Pipeline
Generates:
  - ./output_3d/calamar_rey_raw.glb  (3-view multiview: front, left, back)
  - ./output_3d/tridente_raw.glb     (single-view: trident)

Runs shape generation and texture painting in separate sequential subprocesses
so CUDA VRAM is completely freed between stages on 6 GB GPUs.
"""

import argparse
import gc
import os
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image

BASE_DIR = Path(__file__).resolve().parent
INPUT_DIR = BASE_DIR / "input_sprites"
OUTPUT_DIR = BASE_DIR / "output_3d"
REPO_DIR = BASE_DIR / "hunyuan3d_local" / "repo"

if str(REPO_DIR) not in sys.path:
    sys.path.insert(0, str(REPO_DIR))

SPRITES = {
    "front": INPUT_DIR / "c1284e69.png",
    "left": INPUT_DIR / "e5cf7f8c.png",
    "back": INPUT_DIR / "81b254c4.png",
    "trident": INPUT_DIR / "ba29e6ad.png",
}


def clear_vram():
    import torch

    gc.collect()
    if torch.cuda.is_available():
        torch.cuda.empty_cache()
        torch.cuda.ipc_collect()


def prepare_rgba(path: Path, rembg_instance=None) -> Image.Image:
    """Ensure crisp transparent RGBA PNG. Removes solid white background if opaque."""
    img = Image.open(path).convert("RGBA")
    arr = np.array(img)
    alpha = arr[:, :, 3]
    # Check if image is mostly opaque (e.g. white background PNG)
    if (alpha < 250).mean() < 0.05:
        if rembg_instance is not None:
            try:
                img = rembg_instance(img.convert("RGB")).convert("RGBA")
                return img
            except Exception as exc:
                print(f"[warn] rembg fallback to white-key for {path.name}: {exc}")
        # Clean flood-fill/threshold white background removal with soft anti-aliased edge
        rgb = arr[:, :, :3].astype(np.float32)
        dist_white = np.sqrt(((255.0 - rgb) ** 2).sum(axis=2))
        new_alpha = np.clip((dist_white - 12.0) / 28.0 * 255.0, 0, 255).astype(np.uint8)
        arr[:, :, 3] = new_alpha
        img = Image.fromarray(arr, mode="RGBA")
    return img


def run_pipe_low_vram(pipe, image, num_inference_steps=5, octree_resolution=256, num_chunks=8000, seed=42):
    """
    Deterministic 3-phase GPU offloading for 6 GB VRAM GPUs:
      1) conditioner on CUDA -> encode -> offload to CPU
      2) DiT model on CUDA   -> diffuse -> offload to CPU
      3) ShapeVAE on CUDA    -> decode mesh -> offload to CPU
    Peak VRAM stays ~2.5-3.2 GB instead of ~5.8 GB.
    """
    import torch
    from tqdm import tqdm
    from hy3dgen.shapegen.pipelines import retrieve_timesteps

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    dtype = torch.float16 if device.type == "cuda" else torch.float32
    pipe.device = device
    pipe.dtype = dtype
    guidance_scale = 5.0

    with torch.no_grad():
        # Phase 1: Conditioner (DINOv2)
        pipe.conditioner.to(device=device, dtype=dtype)
        do_cfg = guidance_scale >= 0 and not (
            hasattr(pipe.model, "guidance_embed") and pipe.model.guidance_embed is True
        )
        cond_inputs = pipe.prepare_image(image)
        img_tensor = cond_inputs.pop("image")
        cond = pipe.encode_cond(
            image=img_tensor,
            additional_cond_inputs=cond_inputs,
            do_classifier_free_guidance=do_cfg,
            dual_guidance=False,
        )
        batch_size = img_tensor.shape[0]
        pipe.conditioner.to("cpu")
        del img_tensor, cond_inputs
        clear_vram()

        # Phase 2: DiT Flow Matching Diffusion
        pipe.model.to(device=device, dtype=dtype)
        sigmas = np.linspace(0, 1, num_inference_steps)
        timesteps, num_inference_steps = retrieve_timesteps(
            pipe.scheduler, num_inference_steps, device, sigmas=sigmas
        )
        gen = torch.Generator(device=device).manual_seed(seed) if device.type == "cuda" else torch.manual_seed(seed)
        latents = pipe.prepare_latents(batch_size, dtype, device, gen)
        guidance = None
        if hasattr(pipe.model, "guidance_embed") and pipe.model.guidance_embed is True:
            guidance = torch.tensor([guidance_scale] * batch_size, device=device, dtype=dtype)

        for t in tqdm(timesteps, desc="Diffusion Sampling"):
            latent_in = torch.cat([latents] * 2) if do_cfg else latents
            timestep = t.expand(latent_in.shape[0]).to(latents.dtype) / pipe.scheduler.config.num_train_timesteps
            noise_pred = pipe.model(latent_in, timestep, cond, guidance=guidance)
            if do_cfg:
                n_cond, n_uncond = noise_pred.chunk(2)
                noise_pred = n_uncond + guidance_scale * (n_cond - n_uncond)
            latents = pipe.scheduler.step(noise_pred, t, latents).prev_sample

        pipe.model.to("cpu")
        del cond, guidance
        clear_vram()

        # Phase 3: ShapeVAE Mesh Extraction
        pipe.vae.to(device=device, dtype=dtype)
        mesh = pipe._export(
            latents,
            output_type="trimesh",
            box_v=1.01,
            mc_level=0.0,
            num_chunks=num_chunks,
            octree_resolution=octree_resolution,
            mc_algo="mc",
            enable_pbar=True,
        )[0]
        pipe.vae.to("cpu")
        del latents
        clear_vram()
        return mesh


def run_shape_stage():
    import torch
    from hy3dgen.shapegen import Hunyuan3DDiTFlowMatchingPipeline

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    device = "cuda" if torch.cuda.is_available() else "cpu"
    dtype = torch.float16 if device == "cuda" else torch.float32
    print(f"[shape] Device={device}, dtype={dtype}", flush=True)
    if device == "cuda":
        props = torch.cuda.get_device_properties(0)
        print(f"[shape] GPU: {props.name} ({props.total_memory / (1024**3):.2f} GB VRAM)", flush=True)

    rembg = None
    try:
        from hy3dgen.rembg import BackgroundRemover
        rembg = BackgroundRemover()
    except Exception as exc:
        print(f"[shape] BackgroundRemover unavailable, using clean alpha-key: {exc}", flush=True)

    # 1) Calamar Rey (Multi-View: front, left, back)
    calamar_shape = OUTPUT_DIR / "calamar_rey_shape.glb"
    if not calamar_shape.exists():
        print("\n=== [1/2] Generating Calamar Rey 3D Shape (Multiview Turbo fp16 + 3-Phase Offload) ===", flush=True)
        t0 = time.time()
        mv_images = {
            "front": prepare_rgba(SPRITES["front"], rembg),
            "left": prepare_rgba(SPRITES["left"], rembg),
            "back": prepare_rgba(SPRITES["back"], rembg),
        }

        pipe_mv = Hunyuan3DDiTFlowMatchingPipeline.from_pretrained(
            "tencent/Hunyuan3D-2mv",
            subfolder="hunyuan3d-dit-v2-mv-turbo",
            variant="fp16",
            use_safetensors=True,
            device="cpu",
            dtype=dtype,
        )
        pipe_mv.enable_flashvdm(replace_vae=False)
        mesh_calamar = run_pipe_low_vram(
            pipe_mv, mv_images, num_inference_steps=5, octree_resolution=256, num_chunks=8000, seed=42
        )
        mesh_calamar.export(str(calamar_shape))
        print(
            f"[shape] Saved {calamar_shape} in {time.time() - t0:.1f}s "
            f"(verts={len(mesh_calamar.vertices)}, faces={len(mesh_calamar.faces)})",
            flush=True,
        )

        del pipe_mv, mesh_calamar, mv_images
        clear_vram()
    else:
        print(f"[shape] Reusing existing {calamar_shape}", flush=True)

    # 2) Tridente (Single-View: mini-turbo)
    tridente_shape = OUTPUT_DIR / "tridente_shape.glb"
    if not tridente_shape.exists():
        print("\n=== [2/2] Generating Tridente 3D Shape (Mini Turbo fp16 + 3-Phase Offload) ===", flush=True)
        t1 = time.time()
        trident_img = prepare_rgba(SPRITES["trident"], rembg)

        pipe_mini = Hunyuan3DDiTFlowMatchingPipeline.from_pretrained(
            "tencent/Hunyuan3D-2mini",
            subfolder="hunyuan3d-dit-v2-mini-turbo",
            use_safetensors=False,
            device="cpu",
            dtype=dtype,
        )
        pipe_mini.enable_flashvdm(topk_mode="merge", replace_vae=False)
        mesh_trident = run_pipe_low_vram(
            pipe_mini, trident_img, num_inference_steps=5, octree_resolution=256, num_chunks=8000, seed=42
        )
        mesh_trident.export(str(tridente_shape))
        print(
            f"[shape] Saved {tridente_shape} in {time.time() - t1:.1f}s "
            f"(verts={len(mesh_trident.vertices)}, faces={len(mesh_trident.faces)})",
            flush=True,
        )

        del pipe_mini, mesh_trident, trident_img
        clear_vram()
    else:
        print(f"[shape] Reusing existing {tridente_shape}", flush=True)


def bake_multiview_uv_texture(mesh_path: Path, views: dict, out_path: Path, tex_size: int = 1024, metallic: float = 0.0, roughness: float = 0.55, max_faces: int = 48000):
    """
    Clean UV-mapped multi-view projection texture baker (xatlas + directional view blending).
    Used as an automatic fallback if custom_rasterizer CUDA extension is unavailable on Windows.
    """
    import tempfile
    import pymeshlab
    import trimesh
    import xatlas

    mesh = trimesh.load(str(mesh_path), force="mesh")
    if len(mesh.faces) > max_faces:
        print(f"[paint-uv] Pre-decimating {mesh_path.name} ({len(mesh.faces):,} -> {max_faces:,} faces) for clean xatlas UVs...", flush=True)
        with tempfile.TemporaryDirectory() as tmpdir:
            ti = Path(tmpdir) / "in.obj"
            to = Path(tmpdir) / "out.obj"
            mesh.export(str(ti))
            ms = pymeshlab.MeshSet()
            ms.load_new_mesh(str(ti))
            ms.meshing_decimation_quadric_edge_collapse(
                targetfacenum=max_faces,
                preserveboundary=True,
                preservenormal=True,
                preservetopology=True,
            )
            ms.save_current_mesh(str(to))
            mesh = trimesh.load(str(to), force="mesh")

    verts = np.asarray(mesh.vertices, dtype=np.float32)
    faces = np.asarray(mesh.faces, dtype=np.uint32)

    # Unwrap clean UVs via xatlas
    vmapping, indices, uvs = xatlas.parametrize(verts, faces)
    new_verts = verts[vmapping]
    new_faces = indices.astype(np.int64)
    new_uvs = np.asarray(uvs, dtype=np.float32)

    uv_mesh = trimesh.Trimesh(vertices=new_verts, faces=new_faces, process=False)
    normals = np.asarray(uv_mesh.vertex_normals, dtype=np.float32)

    # Normalize vertices into [-0.5, 0.5] box for clean orthographic projection
    vmin = new_verts.min(axis=0)
    vmax = new_verts.max(axis=0)
    center = (vmin + vmax) * 0.5
    extent = float(np.max(vmax - vmin)) + 1e-6
    nv = (new_verts - center) / extent

    # Prepare cropped RGBA view arrays
    view_arrays = {}
    for k, img in views.items():
        rgba = np.asarray(img.convert("RGBA"))
        ys, xs = np.where(rgba[:, :, 3] > 20)
        if len(xs) > 0:
            x0, x1 = max(0, xs.min() - 4), min(rgba.shape[1], xs.max() + 5)
            y0, y1 = max(0, ys.min() - 4), min(rgba.shape[0], ys.max() + 5)
            crop = rgba[y0:y1, x0:x1]
        else:
            crop = rgba
        # Pad crop to square preserving aspect ratio
        h, w = crop.shape[:2]
        side = max(h, w)
        sq = np.zeros((side, side, 4), dtype=np.uint8)
        yo, xo = (side - h) // 2, (side - w) // 2
        sq[yo : yo + h, xo : xo + w] = crop
        view_arrays[k] = sq

    def sample_view(arr: np.ndarray, u: np.ndarray, v: np.ndarray):
        side = arr.shape[0]
        px = np.clip((u * (side - 1)).astype(np.int32), 0, side - 1)
        py = np.clip((v * (side - 1)).astype(np.int32), 0, side - 1)
        rgba = arr[py, px].astype(np.float32)
        return rgba[:, :3], rgba[:, 3] / 255.0

    # Determine dominant vertical axis (Y or Z)
    spans = vmax - vmin
    up_axis = 1 if spans[1] >= spans[2] else 2
    fwd_axis = 2 if up_axis == 1 else 1
    right_axis = 0

    vx = nv[:, right_axis]
    vy = nv[:, up_axis]
    vz = nv[:, fwd_axis]
    nx = normals[:, right_axis]
    nz = normals[:, fwd_axis]

    # Sample per-vertex color from available orthographic views weighted by normal
    accum_rgb = np.zeros((len(new_verts), 3), dtype=np.float32)
    accum_w = np.zeros((len(new_verts), 1), dtype=np.float32)

    if "front" in view_arrays:
        u = 0.5 + vx
        v = 0.5 - vy
        rgb, a = sample_view(view_arrays["front"], u, v)
        w = (np.clip(nz, 0.0, 1.0) ** 1.5 + 0.08) * a
        accum_rgb += rgb * w[:, None]
        accum_w += w[:, None]

    if "back" in view_arrays:
        u = 0.5 - vx
        v = 0.5 - vy
        rgb, a = sample_view(view_arrays["back"], u, v)
        w = (np.clip(-nz, 0.0, 1.0) ** 1.5 + 0.05) * a
        accum_rgb += rgb * w[:, None]
        accum_w += w[:, None]
    elif "front" in view_arrays:
        # Mirror front view onto back for symmetric single-view assets (e.g. Trident)
        u = 0.5 + vx
        v = 0.5 - vy
        rgb, a = sample_view(view_arrays["front"], u, v)
        w = (np.clip(-nz, 0.0, 1.0) ** 1.5 + 0.08) * a
        accum_rgb += rgb * w[:, None]
        accum_w += w[:, None]

    if "left" in view_arrays:
        u = 0.5 - vz
        v = 0.5 - vy
        rgb, a = sample_view(view_arrays["left"], u, v)
        w = (np.clip(-nx, 0.0, 1.0) ** 1.5 + 0.04) * a
        accum_rgb += rgb * w[:, None]
        accum_w += w[:, None]
        # Mirror left profile gently to right side
        u_r = 0.5 + vz
        rgb_r, a_r = sample_view(view_arrays["left"], u_r, v)
        w_r = (np.clip(nx, 0.0, 1.0) ** 1.5 + 0.04) * a_r
        accum_rgb += rgb_r * w_r[:, None]
        accum_w += w_r[:, None]

    valid = accum_w[:, 0] > 1e-4
    v_rgb = np.full((len(new_verts), 3), 180.0, dtype=np.float32)
    v_rgb[valid] = np.clip(accum_rgb[valid] / accum_w[valid], 0, 255)

    # Rasterize vertex colors into UV texture atlas (barycentric triangle rasterization)
    tex = np.zeros((tex_size, tex_size, 3), dtype=np.float32)
    mask = np.zeros((tex_size, tex_size), dtype=np.uint8)

    uv_px = np.column_stack([new_uvs[:, 0] * (tex_size - 1), (1.0 - new_uvs[:, 1]) * (tex_size - 1)])
    for tri in new_faces:
        p0, p1, p2 = uv_px[tri[0]], uv_px[tri[1]], uv_px[tri[2]]
        c0, c1, c2 = v_rgb[tri[0]], v_rgb[tri[1]], v_rgb[tri[2]]
        minx = max(0, int(np.floor(min(p0[0], p1[0], p2[0]))))
        maxx = min(tex_size - 1, int(np.ceil(max(p0[0], p1[0], p2[0]))))
        miny = max(0, int(np.floor(min(p0[1], p1[1], p2[1]))))
        maxy = min(tex_size - 1, int(np.ceil(max(p0[1], p1[1], p2[1]))))
        if minx > maxx or miny > maxy:
            continue
        denom = (p1[1] - p2[1]) * (p0[0] - p2[0]) + (p2[0] - p1[0]) * (p0[1] - p2[1])
        if abs(denom) < 1e-6:
            continue
        xs = np.arange(minx, maxx + 1, dtype=np.float32)
        ys = np.arange(miny, maxy + 1, dtype=np.float32)
        gx, gy = np.meshgrid(xs, ys)
        w0 = ((p1[1] - p2[1]) * (gx - p2[0]) + (p2[0] - p1[0]) * (gy - p2[1])) / denom
        w1 = ((p2[1] - p0[1]) * (gx - p2[0]) + (p0[0] - p2[0]) * (gy - p2[1])) / denom
        w2 = 1.0 - w0 - w1
        inside = (w0 >= -0.01) & (w1 >= -0.01) & (w2 >= -0.01)
        if not np.any(inside):
            continue
        col = w0[inside, None] * c0 + w1[inside, None] * c1 + w2[inside, None] * c2
        tex[gy[inside].astype(np.int32), gx[inside].astype(np.int32)] = col
        mask[gy[inside].astype(np.int32), gx[inside].astype(np.int32)] = 1

    # Dilate UV seams by 4px to prevent mipmap bleeding
    for _ in range(4):
        empty = mask == 0
        if not np.any(empty):
            break
        for dy, dx in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
            shifted_m = np.roll(mask, (dy, dx), axis=(0, 1))
            fill = empty & (shifted_m == 1)
            if np.any(fill):
                tex[fill] = np.roll(tex, (dy, dx), axis=(0, 1))[fill]
                mask[fill] = 1
                empty = mask == 0

    tex_img = Image.fromarray(np.clip(tex, 0, 255).astype(np.uint8), mode="RGB")
    mat = trimesh.visual.material.PBRMaterial(
        baseColorTexture=tex_img,
        metallicFactor=metallic,
        roughnessFactor=roughness,
    )
    uv_mesh.visual = trimesh.visual.TextureVisuals(uv=new_uvs, material=mat)
    uv_mesh.export(str(out_path))
    print(f"[paint-uv] Exported UV-textured {out_path} ({tex_size}x{tex_size} PBR texture)")


def run_paint_stage():
    import torch
    import trimesh

    rembg = None
    try:
        from hy3dgen.rembg import BackgroundRemover
        rembg = BackgroundRemover()
    except Exception:
        pass

    front_img = prepare_rgba(SPRITES["front"], rembg)
    left_img = prepare_rgba(SPRITES["left"], rembg)
    back_img = prepare_rgba(SPRITES["back"], rembg)
    trident_img = prepare_rgba(SPRITES["trident"], rembg)

    calamar_shape = OUTPUT_DIR / "calamar_rey_shape.glb"
    tridente_shape = OUTPUT_DIR / "tridente_shape.glb"
    calamar_raw = OUTPUT_DIR / "calamar_rey_raw.glb"
    tridente_raw = OUTPUT_DIR / "tridente_raw.glb"

    use_official_paint = False
    pipe_paint = None
    try:
        from hy3dgen.texgen import Hunyuan3DPaintPipeline

        print("\n=== Loading Official Hunyuan3D-Paint (v2-0-turbo + CPU offload for 6 GB VRAM) ===")
        pipe_paint = Hunyuan3DPaintPipeline.from_pretrained(
            "tencent/Hunyuan3D-2",
            subfolder="hunyuan3d-paint-v2-0-turbo",
        )
        if hasattr(pipe_paint, "enable_model_cpu_offload"):
            pipe_paint.enable_model_cpu_offload()
        use_official_paint = True
    except Exception as exc:
        print(f"[paint] Official Hunyuan3DPaintPipeline unavailable ({exc}); using xatlas multi-view UV projection baker.")

    if use_official_paint and pipe_paint is not None:
        print("\n=== [1/2] Painting Calamar Rey (Hunyuan3D-Paint) ===")
        mesh_c = trimesh.load(str(calamar_shape), force="mesh")
        mesh_c = pipe_paint(mesh_c, image=front_img)
        mesh_c.export(str(calamar_raw))
        print(f"[paint] Saved {calamar_raw}")
        del mesh_c
        clear_vram()

        print("\n=== [2/2] Painting Tridente (Hunyuan3D-Paint) ===")
        mesh_t = trimesh.load(str(tridente_shape), force="mesh")
        mesh_t = pipe_paint(mesh_t, image=trident_img)
        mesh_t.export(str(tridente_raw))
        print(f"[paint] Saved {tridente_raw}")
        del mesh_t, pipe_paint
        clear_vram()
    else:
        print("\n=== [1/2] Baking Multi-View UV Texture for Calamar Rey ===", flush=True)
        bake_multiview_uv_texture(
            calamar_shape,
            {"front": front_img, "left": left_img, "back": back_img},
            calamar_raw,
            tex_size=1024,
            metallic=0.08,
            roughness=0.52,
            max_faces=48000,
        )
        print("\n=== [2/2] Baking PBR Metallic UV Texture for Tridente ===", flush=True)
        bake_multiview_uv_texture(
            tridente_shape,
            {"front": trident_img},
            tridente_raw,
            tex_size=1024,
            metallic=0.72,
            roughness=0.25,
            max_faces=9800,
        )


def main():
    parser = argparse.ArgumentParser(description="Tencent Hunyuan3D-2 Low-VRAM (6 GB) 3D Asset Generator")
    parser.add_argument("--stage", choices=["all", "shape", "paint"], default="all")
    args = parser.parse_args()

    if args.stage == "all":
        print("[pipeline] Running sequential subprocesses (shape -> paint) for clean 6 GB VRAM isolation...")
        subprocess.run([sys.executable, str(Path(__file__)), "--stage", "shape"], check=True)
        subprocess.run([sys.executable, str(Path(__file__)), "--stage", "paint"], check=True)
    elif args.stage == "shape":
        run_shape_stage()
    elif args.stage == "paint":
        run_paint_stage()


if __name__ == "__main__":
    main()
