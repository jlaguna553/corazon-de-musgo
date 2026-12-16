# Corazón de Musgo v0.4 — Horizonte Elden Ring, Códice de Valdeluz y game feel

## Resumen

La v0.4 lleva el juego hacia la grandiosidad de **Elden Ring** (árbol colosal, luz dorada, ruinas y mito fragmentario), da a los personajes una **intro propia e impresionante** (Nara), amplía la mitología con un **Códice de 17 entradas** desbloqueables y pule el **game feel** para que mover, atacar, esquivar y leer el mundo se sienta suave y conectado en todo momento.

## 1. Arte: el horizonte de Valdeluz

- **Cielo procedural**: esfera con shader propio (degradado por bioma, banda de resplandor dorado en el horizonte, estrellas tenues en lo alto) que sigue a la cámara y se tiñe con la atmósfera local.
- **Árbol de Aurora (3D)**: árbol monumental en el Pastizal Dorado (2045, 340): raíces, tronco en tres tramos, seis ramas, copa de 34 masas doradas con sombreado toon + halo de luz y 170 motas de hojas; luz puntual cálida; colisión en el tronco. Escalado para la cámara cenital (copa baja y ancha) de modo que preside el bioma al acercarse.
- **Ruinas monumentales**: 4 arcos rotos (dos pilares, dintel, sillares caídos, musgo) y 3 obeliscos con runa teal, gema flotante y luz; contornos de tinta y colisión en pilares/obeliscos.
- **Atmósfera**: 150 motas doradas flotando alrededor de la cámara (opacidad según bioma), halo del árbol pulsante, estela luminosa de la esquiva en 3D (10 sprites), todo sumado al bloom/etalonaje ya existente.

## 2. Cinemáticas (Blender 5.2) — ahora tres

| Archivo | Duración | Contenido |
| --- | --- | --- |
| `videos/intro_juego.mp4` | 10,5 s | Prólogo del mundo: el santuario, la niebla, Nara caminando; el Árbol de Aurora asoma sobre el bosque; nuevos rótulos («El Árbol de Aurora ha enmudecido…», «Eres Nara…», «Reúne las 16 Esquirlas…») y tagline «La luz no se recupera. Se enciende.». |
| `videos/intro_nara.mp4` | 6,0 s | **Introducción de personaje**: Nara camina hasta un mirador de roca mientras el Árbol de Aurora llena el cielo; rayos de luz volumétricos, hojas doradas, esquirlas, cartela «NARA — La llama que recuerda el alba» y dedicatoria «Valdeluz la recuerda». Banda sonora épica propia (pads D–Bm–G, coro, tambores suaves, campanillas). |
| `videos/intro_jefe.mp4` | 6,5 s | Claro nocturno con lluvia; se encienden los ojos rojos, el Guardián se incorpora, alza los brazos y golpea; la copa dorada del Árbol asoma tras el bosque negro; título y subtítulo. |

- Las tres tienen **letterbox** (barras de cine), bloom, etalonaje, viñeta y grano. La de Nara añade rayos de luz radiales; la del jefe, lluvia.
- **Flujo en el juego**: al pulsar *Nueva partida* se encadena `intro_juego` → `intro_nara` → prólogo. El botón **Saltar** (o E/Esc/Enter/Espacio/clic) salta la cinemática actual; si se salta la primera, va directo al prólogo. Al entrar por primera vez en el claro del Guardián suena `intro_jefe` y después el diálogo de 4 páginas y el combate. `?skipcinema=1` omite todo.
- **Galería Cine** en el título: tres tarjetas para rever cualquier cinemática (fuerza la reproducción aunque `skipcinema=1`).
- Scripts reproducibles en `blender/cinematics.py` (escenas `intro`, `nara`, `boss`), `post_cinematics.py`, `make_audio.py`.

## 3. Lore y Códice de Valdeluz

- **Historia reescrita** con tono de crónica antigua: el Árbol de Aurora y las dieciséis horas de luz; el Silencio; el Guardián como último jardinero que abrazó el Árbol hasta apagar su corazón; la Capa Roja tejida por las Jardineras; la Hora sin Aurora; los tres Altares como mesas de descanso.
- **17 entradas del Códice** en cuatro categorías (Génesis, Personajes, Lugares, Juramentos):
  - Iniciales (4): El Árbol de Aurora, Nara de la Capa Roja, La Capa Roja, Las Dieciséis Esquirlas.
  - Esquirlas (2): El Silencio (4), La Hora sin Aurora (8).
  - Monolitos (6): Los Custodios y Pradera de Valdeluz (monolito I); El último jardinero y Brezal Violeta (II); Pastizal Dorado (III); Bosque Nocturno y Juramento de la Capa Roja (IV).
  - Altares, jefe y final (5): Los Tres Altares; Brasas rojas, no furia y El corazón de musgo (jefe); El Amanecer (final).
- **Desbloqueo y guardado**: las entradas recuperadas y las regiones visitadas se guardan en la partida. Al desbloquear una entrada en juego suena un campanilleo y aparece «✦ Códice: «título»».
- **Códice UI**: botón en el título, en pausa y tecla `C` (también pausa la partida). Pestañas por categoría, contador de progreso, lista de entradas bloqueadas como «— por descubrir —» con pista de cómo conseguirlas y lectura en panel tipográfico.
- **Susurros de Valdeluz**: al entrar por primera vez en cada bioma se muestra un eco de su historia; las frases de Esquirla, el diálogo del jefe (4 páginas) y el final se reescribieron.

## 4. Game feel: suavidad y conexión

- **Movimiento**: velocidad con aceleración y frenado exponenciales (inercia), fases de caminar ligadas a la velocidad real, polvo y **pasos con sonido por bioma**.
- **Respuesta**: búferes de **ataque** (0,18 s) y **esquiva** (0,16 s) para pulsar un poco antes; la esquiva concede 0,26 s de invulnerabilidad y deja estela; atacar da un breve impulso hacia delante.
- **Combate**: **combo de 3 golpes** (18, 18, 25 con arco y alcance mayores, más chispas, anillo y sonido grave); **asistencia de apuntado** hacia enemigos dentro del arco (más fuerte sin ratón reciente o en táctil); hit-stop de impacto (0,04–0,062 s); chispas y anillos.
- **Cámara**: adelanto suave hacia la velocidad y la mirada/apuntado, mayor seguimiento al correr y durante la esquiva.
- **Vida y tensión**: viñeta roja y **latido** (audio + pulso visual) con vida baja; primera vez con vida baja muestra un consejo; capa de percusión/nota grave en la música cuando hay enemigos cerca o jefe; campanilleo al desbloquear Códice; golpe grave en el finisher.
- **Interacción**: rangos más generosos (santuario 112, altares 94, monolitos 84, barrera 100), aviso contextual de Códice tras el primer descanso, susurros de región con retardo para no pisar el banner.

## 5. Pruebas

- Flujo 3D completo (esquirlas, altar, monolito, muerte/renacimiento, jefe de 4 páginas, final, guardar/continuar): OK, 0 errores.
- Flujo 2D y móvil vertical/horizontal: OK, 0 errores.
- Cinemáticas: galería reproduce `intro_nara.mp4` y vuelve a la galería; saltar intro lleva directo al prólogo; cinemática del jefe → salto con E → diálogo de 4 páginas → combate; desbloqueo de lore del jefe verificado.
- Códice: 4/17 iniciales, 17 entradas, lista de bloqueadas, desbloqueo al leer monolito (6/17), apertura desde partida con pausa y vuelta.
- Árbol de Aurora y ruinas visibles en el Pastizal; sin errores de consola.
- Nota: los FPS se han medido solo con rasterizado software; falta validación en GPU física.

## 6. Archivos principales

- `js/story.js` (reescrito: lore, 17 entradas, susurros, cinemáticas).
- `js/main.js` (Códice, cine, flujo de cinemáticas, búsqueda de objetivo, retroalimentación, cámara, guardado).
- `js/entities.js` (jugador: inercia, búferes, combo, asistencia, pasos, daño).
- `js/audio.js` (footstep, heartbeat, chime, heavy, setTension y capa de tensión).
- `js/render3d.js` (cielo shader, Árbol de Aurora, ruinas, motas, estelas 3D).
- `index.html`, `css/style.css` (Códice, galería Cine, botones y paneles).
- `blender/cinematics.py`, `post_cinematics.py`, `make_audio.py` + `videos/intro_nara.mp4` y versiones actualizadas de `intro_juego.mp4` / `intro_jefe.mp4`.
- `assets/` (cinema_nara, cinema_nara_scene, codex, cine_gallery, portada y gameplay actualizados).
- `docs/cambios_v0.4_eldenring_lore_gamefeel.md`.

## 7. Siguientes pasos sugeridos

1. Cinemática de victoria/derrota y una presentación para cada Altar o para el Guardián redimido.
2. Voces/locución opcional o coro procedural más rico; variar la música por bioma.
3. Guardar capturas de la galería Cine por cinemática y añadir ajuste de volumen.
4. Modelos GLB con esqueleto para Nara y el jefe con animaciones horneadas en Blender.
