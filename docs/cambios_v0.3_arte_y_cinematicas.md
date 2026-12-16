# Corazón de Musgo v0.3 — Nueva dirección artística, jefe animado y cinemáticas Blender

## Resumen

Esta iteración sube el acabado visual del juego tomando como referencia el arte de juegos indie como **Hollow Knight** (siluetas oscuras, contornos de tinta, atmósfera nocturna, criaturas de musgo y antorchas) y **Hades** (color saturado, sombreado estilizado por bandas, criaturas rocosas con núcleos y ojos brillantes, tipografía dorada). Además se añaden **dos cinemáticas creadas con Blender 5.2** y se integran en la partida.

## 1. Nuevo render y dirección de arte (WebGL / Three.js)

- **Contornos de tinta**: copia en caras traseras (`BackSide`) ligeramente dilatada sobre árboles, rocas, arbustos, Nara, larvas, esporeros y jefe. Aporta la silueta gráfica de ilustración.
- **Materiales toon** (`MeshToonMaterial` con textura de 4 bandas) para personajes, enemigos y jefe; iluminación más contrastada.
- **Postproceso real**: `EffectComposer` → `RenderPass` → `UnrealBloomPass` (fuerza 0.34, umbral 0.72) → `OutputPass` (tonemapping ACES) → pase de etalonaje (saturación, contraste y viñeta adaptativos según bioma) → `FXAAShader`. Todo vendorizado en `vendor/three/addons/` (sin CDN).
- **Ajustes ambientales**: el bloom hace brillar esquirlas, altares, santuario, ojos del jefe y flores; en el Bosque Nocturno el pase de color aumenta saturación y viñeta.
- **UI**: logotipo con degradado dorado, paneles con filo ornamental superior/inferior, botones con brillo dorado y nueva pantalla de cinemática con botón *Saltar*.

## 2. Modelos pulidos

### Nara (protagonista)
- Capucha roja con punta, pelo con flequillo y coleta, rostro con ojos, brillos, cejas, nariz y boca.
- Capa en dos capas (manto corto + capa larga de medio cono), cintas al viento animadas, hombreras con broche dorado, tabardo con emblema, cinturón, botas con refuerzo y guanteletes.
- Espada rediseñada: hoja con contorno, **runa luminosa** que brilla con el bloom, guarda dorada con gema roja, empuñadura y pomo.
- Animaciones: caminar con balanceo, ataque con arco y estela, esquiva con inclinación, idle con respiración, vaivén de capa, cintas y tabardo.

### Larva de musgo
- Cuerpo facetado con lomo de musgo, cresta de 5 espinas, 4 patas articuladas, ojos y pupilas, colmillos, antenas con punta luminosa. Colores por bioma. Contorno.

### Esporero
- Tallo con espinas, hojas dobles, bulbo con sépalos radiales, boca y núcleo luminoso que crece al cargar; glow pulsante. Contorno.

### Guardián de Musgo (jefe)
- Cuerpo de **roca facetada** en tonos pizarra/verde con placas, hombros, fragmentos y costillas de piedra.
- Musgo oscuro en la parte alta/trasera, flores y setas luminosas, **astas ramificadas** (6 ramas con brotes de color), ceja rocosa, cuencas oscuras y **ojos rojos** con halo, **núcleo turquesa octaédrico** en el pecho con luz propia, brazos piedra con garras y runa roja, enredaderas colgantes.
- Contorno y sombreado toon sobre la geometría fusionada.

## 3. Animaciones del jefe

- **Idle**: respiración (sube/baja), vaivén de brazos y pulso de ojos/núcleo/flores.
- **Anticipación del golpe**: se yergue, alza ambos brazos por encima de la cabeza, inclina el cuerpo atrás, los ojos y el núcleo se intensifican; el anillo de aviso en el suelo crece.
- **Golpe**: caída seca con aplastamiento, brazos al frente, polvo y sacudida de cámara.
- **Recuperación**: se incorpora lentamente.
- **Cambio de fase (rugido)**: abre los brazos, eleva el cuerpo, tiembla, los ojos cambian a naranja incandescente y el pecho pulsa.
- **Daño**: squash breve al recibir impactos.
- **Muerte**: se desvanece girando y hundiéndose mientras se apagan luces y núcleo.
- Giro limitado a ±0.8 rad para mantener los ojos legibles desde la cámara cenital.

## 4. Escenario

- Santuario: aguja, emblema octaédrico dorado flotante con halo, estandartes, anillo de runas pulsante.
- Altares: orbes que orbitan el cristal cuando están encendidos.
- Monolitos: runas flotantes que giran sobre cada piedra.
- Árboles, rocas y arbustos: contornos + paleta por bioma.

## 5. Cinemáticas Blender (videos/)

| Archivo | Duración | Resolución | Contenido | Audio |
| --- | --- | --- | --- | --- |
| `videos/intro_juego.mp4` | 10,5 s | 1280×720 · 24 fps | Travelling hacia el santuario entre luciérnagas y esquirlas; Nara camina con su capa roja; rótulos: «Valdeluz se apaga», «Eres Nara», «Reúne las 16 Esquirlas de Aurora» y tarjeta de título. | Pad Dm–Bb–F–C, bajo, viento, campanillas y subida final (numpy). |
| `videos/intro_jefe.mp4` | 6,5 s | 1280×720 · 24 fps | Claro nocturno con lluvia y círculo de runas; se encienden los ojos rojos, el Guardián se incorpora, alza los brazos y golpea; Nara lo enfrenta; título «El Guardián de Musgo». | Drone grave, brown noise, riser, dos impactos, rugido y coro oscuro. |

- **Producción**: `blender/cinematics.py` construye toda la escena y los modelos por código (mallas con bmesh, tubos NURBS, materiales procedurales con ruido, luces y cámara) y renderiza frame a frame con EEVEE (view transform Standard). No usa keyframes de Blender: anima por Python para máxima compatibilidad.
- **Postproceso**: `blender/post_cinematics.py` aplica bloom (dos radios), etalonaje, viñeta, grano, lluvia, degradados y rótulos con Georgia (glifos y resplandores dibujados con PIL).
- **Integración**: la intro se lanza al pulsar *Nueva partida* y la del jefe al entrar por primera vez en el claro. Botón *Saltar ▸*, clic o teclas E/Esc/Enter/Espacio; `?skipcinema=1` las desactiva. En el jefe, tras la cinemática se mantiene el diálogo original y comienza el combate.

## 6. Pruebas realizadas

- Flujo completo 3D con Playwright: esquirlas, altar, monolito, muerte/renacimiento, jefe (fases, telegraph, anillos), final, guardar/continuar. 0 errores.
- Flujo completo 2D y prueba móvil vertical/horizontal con `skipcinema=1`: 0 errores.
- Cinemáticas: reproducción real en el navegador (1280×720, sonido), final natural de la intro → panel de prólogo; cinemática del jefe → salto con E → diálogo → combate. 0 errores.
- Nota: los fps se midieron solo con rasterizado por software; falta validación en GPU física.

## 7. Archivos nuevos / modificados

- `js/render3d.js` — composer, materiales toon, contornos, modelos y animaciones.
- `js/main.js` — flujo de cinemáticas y pantalla cinema.
- `index.html`, `css/style.css` — overlay de cine, estilos e importmap.
- `vendor/three/addons/` — postproceso y FXAA de Three.js r187.
- `videos/intro_juego.mp4`, `videos/intro_jefe.mp4`.
- `blender/cinematics.py`, `blender/post_cinematics.py`, `blender/make_audio.py`.
- `assets/cinema_intro.jpg`, `assets/cinema_boss.jpg`, `assets/cinema_boss_scene.jpg` y capturas actualizadas.
- `README.md`, `docs/cambios_v0.3_arte_y_cinematicas.md`, `.vercelignore`.

## 8. Siguientes pasos sugeridos

1. Sustituir los modelos por GLB con esqueleto y animaciones capturadas en Blender (mezcla con `AnimationMixer`).
2. Añadir HDRI/IBL, SSAO y sombras en cascada; shader de viento para la hierba y agua animada.
3. Más tipos de enemigo y cinemáticas de victoria/derrota generadas con el mismo pipeline.
