# Corazón de Musgo — Crónicas de la Capa Roja

Action-adventure web jugable en el navegador: explora los cuatro biomas de Valdeluz, reúne las 16 Esquirlas de Aurora, enciende los altares y enfrenta al **Guardián de Musgo**. La escena es **3D real (Three.js / WebGL)** con un modo **2D Canvas** alternativo, y todo el arte, la música y los textos son procedurales y originales.

Dirección artística **estilizada de inspiración indie** (Hollow Knight / Hades) y, desde la v0.4, un **horizonte a lo Elden Ring**: el colosal **Árbol de Aurora** dorado presidiendo el Pastizal, ruinas de arcos y obeliscos, cielo con degradado y resplandor, motas doradas y **tres cinemáticas hechas en Blender** (introducción del mundo, retrato de Nara y aparición del jefe) integradas en la partida. La historia se explora en un **Códice de 17 entradas** desbloqueables y el combate apuesta por un «game feel» suave: inercia, búferes de entrada, combos de tres golpes con asistencia de apuntado, pasos, latido de vida baja y cámara con adelanto.

![Portada de Corazón de Musgo](assets/cover.jpg)

**Demo en Vercel:** https://corazon-de-musgo.vercel.app
**Repositorio:** https://github.com/jlaguna553/corazon-de-musgo
**Análisis de calidad y brechas:** [docs/analisis_calidad_deepseek_1214.md](docs/analisis_calidad_deepseek_1214.md)

---

## Novedades de la versión 0.4 (horizonte Elden Ring, Códice y game feel)

- **Horizonte monumental a lo Elden Ring**: cielo procedural (esfera con degradado por bioma, banda de resplandor dorado en el horizonte y estrellas tenues), **Árbol de Aurora** colosal de copa dorada facetada con halo, luces y 170 motas de hojas en el Pastizal Dorado; 4 arcos en ruinas y 3 obeliscos con runas y gemas flotantes (con colisión); 150 motas doradas flotando alrededor de la cámara; estela luminosa de esquiva también en 3D.
- **Nueva cinemática de personaje `videos/intro_nara.mp4` (6 s)**: Nara camina hasta el borde de una roca mientras el Árbol de Aurora llena el cielo; rayos de luz, letras de cine, cartela «NARA — La llama que recuerda el alba» y música épica procedural. La intro del mundo se actualizó con el Árbol asomando sobre el bosque, nuevos rótulos y tagline; la del jefe añade la copa dorada tras el bosque negro. Las tres llevan letterbox y se pueden ver en la nueva **galería Cine** del título.
- **Lore profundo y Códice de Valdeluz**: historia reescrita al estilo de crónicas fragmentarias (el Árbol de Aurora, la Hora sin Aurora, los Custodios, el último jardinero, la Capa Roja, los Altares, el Amanecer). **17 entradas** repartidas en Génesis, Personajes, Lugares y Juramentos que se desbloquean al leer monolitos, encender altares, reunir Esquirlas, llegar al jefe y completar la travesía. Códice accesible desde el título, la pausa o la tecla `C`, con pestañas, progreso y pistas para lo que falta. Susurros de región al visitar cada bioma por primera vez. Diálogo del jefe ampliado a 4 páginas; final reescrito.
- **Game feel suave y conexión constante**: velocidad con inercia y frenado, **búferes** de ataque y esquiva (pulsar un poco antes funciona), **combo de 3 golpes** con tercer tajo amplio y más daño, breve impulso hacia delante al atacar, **asistencia de apuntado** hacia criaturas cercanas, hit-stop en impactos, esquiva con 0,26 s de invulnerabilidad y estela, pasos con polvo y sonido por bioma, cámara con adelanto hacia movimiento/mirada, rangos de interacción más generosos, avisos contextuales (vida baja, altar, Códice), **viñeta roja y latido** con vida baja, y capa de tensión musical cuando hay peligro o jefe.
- **Cine y Códice en la UI**: botones `Códice` y `Cine` en el título, `Códice de Valdeluz` en pausa, tarjetas de cinemáticas con descripción y reproducción, paneles con estética de códice dorado; todo responsive.

| Cinemática de introducción | Nara de la Capa Roja | El Guardián de Musgo |
| --- | --- | --- |
| ![Intro](assets/cinema_intro.jpg) | ![Nara](assets/cinema_nara.jpg) | ![Jefe](assets/cinema_boss.jpg) |

| Códice de Valdeluz | Galería de cine |
| --- | --- |
| ![Códice](assets/codex.jpg) | ![Cine](assets/cine_gallery.jpg) |

## Novedades de la versión 0.3 (arte indie + cinemáticas Blender)

- **Nuevo look 3D estilizado**: materiales toon con 4 bandas de luz, contornos oscuros al estilo ilustración en árboles, rocas, arbustos, Nara, enemigos y jefe; bloom real con `EffectComposer` + `UnrealBloomPass`, pase de etalonaje (saturación/contraste/viñeta) y antialiasing FXAA.
- **Modelos pulidos**: Nara con capucha, hombreras, tabardo con emblema, capa en dos capas, cintas al viento, cinturón y espada con runa luminosa; larvas con cresta de espinas, antenas, colmillos y ojos; esporero con pétalos, espinas y bulbo brillante; **Guardián de Musgo** rehecho con cuerpo de roca facetada, musgo, flores y setas luminosas, **astas ramificadas con brotes**, cuencas y ojos rojos, núcleo turquesa en el pecho, brazos con garras y enredaderas.
- **Animaciones del jefe**: respiración y vaivén en reposo, anticipación del golpe (se yergue, alza los brazos, se inclina atrás, le brillan ojos y núcleo), golpe con caída y aplastamiento, **rugido de cambio de fase** con brazos abiertos y temblor, squash al recibir daño y desvanecimiento con giro al ser derrotado.
- **Santuario, altares y monolitos** enriquecidos: aguja, emblema dorado flotante, estandartes, anillo de runas, orbes que orbitan el cristal del altar y runas flotantes sobre los monolitos.
- **Cinemáticas hechas en Blender 5.2** (EEVEE, scripting Python reproducible en `blender/`):
  - `videos/intro_juego.mp4` (10,5 s): travelling hacia el santuario entre luciérnagas y esquirlas, Nara caminando con su capa roja y rótulos de prólogo hasta el título.
  - `videos/intro_jefe.mp4` (6,5 s): el claro nocturno, la lluvia, Nara plantando cara y el Guardián irguiéndose con ojos rojos, golpe de brazo y título.
  - Postproceso con PIL/numpy (bloom, etalonaje, viñeta, lluvia, grano y tipografía Georgia) y **banda sonora procedural** (drone, pads, campanas, rugido y golpes).
- **Integración en el juego**: la intro se reproduce al pulsar *Nueva partida* y la del jefe al entrar por primera vez en el claro; ambas se pueden **saltar** (botón, clic o E/Esc/Enter/Espacio) y el flujo sigue al prólogo/combate. `?skipcinema=1` las omite (útil para pruebas).

| Cinemática de introducción | Cinemática del jefe |
| --- | --- |
| ![Intro](assets/cinema_intro.jpg) | ![Jefe](assets/cinema_boss.jpg) |

## Novedades de la versión 0.2 (3D + orientación)

- **Los personajes ahora giran de verdad.** Nara rota suavemente hacia la dirección de movimiento o del ratón; en 2D tiene cuatro poses dibujadas (frente, espalda, perfil izquierdo y derecho), y en 3D es un modelo articulado que gira 360°. Los enemigos orientan ojos, pupilas y colmillos hacia donde miran; el esporero apunta su boca; el jefe sigue a Nara con la mirada roja.
- **Escena 3D con Three.js** (modo por defecto): terreno pintado como textura del suelo, más de 8 000 instancias de vegetación, árboles, rocas y arbustos por bioma, santuario con cúpula y luz cálida, altares con cristal emisivo, monolitos con runas animadas, barrera de espinas, claro del jefe, luces, sombras, niebla atmosférica que cambia por bioma y clima.
- **Conmutador de gráficos 3D / 2D** en el título y en la pausa, o con `?render=2d` / `?render=3d` en la URL. Si WebGL no está disponible, cae automáticamente al modo 2D.
- **Calidad adaptativa**: si el equipo baja de rendimiento, reduce la resolución interna y desactiva las sombras.
- **Vista responsiva a pantalla completa (v0.2.1)**: se acabaron las barras negras en móvil. El lienzo ocupa toda la ventana, la resolución lógica se recalcula según el aspecto real (vertical, horizontal o escritorio), el HUD se recompone en vertical (minimapa compacto, contador y objetivo reubicados) y los controles táctiles son más grandes y visibles. La cámara 3D se aleja y la niebla se escala en vertical para conservar un ancho de mundo jugable; rotar el teléfono recalcula todo al vuelo.

| Orientación 3D | Orientación 2D |
| --- | --- |
| ![Orientaciones 3D](assets/orientacion_3d.jpg) | ![Orientaciones 2D](assets/orientacion_2d.jpg) |

| Exploración | Jefe final |
| --- | --- |
| ![Exploración](assets/gameplay.jpg) | ![Jefe](assets/boss.jpg) |

| Móvil vertical (3D) | Móvil vertical (2D) | Móvil horizontal |
| --- | --- | --- |
| ![Móvil 3D](assets/mobile_vertical.jpg) | ![Móvil 2D](assets/mobile_vertical_2d.jpg) | ![Móvil horizontal](assets/mobile_horizontal.jpg) |

## Historia

Hubo un tiempo en que el **Árbol de Aurora** ardía sobre Valdeluz sin consumirse y cada amanecer nacía de sus ramas. Después llegó el **Silencio**: las flores olvidaron su nombre, la niebla cubrió los caminos y el **Guardián de Musgo** —el último jardinero— apagó su corazón al intentar abrazar el Árbol. Eres **Nara**, la última portadora de la **Capa Roja**.

- Reúne las **16 Esquirlas de Aurora** (cada una es una hora que el Árbol guardó antes de apagarse).
- Enciende los **tres altares** (descanso, vida y caminos antiguos).
- Lee los **monolitos** y abre el **Códice** (`C`): 17 entradas sobre la Hora sin Aurora, los Custodios, el último jardinero y la Capa Roja.
- Cruza la **barrera de espinas** y enfrenta al Guardián en el claro del sureste: no vino a destruirte, vino a pedirte que le devuelvas el Árbol.
- Todo queda registrado en el guardado (esquirlas, altares, monolitos y entradas del Códice).

## Controles

| Entrada | Acción |
| --- | --- |
| `WASD` / flechas | Moverse |
| Ratón | Apuntar (Nara gira hacia el cursor) |
| `Espacio` / `J` / clic izquierdo | Atacar en arco (mantén pulsado para encadenar) |
| `Shift` / `K` | Esquivar (invulnerable un instante) |
| `E` / `Enter` | Interactuar: santuario, altares, monolitos, barrera |
| `Esc` / `P` | Pausa (incluye cambio de gráficos 3D/2D y Códice) |
| `C` | Códice de Valdeluz (también en título y pausa) |
| `M` | Silenciar / activar sonido |

En móvil aparecen un joystick y botones en pantalla (`ATACAR`, `ESQUIVA`, `E`).

## Características

- **Mundo abierto procedural** de 2880×2048 con cuatro biomas: Pradera de Valdeluz, Brezal Violeta, Pastizal Dorado y Bosque Nocturno.
- **Escena 3D** con Three.js r187 (incluido localmente en `vendor/three`, sin CDN): modelos low-poly articulados, instanciado masivo, sombras direccionales, luces puntuales, sprites aditivos y fog adaptativo por bioma.
- **Render 2D Canvas** completo como alternativa, con terreno y props prerenderizados y sprites direccionales dibujados por código.
- **Combate**: ataque en arco con números de daño, retroceso, hit-stop, esquiva con estela, vida, curación con bayas y altares.
- **Enemigos**: larvas de musgo y esporeros; **jefe de 3 fases** con golpe de área telegrafiado, anillos de esporas, invocaciones y enfurecimiento.
- **Ambiente**: niebla, lluvia y luciérnagas en el bosque nocturno, pétalos, polen, luces dinámicas y banner de región.
- **Guardado automático** en `localStorage` con botón *Continuar*.
- **Audio procedural** con WebAudio: música que cambia durante el jefe, viento y efectos sintetizados.
- **Responsive y táctil**, pausa, menú *Cómo jugar* y accesibilidad básica por teclado.

## Estructura del proyecto

```
corazon-de-musgo/
├── index.html          # Estructura, overlays e importmap de Three.js
├── css/style.css       # Estilos de la interfaz
├── js/
│   ├── main.js         # Bucle, entrada, cámara, render, HUD, guardado, modos 3D/2D
│   ├── render3d.js     # Escena 3D: terreno, props, personajes, jefe, luces, post-fx
│   ├── world.js        # Generación del mundo, biomas, sprites y terreno pintado
│   ├── entities.js     # Nara, larvas, esporeros y Guardián de Musgo (lógica + dibujo 2D)
│   ├── audio.js        # Música y efectos procedurales (WebAudio)
│   ├── story.js        # Textos, historia, pistas y controles
│   └── utils.js        # Ruido, RNG, matemáticas y utilidades de canvas
├── vendor/three/       # Three.js r187 + addons de postproceso (MIT)
├── videos/             # Cinemáticas MP4 (intro del juego y del jefe)
├── blender/            # Scripts reproducibles de las cinemáticas
│   ├── cinematics.py       # Escenas, modelos y animación por frame (EEVEE)
│   ├── post_cinematics.py  # Bloom, etalonaje, lluvia y rótulos
│   └── make_audio.py       # Bandas sonoras procedurales (numpy/WAV)
├── docs/               # Análisis de calidad y brechas
└── assets/             # Portada, capturas y fotogramas de las cinemáticas
```

No hay dependencias externas en tiempo de ejecución ni paso de build: son módulos ES que el navegador carga directamente (Three.js va incluido en `vendor/`).

## Ejecutar en local

Sirve la carpeta por HTTP (los módulos ES no funcionan con `file://`):

```powershell
# Python
python -m http.server 8765

# o Node
npx serve .
```

Abre `http://localhost:8765`. Para forzar un modo: `http://localhost:8765/?render=2d`.

## Regenerar las cinemáticas (Blender)

Requisitos: Blender 5.2 LTS, FFmpeg y el Python del proyecto (numpy + Pillow).

```powershell
# 1) frames 1280x720 a 24 fps (aprox. 7 min en total)
& "C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" --background --factory-startup --python blender\cinematics.py -- intro
& "C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" --background --factory-startup --python blender\cinematics.py -- nara
& "C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" --background --factory-startup --python blender\cinematics.py -- boss
# 2) audio procedural
.venv\Scripts\python.exe blender\make_audio.py
# 3) postproceso (bloom, color, rayos, lluvia, letterbox y rótulos)
.venv\Scripts\python.exe blender\post_cinematics.py intro
.venv\Scripts\python.exe blender\post_cinematics.py nara
.venv\Scripts\python.exe blender\post_cinematics.py boss
# 4) montaje MP4 con audio
ffmpeg -y -framerate 24 -i blender_frames\intro_post\%04d.jpg -i blender_frames\intro_audio.wav -c:v libx264 -crf 22 -pix_fmt yuv420p -c:a aac -b:a 160k -shortest -movflags +faststart videos\intro_juego.mp4
ffmpeg -y -framerate 24 -i blender_frames\nara_post\%04d.jpg -i blender_frames\nara_audio.wav -c:v libx264 -crf 22 -pix_fmt yuv420p -c:a aac -b:a 160k -shortest -movflags +faststart videos\intro_nara.mp4
ffmpeg -y -framerate 24 -i blender_frames\boss_post\%04d.jpg -i blender_frames\boss_audio.wav -c:v libx264 -crf 22 -pix_fmt yuv420p -c:a aac -b:a 160k -shortest -movflags +faststart videos\intro_jefe.mp4
```

`blender_frames/` es caché de trabajo y no se sube al repositorio ni a Vercel.

## Desplegar en Vercel

Es un sitio estático, sin build ni variables de entorno:

```powershell
npx vercel deploy --prod
```

## Pruebas realizadas

- **Flujo completo 3D** con Playwright + Chrome: nueva partida, movimiento/ataque/esquiva, pausa y conmutación 3D↔2D, 16 esquirlas, barrera, altar, monolito, muerte y reaparición, intro del jefe, combate con telegraph y anillos, derrota, final, seguir explorando, recarga y *Continuar*. Sin errores de página ni de consola.
- **Flujo completo 2D** con las mismas comprobaciones.
- **Prueba táctil móvil** (844×390, `hasTouch`): joystick y botón de ataque funcionan; también sin errores.
- **Prueba responsiva** (412×915 vertical táctil): el lienzo llena la pantalla (412×915 lógicos), HUD y botones legibles; joystick mueve a Nara; al rotar a 915×412 se recalcula a 1077×485 sin errores; escritorio 1280×720 sigue en 960×540. Probado en 3D y 2D.
- **Orientación verificada**: giro (yaw) 0°, ±90° y 180° según la dirección, con capturas de frente, espalda y perfiles.
- **Cinemáticas**: reproducción real del MP4 dentro del juego (1280×720, con sonido), final natural de la intro → panel de prólogo, cinemática del jefe → salto con E → diálogo → combate. Sin errores.
- **v0.4**: Códice (4/17 iniciales, 17 entradas, desbloqueo al leer monolito), galería Cine (3 cartas, reproducción de `intro_nara.mp4` y vuelta a la galería), intro → Nara → prólogo con salto directo, flujo 3D completo con 4 páginas de diálogo del jefe, 2D y móvil; 0 errores.

> Nota honesta sobre rendimiento: las pruebas automatizadas corren con WebGL por software (sin GPU), donde los fps no son representativos. Falta medir en GPU real y en móvil físico; por eso existe la degradación automática de calidad.

## Análisis de calidad

El informe [docs/analisis_calidad_deepseek_1214.md](docs/analisis_calidad_deepseek_1214.md) analiza la publicación de DeepSeek-V4.1-Flash-1214, las cuatro demos oficiales y el listón de calidad que representan, evalúa el juego antes y después de esta iteración, y detalla qué falta para alcanzar ese nivel (personajes GLB con esqueleto y animaciones, postproceso, shaders de viento/agua, más contenido, audio adaptativo, rendimiento medido y CI).

## Notas de diseño

- El prototipo se inspira en el análisis de un reel de Facebook («AI is horrible at game design | Art or Slop?») que mostraba un devlog con una protagonista de capa roja, campos de flores violetas, pastizales dorados y un jefe cubierto de musgo con ojos rojos.
- La historia, los nombres, los personajes, el arte y la música son originales. No se usa ningún asset del video original.
- *EARLY DEVELOPMENT* es un guiño al tono de devlog del video.

## Créditos y licencia

Código bajo licencia [MIT](LICENSE). Hecho con HTML5 Canvas, WebAudio y [Three.js](https://threejs.org/) r187 (MIT, incluido en `vendor/three`).

Proyecto de **jlaguna553** — https://github.com/jlaguna553/corazon-de-musgo
