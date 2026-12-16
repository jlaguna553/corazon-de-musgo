# Análisis de calidad: Corazón de Musgo frente al listón de DeepSeek-V4.1-Flash-1214

**Fecha:** 15 de diciembre de 2026
**Referencia:** https://api-docs.deepseek.com/news/news261214/
**Proyecto evaluado:** Corazón de Musgo — Crónicas de la Capa Roja (https://github.com/jlaguna553/corazon-de-musgo)
**Demo:** https://corazon-de-musgo.vercel.app

---

## 1. Qué anuncia la publicación

La nota presenta **DeepSeek-V4.1-Flash-1214: More Autonomy, Less Effort**. Los puntos clave:

- Mejoras en capacidades **agénticas** y menor tiempo por tarea mediante llamadas paralelas a herramientas.
- **Computer Use Agent**: lee la pantalla y opera el equipo para completar tareas complejas de largo horizonte.
- **Vibe coding**: «con un prompt mínimo y unas pocas referencias, ahora puede recrear escenas complejas y dinámicas de videos en 3D».
- Refuerzo de capacidades para su propio entrenamiento (kernels, infraestructura, diagnóstico).
- Modelo abierto en Hugging Face y ModelScope; en benchmarks compite con modelos open-source varias veces mayores, aún por detrás de los propietarios líderes.

La página incluye cuatro videos demo que descargué y muestreo para calibrar el listón real:

| Demo | Duración | Resolución | FPS | Qué muestra |
| --- | --- | --- | --- | --- |
| 1 | 64,7 s | 1066×720 | 30 | Un agente usa **Blender** de forma autónoma para construir y editar una habitación isométrica 3D desde referencias, y termina exportando un póster editorial («room for life»). |
| 2 | 37,8 s | 1776×1080 | 30 | Un agente de **computer use** investiga compras en un navegador: pestañas, comparativas, fichas de producto, búsqueda y síntesis. |
| 3 | 9,8 s | 1374×720 | 60 | Experiencia web 3D tipo agencia: **The Sovereign Pelican**, con render metálico/cinematográfico, scroll narrativo, contadores, slider, tipografía editorial y UI oscura/dorada. |
| 4 | 9,9 s | 1920×1080 | 30 | Render 3D de una **mano robótica resolviendo un cubo de Rubik**: materiales, física, iluminación de estudio. |

**Lectura:** la publicación no enseña «juegos» como tales, pero sus demos definen el listón al que se refiere el propietario: **3D real, animación y materiales creíbles, iluminación cinematográfica, interfaces de nivel agencia y agentes que operan herramientas profesionales de principio a fin**.

---

## 2. Qué significa «juegos de esa calidad» (rúbrica)

Para comparar de forma útil traduje ese listón a una rúbrica de videojuegos web de nivel profesional. Cada dimensión se puntúa de 0 a 10; 9–10 corresponde a una demo de escaparate tipo agencia o a un juego indie publicado.

| Dimensión | Qué exige el nivel 9–10 |
| --- | --- |
| Dirección de arte | Paleta, iluminación y composición coherentes en todo el juego; identidad visual reconocible. |
| 3D / entorno | Malla y texturas cuidadas, PBR, oclusión, profundidad, cámara con intención. |
| Personajes y animación | Modelos con esqueleto, animaciones de calidad (idle, correr, atacar, recibir daño, morir), transiciones y orientación correcta en 360°. |
| Combate / game feel | Impacto, cancelación, hit-stop, variedad de ataques y enemigos, curva de dificultad. |
| Mundo y contenido | 30–60+ minutos con exploración real, secretos, misiones y variedad; no solo una demo de 10 minutos. |
| Audio | Música adaptativa, ambiente y SFX con mezcla, variación y respuesta al contexto. |
| UI / UX | Tipografía propia, iconografía, tutorial, accesibilidad, guardado fiable, mandos/táctil. |
| Rendimiento | 60 fps estables en GPU real y móvil; presupuesto de draw calls y memoria; carga rápida. |
| QA y automatización | Pruebas automatizadas de flujo completo, CI, medición objetiva, gestión de errores. |
| Distribución | Despliegue continuo, dominio, analítica, README y presentación de nivel producto. |

---

## 3. Evaluación de Corazón de Musgo

### 3.1 Antes de esta iteración (v0.1 — Canvas 2D)

Era un prototipo 2D completo y funcional (historia, 4 biomas, 16 esquirlas, altares, jefe de 3 fases, guardado, audio procedural, táctil) con una dirección de arte pictórica lograda **dentro del 2D**. El fallo principal señalado —y confirmado— era grave: **los personajes no giraban**. Nara se dibujaba siempre con la misma pose de espaldas y solo se desplazaba la cara unos píxeles; los enemigos tampoco mostraban hacia dónde miraban.

### 3.2 Lo que se ha cambiado en esta iteración (v0.2)

1. **Orientación real de personajes.**
   - En 2D: Nara tiene ahora cuatro poses dibujadas a mano por código (frente con cara, ojos, boca y rubor; espalda con capa, pelo y coleta; perfil izquierdo/derecho con nariz, ojo, coleta al viento y espada). Los enemigos orientan ojos, pupilas y colmillos hacia donde miran; el esporero apunta su boca a Nara y el jefe mueve la mirada hacia ella.
   - Objetivo: el sprite cambia según la dirección de apuntado/ movimiento y el arco de espada sale siempre en la dirección real del ataque.
2. **Escena 3D con Three.js (nuevo modo por defecto).**
   - El terreno pintado se usa como textura PBR del suelo y sobre él se levantan **modelos 3D reales**: árboles, rocas, arbustos, flores y briznas instanciadas (más de 8 000 instancias), el santuario con cúpula, nervaduras, banderines y luz cálida, altares con cristal emisivo, monolitos con runas animadas, la barrera de espinas y el círculo de piedras del claro.
   - **Nara es un modelo articulado** (piernas, brazos, cabeza con ojos, cejas, nariz y boca, coleta, capa de medio cono con vaivén, espada) que **rota suavemente hacia la dirección de movimiento o del ratón**, con animación procedural de caminar, ataque, esquivar (inclinación) e idle. Enemigos y jefe también son modelos 3D que giran hacia su objetivo; el jefe limita el giro para conservar sus ojos rojos legibles desde la cámara cenital.
   - Iluminación direccional con sombras, luz hemisférica, foco cálido en el santuario, luces de punto en altares y ojos del jefe, antorchas emisivas, sprites aditivos para brillos, niebla por biomas, exposición ACES y paleta atmosférica que interpola entre los cuatro biomas (día, bruma violeta, atardecer dorado, noche de lluvia).
   - Proyección de partículas y números de daño al espacio 3D, arco de espada y telegraph del golpe del jefe como geometría aditiva sobre el suelo.
   - **Conmutador Gráficos 3D / 2D** en título y pausa, parámetro `?render=2d|3d` y caída automática a 2D si WebGL falla.
   - **Calidad adaptativa**: si el equipo baja de ~26 fps de media, reduce la resolución interna y desactiva sombras.

### 3.3 Comparativa de madurez

Las notas son una estimación razonada, no una medición científica; sirven para ordenar prioridades.

| Dimensión | v0.1 (2D) | v0.2 (3D + giro) | Listón DeepSeek-1214 |
| --- | --- | --- | --- |
| Dirección de arte | 6,5 | 7,5 | 9–10 |
| 3D / entorno | 0 | 7,0 | 9–10 |
| Personajes y animación | 2,5 | 6,5 | 9–10 |
| Combate / game feel | 5,0 | 5,5 | 9–10 |
| Mundo y contenido | 5,5 | 6,0 | 9–10 |
| Audio | 5,5 | 6,0 | 9–10 |
| UI / UX | 7,0 | 7,5 | 9–10 |
| Rendimiento | 7,5 | 6,5* | 9–10 |
| QA y automatización | 3,0 | 6,0 | 9–10 |
| Distribución | 7,0 | 7,5 | 9–10 |
| **Media** | **4,95** | **6,6** | **9–10** |

\* El rendimiento en 3D está medido solo en rasterizado por software (headless); falta validarlo en GPU real y móvil. La calidad adaptativa mitiga el riesgo.

---

## 4. Qué falta para llegar a ese nivel

La diferencia ya no es «2D vs 3D»: el juego tiene escena 3D y los personajes giran. La brecha real está en **producción, profundidad y acabado**. Ordenado por impacto:

### 4.1 Personajes con esqueleto y animación profesional (impacto muy alto)
- **Ahora:** modelos low-poly ensamblados por código con animación procedural (senos/cosenos).
- **Falta:** modelos GLB creados en Blender con esqueleto (12–20 huesos), skinning, 8–12 clips por personaje (idle, andar, correr, ataque 1/2/3, esquiva, daño, muerte, victoria) y un `AnimationMixer` con mezcla y eventos (hit frames, estelas). Física de capa/pelo o controlador secundario.
- **Esfuerzo:** 8–12 días de trabajo con Blender + integración y retargeting.

### 4.2 Iluminación y postproceso cinematográfico (alto)
- **Ahora:** luz direccional + hemisférica, niebla y sprites de brillo; sin postproceso.
- **Falta:** HDRI/IBL, `EffectComposer` con **bloom real**, SSAO, depth of field, rayos crepusculares, color grading por zona, sombras en cascada, texturas PBR con normal/roughness/AO reales (no solo color pintado), LOD y compresión KTX2.
- **Esfuerzo:** 5–8 días.

### 4.3 Shaders y naturaleza viva (alto)
- **Ahora:** hierba/flores instanciadas estáticas.
- **Falta:** **viento en vertex shader** para la vegetación, agua con reflejos/refracción animada, hierba que se aparta al caminar, nubes/niebla volumétrica, partículas GPU, cambio de clima (lluvia real con salpicaduras, rayos).
- **Esfuerzo:** 4–7 días.

### 4.4 Profundidad de juego y game feel (alto)
- **Ahora:** un ataque, una esquiva, 2 tipos de enemigo + jefe de 3 fases, 10–15 minutos de juego.
- **Falta:** combos de 3 golpes con cancelación, ataque cargado, habilidades (p. ej. pulso de aurora), hitboxes 3D precisas, 5–6 tipos de enemigo con roles, emboscadas, secretos, acertijos con altares, fase final del jefe con cinemática, dificultad ajustable y 30–60 min de contenido.
- **Esfuerzo:** 8–12 días.

### 4.5 Contenido y narrativa (medio-alto)
- **Ahora:** 4 biomas, 4 monolitos, 1 jefe, textos en español.
- **Falta:** más zonas y una mazmorra real, PNJ con diálogos, misiones secundarias, cinemáticas de apertura/cierre, ilustraciones 2D de calidad, localización ES/EN y guardado en nube.
- **Esfuerzo:** 8–12 días.

### 4.6 Audio (medio)
- **Ahora:** música synth procedural correcta pero monocorde y SFX sintetizados.
- **Falta:** música adaptativa por capas y estado de combate, temas por bioma, más variedad de SFX con aleatoriedad, ambientes (pájaros, lluvia, viento) grabados o de librería, mezcla y limitador.
- **Esfuerzo:** 4–6 días.

### 4.7 Rendimiento real y móvil (medio)
- **Ahora:** sin medir en GPU real; headless SwiftShader da 3–4 fps (no representativo). DPR limitado, sombras opcionales y degradación automática ya implementadas.
- **Falta:** presupuesto objetivo (< 300 draw calls, < 30 MB de texturas), medir en el equipo del propietario y en móvil, instanciado ya aplicado pero falta LOD/culling por frustum de props no instanciados, compresión de texturas y pruebas en 3 navegadores.
- **Esfuerzo:** 2–4 días.

### 4.8 Proceso, QA y producto (medio)
- **Ahora:** pruebas Playwright automatizadas (flujo completo en 3D y 2D, móvil, cambio de modo, capturas), 0 errores de página/consola, despliegue en Vercel.
- **Falta:** CI en GitHub Actions ejecutando esos tests en cada push, Lighthouse, capturas comparativas (visual regression), analítica de uso, manejo de WebGL no disponible, página de créditos y soporte de gamepad.
- **Esfuerzo:** 2–4 días.

### 4.9 Lo que sigue siendo genuinamente difícil (y no se resuelve con una sesión)
- **Animación con carácter:** capturar el «feeling» de un golpe requiere iteración visual, ajuste de curvas, sonido y timing; los clips hechos a mano en Blender (o capturados) marcan la diferencia.
- **Dirección de arte 3D:** los modelos procedurales son estilizados y coherentes, pero no alcanzan la riqueza de un modelo esculpido y texturizado en DCC con PBR.
- **Diseño de niveles y balance:** jugar, medir, recortar y pulir durante días; no sale de una sola generación.
- **Bucle de retroalimentación visual:** el agente debe capturar pantallazos, mirarlos y corregir; en esta sesión se hizo con Edge headless, pero en software WebGL es lento.

---

## 5. Plan propuesto para el siguiente salto (3 sprints)

**Sprint A — «Personaje y cámara» (≈ 5–8 días)**
1. Exportar Nara, larva, esporero y jefe a GLB con esqueleto desde Blender (script reproducible).
2. Integrar `GLTFLoader` + `AnimationMixer` con 8 clips y transiciones; hit frames sincronizados con el golpe.
3. Probar IBL + `UnrealBloomPass` + sombras en cascada; medir fps en GPU real.

**Sprint B — «Naturaleza y combate» (≈ 6–10 días)**
1. Shader de viento para vegetación, agua animada, partículas GPU y lluvia con impacto.
2. Combos, ataque cargado, pulso de aurora, dos enemigos nuevos y cinemática del jefe.
3. 15–20 minutos más de contenido (zona nueva + mazmorra + PNJ).

**Sprint C — «Producto» (≈ 5–8 días)**
1. Música adaptativa y SFX variados; mezcla.
2. Accesibilidad (subtítulos, remapeo, dificultad), gamepad y guardado en nube.
3. CI con Playwright + Lighthouse, analítica, créditos y pulido de UI.

**Estimación total:** 16–26 días-persona para una demo de escaparate sólida; 30–45 para un juego publicado comparable al nivel de producción de las demos de la nota.

---

## 6. Conclusión honesta

- **Lo que sí se ha demostrado:** un agente puede diagnosticar un fallo de orientación, corregirlo en 2D, construir una escena 3D completa con Three.js sin assets externos, mantener el gameplay y el guardado, verificar el flujo entero con pruebas automatizadas y desplegarlo en GitHub y Vercel en una sola sesión. Eso es exactamente el tipo de autonomía de largo horizonte que anuncia DeepSeek-1214.
- **Lo que aún no se alcanza:** el acabado de la demo web «The Sovereign Pelican» o del render de la mano robótica exige arte 3D esculpido y texturizado, animación capturada/ajustada, postproceso y días de dirección de arte. Corazón de Musgo v0.2 es un prototipo 3D muy digno y original, pero sigue siendo un prototipo.
- **Siguiente paso recomendado:** el Sprint A (modelos GLB con esqueleto + animaciones + postproceso) es el que más acerca el resultado a «calidad DeepSeek-1214» por esfuerzo invertido.

---

### Evidencia de pruebas de esta iteración

- Orientación 3D verificada: giro (yaw) 0°, ±90°, 180° según la dirección; capturas de frente, espalda y perfiles.
- Orientación 2D verificada con poses de frente, espalda y perfil.
- Flujo automatizado completo en 3D: nueva partida → movimiento/ataque/esquiva → pausa y cambio 3D↔2D → 16 esquirlas → desbloqueo de barrera → altar → monolito → muerte y reaparición → intro del jefe → combate (telegraph, anillos, daño) → derrota → final → seguir explorando → recargar → Continuar. Sin errores de página ni de consola.
- Flujo 2D y prueba táctil móvil: sin errores; joystick y botón de ataque responden.
- Capturas de referencia en `assets/`: portada 3D, gameplay 3D y combate contra el Guardián.
