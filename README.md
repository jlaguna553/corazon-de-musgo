# Corazón de Musgo — Crónicas de la Capa Roja

Un **action-adventure web** jugable en el navegador, pintado con código: exploración cenital, combate en arco, esquiva, biomas pictóricos, clima dinámico y un jefe final con ojos rojos. Todo el arte, la música y los textos son **procedurales y originales**: no usa assets externos ni imágenes del video que lo inspiró.

![Portada de Corazón de Musgo](assets/cover.jpg)

**Demo en Vercel:** https://corazon-de-musgo.vercel.app

## Historia

Valdeluz se apaga. Desde que despertó el **Guardián de Musgo**, la niebla cubre los senderos y las flores han perdido su luz. Eres **Nara**, la última exploradora de la **Capa Roja**.

- Reúne las **16 Esquirlas de Aurora** repartidas por los cuatro biomas.
- Enciende los **altares** (sirven de punto de control y curan al descansar).
- Lee los **monolitos** para descubrir qué le pasó al Guardián.
- Cruza la **barrera de espinas** y enfrenta al Guardián en el claro del sureste.

## Capturas

| Exploración | Jefe final |
| --- | --- |
| ![Exploración](assets/gameplay.jpg) | ![Jefe](assets/boss.jpg) |

## Controles

| Entrada | Acción |
| --- | --- |
| `WASD` / flechas | Moverse |
| `Espacio` / `J` / clic izquierdo | Atacar en arco (mantén pulsado para encadenar) |
| `Shift` / `K` | Esquivar (invulnerable un instante) |
| `E` / `Enter` | Interactuar: santuario, altares, monolitos, barrera |
| `Esc` / `P` | Pausa |
| `M` | Silenciar / activar sonido |

En móvil aparecen un joystick y botones en pantalla (`ATACAR`, `ESQUIVA`, `E`).

## Características

- **Mundo abierto procedural** de 2880×2048 px con cuatro biomas: Pradera de Valdeluz, Brezal Violeta, Pastizal Dorado y Bosque Nocturno.
- **Arte 100% Canvas 2D**: terreno y props prerenderizados en tiempo de carga (pinceladas, matas, flores, árboles, ruinas, altares), personajes dibujados por frame.
- **Combate**: ataque en arco con números de daño, retroceso, hit-stop, esquivar con estela, corazones/vida, curación con bayas y altares.
- **Enemigos**: larvas de musgo que persiguen y esporeros que disparan.
- **Jefe en 3 fases**: golpe de área telegrafiado, anillos de esporas, invocaciones y enfurecimiento.
- **Clima y ambiente**: niebla, lluvia y luciérnagas en el bosque nocturno, pétalos, polen, luz dinámica alrededor de la jugadora y las esquirla, banner de región.
- **Guardado automático** en `localStorage` (esquirlas, altares, monolitos, jefe, checkpoint, estadísticas) con botón *Continuar*.
- **Audio procedural** con WebAudio: música ambiente que cambia durante el jefe, viento y efectos de sonido sintetizados.
- **Accesible y responsive**: canvas 960×540 escalado a cualquier pantalla, controles táctiles, pausa y menú *Cómo jugar*.

## Estructura del proyecto

```
corazon-de-musgo/
├── index.html          # Estructura y overlays (título, prólogo, diálogos, pausa, final)
├── css/style.css       # Estilos de la interfaz
├── js/
│   ├── main.js         # Bucle de juego, entrada, cámara, render, HUD, guardado
│   ├── world.js        # Generación del mundo, biomas, sprites y terreno pintado
│   ├── entities.js     # Nara, larvas de musgo, esporeros y Guardián de Musgo
│   ├── audio.js        # Música y efectos procedurales (WebAudio)
│   ├── story.js        # Textos, historia, pistas y controles
│   └── utils.js        # Ruido, RNG, matemáticas y utilidades de canvas
└── assets/             # Portada y capturas para el README
```

No hay dependencias ni paso de build: son módulos ES estándar que el navegador carga directamente.

## Ejecutar en local

Necesitas servir la carpeta por HTTP (los módulos ES no funcionan con `file://`):

```powershell
# Python
python -m http.server 8765

# o Node
npx serve .
```

Abre `http://localhost:8765`.

## Desplegar en Vercel

Al ser un sitio estático, basta con:

```powershell
npx vercel deploy --prod
```

No requiere variables de entorno ni build.

## Notas de diseño

- El prototipo se inspira en el análisis de un reel de Facebook («AI is horrible at game design | Art or Slop?») que mostraba un devlog de un juego con una protagonista de capa roja, campos de flores violetas, pastizales dorados y un jefe cubierto de musgo con ojos rojos.
- La historia, el nombre de los biomas, los personajes, el arte y la música son originales de este proyecto.
- El marcador *EARLY DEVELOPMENT* es un guiño al tono de devlog del video original.

## Créditos y licencia

Hecho con cariño y HTML5 Canvas, sin frameworks. Código bajo licencia [MIT](LICENSE).

Proyecto de **jlaguna553** — https://github.com/jlaguna553/corazon-de-musgo
