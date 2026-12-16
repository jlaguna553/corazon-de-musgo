# Corazón de Musgo v0.5 — Dirección 2D, Emma, mundo ampliado y jefe estilo It Takes Two

## Resumen

La v0.5 convierte el **arte 2D** en el camino oficial (modo por defecto y cinemáticas 2D), renombra a la protagonista a **Emma**, reescribe la historia como un cuento pintado con cuatro páginas, casi duplica el tamaño del mundo, añade 8 faroles como objetivos nuevos, arregla y amplía el mapa (minimapa con todos los objetivos + Mapa de Valdeluz), y rediseña al **Guardián de Musgo** como un jefe de tres fases con mecánicas de escenario inspiradas en *It Takes Two*.

## 1. 2D como dirección principal

- `renderMode` por defecto es `'2d'`; `?render=3d` o el botón de gráficos siguen disponibles como modo experimental (probado sin errores).
- Las animaciones de personajes, mobs, jefe y escenario se mantienen en Canvas 2D; se añadieron el jefe por fases, los braseros/semillas/grietas/espinas, el farol y su luz.
- El HUD se adapta: minimapa 216×154 en escritorio y 142×101 en vertical; en vertical se oculta el pie del minimapa y el objetivo usa texto corto para no chocar.

## 2. Historia nueva y Emma

- **Premisa «El Jardín Pintado»**: Valdeluz es un cuento que se pinta solo; el Silencio borra sus colores; Emma es la última portadora de la Capa Roja.
- **Cuatro páginas**: Pradera de Valdeluz *El Jardín que Recuerda*, Brezal Violeta *El Campanario Dormido*, Pastizal Dorado *El Trigo que Mira al Sol*, Bosque Nocturno *La Noche que Cuida*.
- **Códice de 22 entradas** (6 iniciales): se añadieron El Jardín Pintado, Las Cuatro Páginas, Los Ocho Faroles, La Bendición de los Ocho y La Danza del Corazón; todas las referencias a Nara pasan a Emma (con migración del guardado antiguo).
- Monolitos reescritos (incluyen la pista de las semillas y los braseros), diálogo del jefe de 5 páginas que enseña la mecánica, final reescrito y frases de Esquirlas/regiones actualizadas.

## 3. Mundo ampliado (×1,375 por eje)

- Tamaño **3960×2816** (~1,89× superficie). Se escalaron proporcionalmente santuario, claro del jefe (radio 276), barrera, estanque, altares, monolitos, caminos, anillo de piedras y spawns; se aumentaron props (340 árboles, 185 rocas, 320 arbustos, 225 hongos) y criaturas (6 larvas + 3 esporeros por región; 9 larvas en la Página IV).
- **8 Faroles de Aurora** (2 por región) con sprites apagado/encendido: interactuar con `E` los enciende, da +4 vida máxima y cura 10; los 8 dan la Bendición de los Ocho (+24 vida máxima extra) y entradas de Códice. Se guardan y se muestran en minimapa y mapa.

## 4. Minimapa y Mapa de Valdeluz

- **Minimapa**: muestra el mundo completo y todos los objetivos (esquirlas sin recoger, altares, monolitos, faroles, barrera, jefe, santuario, Emma y rectángulo de cámara) con iconos diferenciados.
- **Mapa completo** (`Tab`, botón en pausa o tocando el minimapa): panel de 1180 px con carta pintada (base 640×455), nombres de región, círculo del jefe, leyenda de 12 símbolos, progreso global (Esquirlas, Altares, Monolitos, Faroles) y checklist por región (Esquirlas x/4, Altar, Monolito, Faroles x/2, Guardián). Responsive en móvil.

## 5. Jefe final: «La Danza del Corazón»

- **Bucle**: los golpes de tierra (y la embestida, y los bulbos en fase 3) hacen brotar **Semillas de Aurora** → Emma recoge una (máx. 1) → `E` en un **brasero de raíz** (3 en el claro) → con 3 encendidos, la coraza se quema, el jefe cae aturdido 9,5 s con el **núcleo expuesto** (daño ×1,5; curación en el centro) → si no muere, los braseros se apagan y recupera la coraza.
- **Fases por vida (66 % / 33 %)**:
  - **I El Jardín que Escucha**: persecución lenta, golpe de tierra (radio 104, telegrafía 0,98 s), abanico de 3 esporas. Una semilla por golpe.
  - **II La Danza de las Raíces**: embestida con línea de aviso y círculo de destino (deja espinas que erupcionan a 0,62 s, radio 64, y suelta semilla al final), anillo de 10 esporas, 1–2 larvas, abanico de 4 esporas.
  - **III El Corazón Desbocado**: doble golpe encadenado, espiral de esporas de dos brazos (1,55 s cada 5,4 s), anillo de 14, 2 bulbos dorados que sueltan semilla al morir, abanico de 5 esporas, embestida rápida.
- **Daño mientras tiene coraza**: ×0,35 (permite vencer sin usar la mecánica, sin bloquear). **Aturdido/núcleo**: ×1,5.
- **HUD**: nombre, subtítulo con fase/estado y cuenta atrás del núcleo, barra con marcas al 33 % y 66 %, 3 pips de braseros, «Semilla en mano»; objetivo dinámico en pantalla y en la barra superior.
- **Arte 2D**: placas de musgo que se rompen, núcleo con dos halos y latido, ojos cerrados en arco al aturdirse, aura naranja/roja por fase, grietas persistentes, telegrafía de embestida, espinas, braseros con llama de tres capas y semillas con hojas.

## 6. Cinemáticas 2D (`blender/cinematics2d.py`)

- Motor de animación por capas con PIL/numpy: cielos con degradado y estrellas, colinas, **Árbol de Aurora** pintado en capas, pradera con flores y hierba con vaivén, **Emma cutout** con capa al viento, **Guardián** con coraza, núcleo, astas y hongos, lluvia, partículas, rayos de luz, letterbox, grano, viñeta, bandas de texto y títulos con Georgia.
- `intro_juego.mp4` (10,54 s, 253 frames), `intro_emma.mp4` (6,04 s, 145 frames), `intro_jefe.mp4` (6,54 s, 157 frames); audio procedural reutilizado (`intro_audio`, `nara_audio`, `boss_audio`).
- Se eliminó `videos/intro_nara.mp4`; `intro_emma.mp4` ocupa su lugar en STORY, galería Cine y flujo (intro del mundo → Emma → prólogo).
- Estilo alineado con el juego 2D: paletas crepusculares/noche, contornos de tinta, dorados del Árbol, rojo de la Capa.

## 7. Pruebas

- `test_v05.mjs`: 2D por defecto, mundo 3960×2816, 16 esquirlas/8 faroles/3 altares/4 monolitos, farol (+4 vida), mapa, jefe completo con mecánica, transición a fase 2, embestida, guardar/continuar.
- `test_v05b.mjs`: layout del mapa (1180 px, botón visible), galería Cine con `intro_emma.mp4`, salto directo de la intro al prólogo.
- `test_flow_v05.mjs`: flujo completo (esquirla, altar, monolito, 8 faroles→148 vida, muerte/renacer, jefe en 3 fases y final, mapa completo, guardar/continuar).
- `test_v05_mobile.mjs`: móvil 412×915 táctil (tocar minimapa → Mapa → pausa → Códice) y humo del modo 3D opcional.
- Todos sin errores de página ni consola.

## 8. Pendiente / siguiente sprint

Ver `docs/diseno_niveles_personajes_mobs_jefes_v0.5.md` §9: implementar los 3 jefes regionales planeados y sus mecánicas de escenario (campanas, espejos, molinos), 6–8 mobs nuevos con animaciones propias, cuarta cinemática de victoria, música por página y validación de FPS en GPU física.
