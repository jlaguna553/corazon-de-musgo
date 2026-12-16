# Corazón de Musgo — Crónicas de la Capa Roja

Action-adventure web jugable en el navegador, con **arte 2D de cuento pintado** como dirección principal: explora las cuatro páginas de Valdeluz, reúne las 16 Esquirlas de Aurora, enciende 3 altares y 8 faroles, y enfrenta al **Guardián de Musgo** en un jefe de tres fases inspirado en los de *It Takes Two*. El modo 3D (Three.js) sigue disponible como opción experimental.

![Portada de Corazón de Musgo](assets/cover.jpg)

**Demo en Vercel:** https://corazon-de-musgo.vercel.app
**Repositorio:** https://github.com/jlaguna553/corazon-de-musgo
**Diseño de niveles, personajes, mobs y jefes:** [docs/diseno_niveles_personajes_mobs_jefes_v0.5.md](docs/diseno_niveles_personajes_mobs_jefes_v0.5.md)
**Cambios v0.5:** [docs/cambios_v0.5_2d_emma_jefe_itt.md](docs/cambios_v0.5_2d_emma_jefe_itt.md)
**Cambios v0.6 (escenario + personaje 3D):** [docs/cambios_v0.6_escenario_personaje_3d.md](docs/cambios_v0.6_escenario_personaje_3d.md) · [art_pipeline/README.md](art_pipeline/README.md)

---

## Novedades v0.6 — Escenario «Ruinas del Estanque» y pipeline de personaje 3D

Siguiendo dos videos de **Mottion** (cómo un artista hace un mapa de juego con IA paso a paso y cómo modela un personaje anime funcional), replicamos su flujo en un escenario 2D jugable y en un pipeline reproducible:

- **Nuevo escenario 2D interactivo**: [escenario.html](escenario.html) («Ruinas del Estanque», accesible desde el botón **Escenario** del título y de la pausa). Diorama de 26 × 14,6 m con **cámara 35° / giro 45° / FOV 15°**, con tres etapas conmutables: **Concepto** (hoja de 4 ideas + placa pintada), **Bloqueo** (plano en metros y grayblock) y **Escena final** (motor 2D: agua con ondas y destellos enmascarados, cascada con espuma, rayos de sol, polen, pétalos, luciérnagas, orden por profundidad, fade de props, zona caminable y clic/toque para caminar).
- **Emma camina de verdad** por el claro (WASD/flechas o clic/toque), alterna frente/espalda y se oculta tras los props según la profundidad.
- **Modelo 3D de Emma**: ilustración → **Hunyuan3D-2 local** (low-VRAM, 14k caras, textura PBR 1024) → **rig y animaciones por código en Blender** (`Idle`, `Caminar`, `Saludar`) → GLB con 24 canales por clip, visibles en el **visor 3D** (Three.js + GLTFLoader añadido al vendor). También se modelaron 5 props (árbol, farol, brasero, santuario, roca); los faroles y la roca se integraron al diorama como sprites 3D→2D y el árbol como recorte pintado.
- **Pipeline reproducible en `art_pipeline/`**: concepto y placa (FLUX.1-schnell), objetos y Emma (SD 1.5 dreamlike local), recorte `rembg`, Hunyuan3D-2mini, render de sprites en Blender (35°/45°), rig por código, plano en metros y máscaras. Todo documentado en [art_pipeline/README.md](art_pipeline/README.md) y [docs/cambios_v0.6_escenario_personaje_3d.md](docs/cambios_v0.6_escenario_personaje_3d.md).
- **Nano Banana**: no tenía cuota disponible en esta máquina (Antigravity: cuota de modelo agotada con Gemini y 429 en su herramienta de imagen con Claude; Gemini CLI con OAuth caducado; ZeroGPU de Hugging Face agotó el cupo anónimo tras 2 imágenes). El lote se completó con FLUX.1-schnell (escena + 4 conceptos) y SD 1.5 local (Emma y objetos), sin pagar nada; los prompts quedan listos para regenerar con Nano Banana.

| Escena final en el motor | Modelo 3D de Emma (visor) | Plano en metros y bloqueo |
| --- | --- | --- |
| ![Escena final](assets/escena_ruinas/escenario_final.jpg) | ![Modelo 3D de Emma](assets/escena_ruinas/escenario_modelo3d.jpg) | ![Plano y grayblock](assets/escena_ruinas/plano_grayblock.jpg) |

---

## Novedades de la versión 0.5 (dirección 2D, Emma, mundo ampliado, jefe tipo *It Takes Two*)

- **2D como camino oficial**: el juego abre en **modo 2D (Canvas)** por defecto, y las animaciones, los personajes, los escenarios, el mapa y **las tres cinemáticas** siguen ese arte de cuento pintado (contornos de tinta, colores suaves y luminosos, flores de luz). El 3D queda como botón experimental.
- **La protagonista ahora es Emma** (antes Nara) en historia, Códice, HUD, cinemáticas y assets.
- **Historia nueva «El Jardín Pintado»**: Valdeluz es un cuento que se pinta solo; el Silencio es una niebla que borra los colores; Emma es la última portadora de la Capa Roja que los recuerda. Cuatro páginas con identidad propia: Pradera de Valdeluz *El Jardín que Recuerda*, Brezal Violeta *El Campanario Dormido*, Pastizal Dorado *El Trigo que Mira al Sol* y Bosque Nocturno *La Noche que Cuida*. **Códice de 22 entradas** desbloqueables y guardadas.
- **Mundo casi al doble de tamaño**: 3960×2816 (×1,375 por eje). **8 Faroles de Aurora** nuevos (2 por región) que dan +4 de vida máxima y curan; encender los 8 concede la Bendición de los Ocho (+24 vida extra). 16 Esquirlas, 3 Altares, 4 Monolitos, 39 criaturas base y ~1.100 props.
- **Minimapa arreglado y Mapa completo**: el minimapa muestra **todos los objetivos del mundo** (esquirlas sin recoger, altares, monolitos, faroles, barrera, jefe, santuario, Emma y encuadre de cámara). `Tab` (o el botón de pausa / tocar el minimapa en móvil) abre el **Mapa de Valdeluz** con carta pintada, nombres de región, leyenda de 12 símbolos y checklist por región.
- **Jefe final rediseñado al estilo *It Takes Two*: «La Danza del Corazón»**. Sus golpes hacen brotar **Semillas de Aurora**; Emma las recoge (máx. 1) y las planta con `E` en los **3 braseros de raíz**. Con los tres ardiendo, la coraza de musgo se quema, el Guardián cae de rodillas y su **núcleo** queda expuesto 9,5 s (daño ×1,5). Tres fases con reglas nuevas: golpes de tierra, abanicos de esporas, **embestida con línea de aviso y espinas retardadas**, anillos de esporas, **espiral de esporas**, **bulbos** que sueltan semillas y doble golpe encadenado. El HUD muestra fase, coraza/núcleo, pips de braseros y semilla en mano; el objetivo cambia en tiempo real.
- **Cinemáticas 2D nuevas** (`blender/cinematics2d.py`, 1280×720 a 24 fps con PIL/numpy, sin 3D):
  - `videos/intro_juego.mp4` (10,5 s): El Jardín Pintado; Emma cruza la pradera y los faroles se encienden a su paso.
  - `videos/intro_emma.mp4` (6 s): Emma en la roca frente al Árbol de Aurora; cartela «EMMA — La última pincelada de la Capa Roja».
  - `videos/intro_jefe.mp4` (6,5 s): el claro nocturno con tres braseros apagados y lluvia; el Guardián despierta y alza los brazos; «La Danza del Corazón».
  - Flujo: Nueva partida → intro del mundo → intro de Emma → prólogo (Saltar en la intro va directo al prólogo). Galería **Cine** en el título.
- **Documento de diseño** de niveles, personajes, mobs y jefes para que cada página sea única: incluye los 3 jefes regionales planeados (Espantapájaros de Mimbre, Dama de las Campanas, Ciervo de Espigas) con mecánicas tipo *It Takes Two*, tabla de mobs nuevos y roadmap.

| Intro del mundo (2D) | Emma de la Capa Roja (2D) | El Guardián de Musgo (2D) |
| --- | --- | --- |
| ![Intro](assets/cinema_intro.jpg) | ![Emma](assets/cinema_emma.jpg) | ![Jefe](assets/cinema_boss.jpg) |

| Gameplay 2D | Mapa de Valdeluz | El núcleo expuesto |
| --- | --- | --- |
| ![Gameplay](assets/gameplay.jpg) | ![Mapa](assets/map.jpg) | ![Jefe](assets/boss_dance.jpg) |

## Historia

Valdeluz no era un reino: era un cuento que se pintaba solo. En su centro crecía el Árbol de Aurora, que daba dieciséis pétalos de luz al día: uno por cada hora. Una noche alguien dejó de pasar la página y llegó el **Silencio**, una niebla que borra colores. El **Guardián de Musgo**, el último jardinero, abrazó el Árbol para que no se borrara; su corazón de musgo dejó de latir y sus ojos se volvieron brasas rojas.

Eres **Emma**, la última portadora de la **Capa Roja**, tejida por las Jardineras para recordar los colores y el camino.

- Recorre las **cuatro páginas** de Valdeluz.
- Reúne las **16 Esquirlas de Aurora** (cada una es una hora de color).
- Enciende los **3 Altares** (descanso, vida y punto de guardado).
- Enciende los **8 Faroles de Aurora** (2 por página) para recuperar vida máxima.
- Lee los **4 Monolitos** y abre el **Códice** (`C`): 22 entradas sobre el Jardín Pintado, las Cuatro Páginas, los Custodios, el último jardinero, la Hora sin Aurora y la Danza del Corazón.
- Cruza la **barrera de espinas** y baila con el Guardián en el claro del sureste: esquiva sus golpes, recoge las semillas que brotan, plántalas en los tres braseros y ataca su núcleo cuando la coraza se abra.

## Cómo se juega

| Entrada | Acción |
| --- | --- |
| `WASD` / flechas | Moverse (con inercia suave) |
| Ratón | Apuntar (Emma gira hacia el cursor con asistencia cercana) |
| `Espacio` / `J` / clic izquierdo | Atacar en arco; mantén para encadenar (3.er golpe: tajo amplio) |
| `Shift` / `K` | Esquivar (0,26 s invulnerable, estela y polvo) |
| `E` / `Enter` | Interactuar: santuario, altares, monolitos, faroles, braseros, barrera |
| `Tab` | Mapa de Valdeluz |
| `C` | Códice de Valdeluz |
| `Esc` / `P` | Pausa (Mapa, Códice, Gráficos, Sonido) |
| `M` | Silenciar / activar sonido |

En móvil hay joystick y botones en pantalla (`ATACAR`, `ESQUIVA`, `E`); **tocar el minimapa** abre el Mapa de Valdeluz y desde ahí la pausa y el Códice.

### El jefe: La Danza del Corazón

1. El Guardián golpea la tierra (círculo de aviso) y deja brotar una **Semilla de Aurora**; su embestida y los **bulbos** de la fase 3 también sueltan semillas.
2. Emma recoge una semilla y la planta con `E` en los **tres braseros de raíz** del claro. Cada brasero encendido cura 8.
3. Con los tres encendidos, la luz quema su coraza: el Guardián se desploma y su **núcleo** queda expuesto 9,5 s (golpes ×1,5). Si no cae, vuelve a cubrirse de musgo.
4. Fases: I *El Jardín que Escucha* (golpes de tierra + abanico de 3 esporas); II *La Danza de las Raíces* (embestida con espinas retardadas, anillos de 10 esporas, larvas); III *El Corazón Desbocado* (doble golpe, espiral de esporas, anillo de 14, bulbos, embestida rápida).

## Características

- **Arte 2D pintado** con terreno y props prerenderizados, sprites animados por código, iluminación cálida por bioma, clima (lluvia, luciérnagas, pétalos, polen) y contornos de tinta. Modo 3D Three.js r187 opcional (vendorizado en `vendor/three`).
- **Combate y game feel**: inercia y frenado, búferes de ataque/esquiva, combo de 3 golpes, asistencia de apuntado, brevísimo impulso al atacar, hit-stop, pasos con polvo y sonido, cámara con adelanto, viñeta roja y latido con vida baja, capa de tensión en la música.
- **Mundo grande** de 3960×2816: 4 regiones, 16 esquirlas, 3 altares, 4 monolitos, 8 faroles, 39 criaturas base, jefe de tres fases con mecánicas de escenario.
- **Mapa y minimapa completos** con todos los objetivos y checklist por región; **Códice** de 22 entradas con progreso y pistas; **guardado automático** en `localStorage` (migra partidas antiguas de Nara a Emma).
- **Tres cinemáticas 2D** con audio procedural y galería Cine.
- **Audio procedural WebAudio**: música que cambia con el jefe, viento, pasos, campanilleo de Códice, latido, golpes, esporas.
- **Responsive y táctil**: vertical/horizontal, HUD adaptado y mapa a pantalla completa.

## Diseño de niveles y jefes

El plan completo está en [docs/diseno_niveles_personajes_mobs_jefes_v0.5.md](docs/diseno_niveles_personajes_mobs_jefes_v0.5.md):

- **Página I — Pradera de Valdeluz, El Jardín que Recuerda**: primeros pasos, santuario, estanque, flores. Jefe planeado: *El Espantapájaros de Mimbre* (derribar espantapájaros pequeños, atar 3 pañuelos al poste central).
- **Página II — Brezal Violeta, El Campanario Dormido**: campanas y niebla; se escucha. Jefe planeado: *La Dama de las Campanas* (tañer 3 campanas en el orden que muestra el rosetón entre ondas de sonido).
- **Página III — Pastizal Dorado, El Trigo que Mira al Sol**: viento, molinos y espejos de agua. Jefe planeado: *El Ciervo de Espigas* (guiar su embestida al molino y deslumbrarlo con el reflejo del sol para quebrar sus astas).
- **Página IV — Bosque Nocturno, La Noche que Cuida**: **El Guardián de Musgo — La Danza del Corazón** (implementado).
- **Mobs**: Larva de Musgo y Esporero (implementados); nuevos planeados: Recolector de Bayas, Campanero de Lavanda, Polilla de Niebla, Abejorro Somnoliento, Segador de Paja, Abejón Dorado, Espiga Errante y Bulbo (jefe). Cada página tendrá verbo, paleta, mob y jefe propios.

## Estructura del proyecto

```
corazon-de-musgo/
├── index.html          # Overlays (título, prólogo, pausa, Códice, Cine, Mapa…) e importmap
├── css/style.css       # Interfaz, paneles y mapa
├── js/
│   ├── main.js         # Bucle, entrada, cámara, render 2D/3D, HUD, mapa, Códice, guardado
│   ├── world.js        # Mundo 3960×2816: biomas, terreno, props, faroles, minimapa base
│   ├── entities.js     # Emma, larvas, esporeros y Guardián (lógica + dibujo 2D)
│   ├── audio.js        # Música y efectos procedurales (WebAudio)
│   ├── story.js        # Historia, Códice (22 entradas), jefe, galería y pistas
│   ├── render3d.js     # Escena 3D opcional (Three.js): terreno, props, jefe, post-fx
│   └── utils.js        # Ruido, RNG, matemáticas y utilidades de canvas
├── vendor/three/       # Three.js r187 + addons (MIT)
├── videos/             # intro_juego.mp4, intro_emma.mp4, intro_jefe.mp4 (2D, 1280×720)
├── blender/
│   ├── cinematics2d.py # Cinemáticas 2D (PIL/numpy): capas, cutout, partículas, rótulos
│   ├── make_audio.py   # Bandas sonoras procedurales (numpy/WAV)
│   ├── cinematics.py   # (legado v0.3-0.4) escenas 3D en Blender
│   └── post_cinematics.py # (legado) postproceso 3D
├── docs/               # Diseño de niveles/jefes, análisis de calidad, cambios v0.4/v0.5
└── assets/             # Portada, gameplay, mapa, fotogramas de cinemáticas y jefe
```

Añadido en v0.6: `escenario.html`, `css/escenario.css`, `js/escenario.js` (diorama interactivo y visor 3D), `models/` (Emma rigada + props GLB), `assets/escena_ruinas/` (placa, plano, máscaras, sprites y proceso), `art_pipeline/` (scripts del pipeline) y addons de Three.js `GLTFLoader`, `BufferGeometryUtils` y `SkeletonUtils` en `vendor/three/addons/`.

No hay dependencias externas en tiempo de ejecución ni paso de build: son módulos ES que el navegador carga directamente (Three.js va incluido en `vendor/`).

## Ejecutar en local

```powershell
python -m http.server 8765
# o: npx serve .
```

Abre `http://localhost:8765` (2D por defecto). `?render=3d` fuerza el modo 3D experimental; `?skipcinema=1` omite las cinemáticas. El escenario **Ruinas del Estanque** está en `http://localhost:8765/escenario.html` (o botón **Escenario** en el título).

## Regenerar las cinemáticas 2D

Requisitos: Python del proyecto (numpy + Pillow), FFmpeg.

```powershell
# 1) audio procedural (genera los WAV en blender_frames/)
.venv\Scripts\python.exe blender\make_audio.py
Copy-Item blender_frames\intro_audio.wav,blender_frames\nara_audio.wav,blender_frames\boss_audio.wav blender_audio\ -Force
# 2) fotogramas 1280×720 a 24 fps (aprox. 5 min en total)
.venv\Scripts\python.exe blender\cinematics2d.py intro
.venv\Scripts\python.exe blender\cinematics2d.py emma
.venv\Scripts\python.exe blender\cinematics2d.py boss
# 3) montaje MP4 con audio
ffmpeg -y -framerate 24 -i blender_frames2d\intro\%04d.png -i blender_audio\intro_audio.wav -c:v libx264 -crf 20 -pix_fmt yuv420p -c:a aac -b:a 160k -shortest -movflags +faststart videos\intro_juego.mp4
ffmpeg -y -framerate 24 -i blender_frames2d\emma\%04d.png -i blender_audio\nara_audio.wav -c:v libx264 -crf 20 -pix_fmt yuv420p -c:a aac -b:a 160k -shortest -movflags +faststart videos\intro_emma.mp4
ffmpeg -y -framerate 24 -i blender_frames2d\boss\%04d.png -i blender_audio\boss_audio.wav -c:v libx264 -crf 20 -pix_fmt yuv420p -c:a aac -b:a 160k -shortest -movflags +faststart videos\intro_jefe.mp4
```

`blender_frames/`, `blender_frames2d/` y `blender_audio/` son caché de trabajo: no se suben al repositorio ni a Vercel. Los scripts 3D antiguos (`cinematics.py`, `post_cinematics.py`) se conservan como legado.

## Desplegar en Vercel

```powershell
npx vercel deploy --prod
```

## Pruebas realizadas (v0.5)

- **Flujo completo 2D**: esquirlas, altar, monolito, 8 faroles (vida 148), muerte/renacer, jefe en 3 fases con semillas/braseros/núcleo, final, mapa completo, seguir explorando y guardar/continuar. 0 errores.
- **Mecánica del jefe**: semilla tras golpe de tierra, plantar en 3 braseros, núcleo expuesto, daño crítico, transición a fase 2 y 3, embestida con espinas y semilla, anillos/espiral/bulbos, HUD y objetivo dinámico.
- **Mapa**: minimapa con todos los objetivos; Mapa de Valdeluz (1180 px de panel, canvas 718×432, botón visible), leyenda de 12 símbolos, checklist por región y actualización tras el jefe.
- **Cinemáticas 2D**: `intro_juego`, `intro_emma`, `intro_jefe` presentes y con audio; galería Cine reproduce `intro_emma.mp4`, vuelve a la galería; Saltar en la intro va directo al prólogo; intro del jefe → diálogo → combate.
- **Móvil táctil 2D** (412×915): botones, tocar minimapa abre el Mapa, pausa → Códice; sin errores.
- **3D opcional**: carga, parte nueva, farol y combate de jefe sin errores (experimental).
- **v0.6 escenario**: `test_escenario2.mjs` — carga del diorama, movimiento con teclado (146 px en 1,2 s), clic a destino, etapas Concepto/Bloqueo/Final, visor 3D con clips `Idle/Caminar/Saludar`, móvil 412×915 sin desbordes, botón Escenario del título y vuelta al juego; 0 errores y 0 requests fallidos.
- **v0.6 pipeline**: Hunyuan3D-2mini local generó 6 GLB (Emma 14k caras + 5 props) y Blender exportó sprites y el rig animado; verificado en el GLB (`animations`: Caminar, Idle, Saludar) y en el visor Three.js.
- **Nota honesta de rendimiento**: las pruebas corren con rasterizado software; falta medir FPS en GPU física y móvil real.

## Notas de diseño

- Prototipo original inspirado en un reel de Facebook sobre un devlog con una protagonista de capa roja, campos de flores violetas, pastizales dorados y un jefe de musgo con ojos rojos. La historia, nombres, personajes, arte, música y cinemáticas son originales; no se usa ningún asset del video.
- *EARLY DEVELOPMENT* es un guiño al tono de devlog.

## Créditos y licencia

Código bajo licencia [MIT](LICENSE). Hecho con HTML5 Canvas, WebAudio y [Three.js](https://threejs.org/) r187 (MIT, incluido en `vendor/three`).

Proyecto de **jlaguna553** — https://github.com/jlaguna553/corazon-de-musgo
