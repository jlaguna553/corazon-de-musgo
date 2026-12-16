# art_pipeline — Escenario «Ruinas del Estanque» y Emma 3D

Pipeline reproducible para replicar el flujo de los videos de Mottion adaptado a Corazón de Musgo.

## Requisitos en este equipo

- Python del proyecto `C:\dev\whatsapp-agent\.venv` (numpy, Pillow, requests, gradio_client).
- Venv local de Hunyuan3D: `C:\Users\Jlagu\.gemini\antigravity\scratch\hunyuan3d_pipeline\hunyuan3d_local\.venv\Scripts\python.exe` con torch 2.5.1+cu124, diffusers, transformers, accelerate; modelo `tencent/Hunyuan3D-2mini` en caché HF.
- Repo Hunyuan: `...\hunyuan3d_pipeline\hunyuan3d_local\repo` (se importa por variable `HUNYUAN3D_REPO` o ruta por defecto).
- Blender 5.2 LTS (`C:\Program Files\Blender Foundation\Blender 5.2\blender.exe`).
- GPU NVIDIA RTX 4050 6 GB (funciona con low-VRAM; también hay ruta `hunyuan_lowvram.py`).
- FFmpeg (solo para videos de cinemáticas, no para este pipeline).

## Orden de ejecución

```powershell
# 0) En la raíz del repo
cd C:\dev\corazon-de-musgo
$py  = "C:\dev\whatsapp-agent\.venv\Scripts\python.exe"
$hv  = "C:\Users\Jlagu\.gemini\antigravity\scratch\hunyuan3d_pipeline\hunyuan3d_local\.venv\Scripts\python.exe"
$bl  = "C:\Program Files\Blender Foundation\Blender 5.2\blender.exe"

# 1) Concepto + placa pintada (FLUX.1-schnell Space público; respaldo de Nano Banana)
& $py art_pipeline\generate_art.py
#    -> art_pipeline\out\escena_estanque.png, concepto_4_ideas.png
#    -> assets\escena_ruinas\escena_base.jpg, proceso_concepto.jpg

# 2) Objetos y Emma ilustrados (SD 1.5 dreamlike local, RTX 4050)
& $hv art_pipeline\generate_local_art.py
#    -> art_pipeline\out_local\*.png

# 3) Recorte de fondos (rembg) y centrado 1024x1024
Copy-Item art_pipeline\out_local\emma_r3.png art_pipeline\out_local\emma.png -Force
& $hv art_pipeline\cutout.py art_pipeline\out_local\emma.png art_pipeline\out_local\emma_c1.png art_pipeline\out_local\obj_arbol.png art_pipeline\out_local\obj_farol.png art_pipeline\out_local\obj_brasero.png art_pipeline\out_local\obj_santuario.png art_pipeline\out_local\obj_roca.png
#    -> art_pipeline\out_cut\*.png

# 4) Modelos 3D con Hunyuan3D-2mini turbo local (una carga de modelo, 6 piezas)
& $hv art_pipeline\models_batch.py
#    -> models\emma.glb (crudo inicial), arbol_aurora.glb, farol_aurora.glb, brasero_raiz.glb, santuario.glb, roca_musgo.glb
Copy-Item models\emma.glb models\emma_raw.glb -Force

# 5) Sprites 2D con Blender (cámara ortográfica 35°/45°, sombreado suave; --smooth solo en render)
& $bl -b --factory-startup -P art_pipeline\render_glb_sprite.py -- --glb models\farol_aurora.glb --out assets\escena_ruinas\props\farol_aurora.png --size 512 --elev 35 --yaw 45 --pad 1.06 --smooth 1
& $bl -b --factory-startup -P art_pipeline\render_glb_sprite.py -- --glb models\roca_musgo.glb --out assets\escena_ruinas\props\roca_musgo.png --size 512 --elev 35 --yaw 45 --pad 1.06 --smooth 1
# (resto de props: arbol_aurora, brasero_raiz, santuario con el mismo patrón)
& $bl -b --factory-startup -P art_pipeline\render_glb_sprite.py -- --glb models\emma.glb --turnaround --out assets\escena_ruinas\emma_turn.png --size 512 --elev 25 --yaw 45 --pad 1.05 --smooth 2

# 6) Rig + animaciones por código de Emma (Idle, Caminar, Saludar) -> models\emma.glb
& $bl -b --factory-startup -P art_pipeline\rig_emma.py -- --input models\emma_raw.glb --out models\emma.glb --blend art_pipeline\out\emma_rig.blend

# 7) Plano en metros, grayblock, máscaras y JSON de escena
& $py art_pipeline\scene_plan.py
#    -> assets\escena_ruinas\plano_grayblock.jpg, escena_plan.json, water_mask.png, walkmask.png
```

> `art_pipeline\out\`, `out_cut\`, `out_local\` y `*.blend` son caché de trabajo: están en `.gitignore` y `.vercelignore`. Los únicos artefactos públicos son `assets\escena_ruinas\`, `models\*.glb`, `escenario.html`, `css\escenario.css`, `js\escenario.js` y los addons de Three en `vendor\three\addons\`.

## Prompts usados

- **Escena / concepto / Emma / objetos**: ver listas `PROMPTS`, `EMMA`, `EMMA2`, `EMMA3` en `generate_art.py` y `generate_local_art.py`.
- **Cámara**: 35° de elevación, 45° de giro, FOV 15°; diorama 26 × 14,6 m; Emma 1,66 m.
- **Estilo**: *hand-painted storybook, soft visible brush strokes, low contrast, warm sunlight, cool blue-violet shadows, original artwork, no text/UI/watermark*.

## Cambiar a Nano Banana (Gemini) cuando haya cuota

El pipeline que usa `generate_art.py` es un simple cliente de generación texto→imagen. Para usar Nano Banana:

1. Consigue una clave/API de Gemini con `gemini-2.5-flash-image` (o usa Antigravity cuando renueve la cuota) y guarda la clave en una variable de entorno local (no la subas al repo).
2. Sustituye la función `gen()` de `generate_art.py` por una llamada `generateContent` con `responseModalities: ["IMAGE"]` y guarda el PNG resultante en `art_pipeline/out/`.
3. Vuelve a ejecutar los pasos 2–7; los nombres de archivo y el resto del pipeline no cambian.

## Estado de cuotas (16 dic 2026)

- Antigravity + Gemini 4 Neon: *Baseline model quota reached*; envío bloqueado.
- Antigravity + Claude Sonnet 5.5: chat OK; herramienta de imagen *Fox Illustrator* → **429 RESOURCE_EXHAUSTED** (~26 h de espera).
- Gemini CLI: OAuth caducado; sin scope de generación de imágenes.
- FLUX.1-schnell (Space público): cupo anónimo ZeroGPU agotado tras 2 imágenes (aun así salieron la escena principal y la hoja de 4 conceptos).
- SD 1.5 dreamlike local: sin cuota; usado para el resto.
- No se activó ningún pago ni «overages».
