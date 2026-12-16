# Corazón de Musgo v0.6 — «Ruinas del Estanque» (escenario 2D) y pipeline de personaje 3D

## 1. Investigación de los videos

**Video A — «Claude me hizo un mapa de videojuego paso a paso (como los profesionales)»** · Mottion · https://youtu.be/6KcehbH75IQ (27:50)
**Video B — «Claude me armó un personaje anime funcional para un juego»** · Mottion · https://youtu.be/3LhJPAcUxgc (15:11)

Los dos videos documentan flujos completos hechos con IA y un motor propio en el navegador. Puntos clave que replicamos:

### Video A — del concepto al mapa en el motor
1. **Cámara de juego fijada**: elevación **35°**, giro **45°**, FOV **15°** (tipo diorama / Ragnarok Online–Tree of Savior). Se define antes de generar nada.
2. **Concepto (4 ideas)**: una hoja con 4 escenarios distintos pintados a mano (pincelada suave, bajo contraste, luz cálida, sombras frías, caminos anchos, 2–3 niveles con muros/barrancos, agua y vegetación densa en los bordes; sin personajes, UI ni texto). Se elige una.
3. **Plano en metros + bloqueo (grayblock)**: el concepto se pasa a Claude Code con la instrucción de sacar un plano visto desde arriba en metros (niveles, muros, escaleras, agua, caminos, ubicación de piezas) sabiendo que el personaje mide 1,66 m. Claude monta primero el mapa con **formas grises** en el motor y se valida el gameplay (colisiones, niveles, oclusión por árboles) antes de invertir en arte.
4. **Texturas**: se ponen a competir **GPT Image 2.6** y **Nano Banana 3** con el mismo prompt; cada una puede generar máximo 8 imágenes por conversación. Claude organiza los archivos (terreno, manchas de musgo, piedra, agua, flores…) y monta ambas versiones en el motor para comparar. Iteración con capturas de pantalla (“ese musgo recto sobra”, “ese ladrillo se ve bien”). Las texturas de Nano Banana salen más tipo anime/caricatura; las de GPT más acuarela/realistas.
5. **Objetos 3D en una sola llamada**: una hoja con **12 objetos** aislados se convierte en 12 modelos 3D con **Hunyuan 3D** (web Tencent) en una sola generación (hasta 5 gratis/día; 50.000 caras repartidas, textura 4K, GLB ligero para navegador). Después se recortan caras (p. ej. a 8k) para que el mapa no pese.
6. **Animaciones con AnimBank** (banco de animaciones de acción; alternativa gratuita Mixamo): correr, golpear con arma a dos manos, quieto, caer muerto… Se descarga el FBX, se pasa a Claude y se aplica al personaje.
7. **Capas del mapa y código**: la capa de terreno + manchas pintadas + props 3D ordenados por Y + sombras + agua animada + cascadas con espuma y **luz** se montan en el motor por código; Claude conoce su propio motor y añade/corrige cosas por lenguaje natural. El autor destaca: iterar con capturas, usar referencias originales (no copiar assets de juegos comerciales) y que las texturas deben pensarse para la poligonización final.

### Video B — personaje «híbrido» estilo Ragnarok Online
1. **Cuerpo 3D + cabeza/ojos en sprites 2D** apilados y mirando a cámara (para juegos isométricos). Pelo en capas (detrás/delante).
2. **Concepto y hojas con ChatGPT**: concepto de personaje (silueta, colores, arma, moño para animar), hoja de plantilla de caras, expresiones, pelo, 3 vistas del cuerpo (frontal, perfil, espalda). Importante pedir fondos transparentes/lisos y editar sin modificar el estilo original.
3. **Modelo 3D con Hunyuan 3D**: subir las vistas; 50k caras; textura 4K; GLB ligero.
4. **Motor propio isométrico en el navegador** hecho por Claude Code (cámara 35°/-135°, distancia 21 m, personaje ~30 % de pantalla; controles y sliders de velocidad de animación).
5. **AnimBrowse/AnimBank** para las animaciones (idle con arma, correr, golpe con hacha) y **Blender por código** para rig/skin/bones y corregir los pesos (hacha que atraviesa la falda, falda que se pega a las piernas, etc.). Iteración con el modelo 3D y el motor.

---

## 2. Qué construimos

### 2.1 Escenario jugable «Ruinas del Estanque» (`escenario.html`)
Accesible desde el botón **Escenario** del título del juego y desde la pausa. Es un diorama 2D interactivo 1280×720 con motor propio en Canvas 2D:

- **Etapas conmutables** (botones o teclas 1/2/3): **Concepto** (placa pintada original), **Bloqueo** (plano en metros con grayblock, caminos, escudos/pines y bbox de Emma actual) y **Escena final** (motor completo).
- **Plano en metros** (`art_pipeline/scene_plan.py` → `assets/escena_ruinas/escena_plan.json`, `plano_grayblock.jpg`):
  - Diorama de **26 × 14,6 m**; Emma = 1,66 m; cámara `{elevation:35°, yaw:45°, fov:15°}`.
  - Niveles: terraza alta NO +2,2 m; arco norte y montaña del este +1,2 m; claro/sendero 0,0 m; estanques −0,4 m; cascada 1,8 m.
  - Polígono caminable (`walk_polygon`), obstáculos, props y checklist de capas (terreno → musgo → objetos → agua → cascada → luz → partículas).
- **Motor 2D por capas** (`js/escenario.js`):
  - Placa pintada base (1280×720) + **máscara de agua** segmentada por color (`water_mask.png`) con **destellos, vetas y barrido de luz animados** compuestos con `destination-in` y `lighter`.
  - **Cascada** con clip poligonal, 7 chorros y espuma en movimiento + niebla aditiva en la base.
  - **Rayos de sol** volumétricos con `lighter` desde el sol (0,923 W, 0,06 H), polvo, pétalos, luciérnagas y luces de farol/brasero/árbol.
  - **Orden por profundidad** (pies) para props y Emma; **fade** de props altos cuando ella pasa detrás.
  - **Zona caminable** (`walkmask.png`, 640×360, recortada con agua dilatada, polígono y colliders) + obstáculos elípticos; movimiento con teclado y **clic/toque para caminar**; orientación frente/espalda y espejo horizontal.
  - **Emma 2D** de 118 px con sombra, halo cálido, balanceo al caminar y respiración en reposo.
  - **Audio ambiental** procedural opcional (ruido filtrado de agua + pad).
  - **Visor 3D** modal con Three.js r187 + GLTFLoader añadido al vendor: carga `models/emma.glb`, reproduce los clips **Idle / Caminar / Saludar**, gira con arrastre, zoom con rueda, botón Girar; si WebGL/GLB fallan muestra la hoja de personaje.
- **Sección de proceso** en la misma página: 6 tarjetas con imágenes generadas por el pipeline (concepto, plano, texturas, modelos 3D, Emma, placa final) + nota honesta de herramientas.

### 2.2 Pipeline reproducible (`art_pipeline/`)

| Paso | Script | Resultado |
| --- | --- | --- |
| 1. Concepto + placa | `generate_art.py` (FLUX.1-schnell Space) | `out/escena_estanque.png` (1280×720) → `escena_base.jpg`; `out/concepto_4_ideas.png` → `proceso_concepto.jpg` |
| 2. Plano + blocking + máscaras | `scene_plan.py` | `plano_grayblock.jpg`, `escena_plan.json`, `water_mask.png`, `walkmask.png` |
| 3. Objetos + Emma ilustrados | `generate_local_art.py` (SD 1.5 dreamlike, RTX 4050) | `out_local/obj_{arbol,arco,farol,brasero,santuario,roca}.png`, `emma_r3/c1/q1...png` |
| 4. Recorte de fondos | `cutout.py` (`hy3dgen.rembg`) | `out_cut/*.png` centrados 1024×1024 |
| 5. Modelos 3D | `models_batch.py` (Hunyuan3D-2 mini turbo local, low-VRAM) | `models/{emma,arbol_aurora,farol_aurora,brasero_raiz,santuario,roca_musgo}.glb` (~1.3–3.4 MB, textura PBR 1024, 8k–14k caras) |
| 6. Sprites 2D | `render_glb_sprite.py` (Blender 5.2 headless, ortho 35°/45°, shade smooth + subsurf solo render) | `assets/escena_ruinas/props/*.png`, `emma_turn_*.png`, hojas de proceso |
| 7. Rig + animación | `rig_emma.py` (Blender por código) | `models/emma.glb` con armadura y acciones Idle/Caminar/Saludar; `emma_raw.glb` crudo |
| 8. Escena web | `escenario.html`, `css/escenario.css`, `js/escenario.js` | diorama jugable + visor 3D |

**Modelos realmente integrados al diorama:** 2 faroles (mismo GLB) + 1 roca de musgo, renderizados como sprites 3D→2D; el **árbol de Aurora** se integró como recorte pintado (el GLB de Hunyuan mini quedó como bola/masa) y los modelos de brasero/santuario/árbol quedan como prueba y en las hojas de proceso. El bosque de fondo, muros, arcos y placa son la ilustración pintada.

### 2.3 Emma 3D + sprites
- Hoja de personaje (`proceso_emma.jpg`): frente elegido (`emma_r3`: capucha roja, máscara pálida, capa) + espalda elegida (`emma_c1`) + alternativas; se recortaron a `emma_frente.png` / `emma_espalda.png` para el diorama.
- `models/emma.glb`: malla de 14.000 caras/12.384 vértices, textura PBR 1024 (hornear xatlas), rig de 8 huesos por regiones, 3 acciones (30 fps):
  - **Idle**: 60 frames (2 s), respiración/balanceo.
  - **Caminar**: 24 frames (0,8 s), piernas/brazos en oposición, bob, capa al viento.
  - **Saludar**: 40 frames (1,33 s), brazo derecho arriba, cabeza/torso.
- Export GLB con 24 canales por animación (verificado en el JSON del GLB y en el visor: `Cargar · animaciones: Caminar, Idle, Saludar`).

---

## 3. Herramientas y cuotas (estado real en esta máquina)

| Vía para imágenes | Resultado el 16/12/2026 |
| --- | --- |
| **Nano Banana en Antigravity** (modelo Gemini 4 Neon Medium) | Sesión iniciada, pero *Baseline model quota reached* (renueva 17/12 08:22). El envío queda bloqueado; no se activaron pagos |
| **Nano Banana en Antigravity con modelo Claude Sonnet 5.5 Medium** | El chat funciona, pero la herramienta de imagen «Fox Illustrator» devuelve **429 RESOURCE_EXHAUSTED** (cuota individual, reinicio en ~26 h) |
| **Gemini CLI OAuth** | `oauth_creds.json` caducado (~271 días); `gemini` pide reautenticación por navegador. Además el scope es cloud-platform, no generación de imágenes |
| **Gemini web / AI Studio en Chrome** | La cookie está bloqueada por Chrome en uso y no se pudo copiar (EBUSY / esentutl −1032). No se cerró el Chrome del propietario |
| **Spaces públicos HF (ZeroGPU)** | `black-forest-labs/FLUX.1-schnell` generó **2 imágenes** (concepto de 4 ideas + placa de la escena) y agotó el cupo anónimo; `Z-Image-Turbo` y otros dieron cuota 0 |
| **Pollinations** | 402/403 (pago) |
| **Respaldo local SD 1.5 «dreamlike」** (RTX 4050, fp16) | Usado para Emma y los 6 objetos + texturas (≈4,5 s/imagen a 512²) |
| **Hunyuan3D-2 local** | `Hunyuan3D-2mini` turbo low-VRAM + horneado xatlas; ~75 s por single-view (6 modelos en ~4 min); `rembg` disponible y usado para cutouts |
| **Blender 5.2** | Render sprite 512² con EEVEE, cámara ortográfica 35°/45°, sombreado suave; rig/animación por código; export GLB |
| **AnimBank** | No se usó: banco de pago; las animaciones se generaron por código en Blender |

**Conclusión honesta:** el pipeline queda igual que el del video (concepto → plano → texturas → objetos → Hunyuan → sprites/rig → motor), pero las imágenes de este lote se generaron con FLUX (2) + SD local (9) en vez de Nano Banana/ChatGPT por falta de cuota; no se gastó dinero. `generate_art.py` y los prompts están listos para sustituir el cliente por Nano Banana cuando vuelva la cuota (p. ej. usando `gemini-2.5-flash-image` vía API o Antigravity).

---

## 4. Pruebas (v0.6)

- `test_escenario2.mjs` (Chromium/Playwright):
  - Carga: 4 props, loader oculto (`display:none`), Emma en (563,439) sobre zona válida.
  - Movimiento: 1,2 s con D → +146,4 px (122 px/s); clic a (500,520) → termina en (504,518) válido y limpia el target.
  - Etapas: 1/2/3 → concepto/blocking/final.
  - Visor 3D: GLB carga, clips `Caminar, Idle, Saludar`, `Idle` reproduciendo; botones Caminar y Girar funcionan.
  - 0 errores de página/consola; 0 requests fallidos.
  - Móvil 412×915 táctil: sin scroll horizontal; canvas 386×216; botones de etapa; tap en Bloqueo; modal 3D carga animaciones.
  - Integración: botón/atajo del título «Escenario» visible sin desbordar la fila; navega a `escenario.html`; «Volver al juego» regresa al título.
- Pruebas v0.5 (`test_v05`, `test_flow_v05`, `test_v05_mobile`) siguen siendo la base del juego principal; no se tocó su lógica.

## 5. Límites y siguientes pasos

1. **Calidad de mallas**: Hunyuan3D-2mini local con 5 pasos y 6 GB de VRAM produce mallas redondeadas/poco definidas (se nota en Emma y props). Mejorar con: Hunyuan3D-2mv con vistas consistentes, Hunyuan 3D en la nube (versión del video), u octree 384+ y 20–30k caras (más tiempo/VRAM).
2. **Texturas**: SD 1.5 local no sigue del todo el diseño original de Emma (máscara sin rasgos, capa roja); con Nano Banana disponible se regeneran hojas de personaje/vistas con el prompt guardado y se sustituye `emma.glb` + sprites.
3. **Animes**: integrar AnimBank (o Mixamo gratuito) para clips de acción reales; mientras tanto el rig por código cubre Idle/Caminar/Saludar.
4. **Más escenarios**: repetir el flujo para Brezal, Pastizal y Bosque Nocturno, y conectar el diorama al mapa principal o a una nueva página del Códice.
5. **Rendimiento**: medir GPU real; el diorama usa 1280×720 con ofscreens 2D simples (barato), el visor 3D es Three.js con un GLB de 1,7 MB.

## 6. Archivos nuevos principales

- `escenario.html`, `css/escenario.css`, `js/escenario.js`
- `models/emma.glb` (rig + clips), `models/emma_raw.glb`, `models/{arbol_aurora,farol_aurora,brasero_raiz,santuario,roca_musgo}.glb`
- `assets/escena_ruinas/` (placa, plano, máscaras, sprites, hojas de proceso, capturas)
- `art_pipeline/` (scripts + README): `generate_art.py`, `generate_local_art.py`, `scene_plan.py`, `cutout.py`, `hunyuan_lowvram.py`, `model_from_image.py`, `models_batch.py`, `render_glb_sprite.py`, `rig_emma.py`, `inspect_glb.py`
- `vendor/three/addons/loaders/GLTFLoader.js`, `utils/BufferGeometryUtils.js`, `utils/SkeletonUtils.js` (three r187, MIT)
- Enlaces nuevos en `index.html` (título y pausa) y estilos `a.btn`/`.btn-row` en `css/style.css`.
