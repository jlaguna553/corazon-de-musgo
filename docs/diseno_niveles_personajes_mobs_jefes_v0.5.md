# Corazón de Musgo — Diseño de niveles, personajes, mobs y jefes (v0.5, dirección 2D)

## 1. Visión y pilares

**Frase guía:** «Valdeluz no era un reino: era un cuento que se pintaba solo». Cada nivel es una **página ilustrada** del cuento, y Emma es la última pincelada que se niega a que la borren.

1. **Arte 2D de cuento pintado como canon.** Todo —personajes, cinemáticas, mapa y fondos— vive en el estilo 2D de la escena Canvas: colores apagados y luminosos a la vez, contornos de tinta, siluetas redondas, flores de luz y niebla suave. El 3D queda como modo experimental opcional.
2. **Cada página enseña algo nuevo y se juega distinto.** Un verbo propio por nivel, un mob propio, un jefe propio, una paleta propia y una canción visual propia. Nada de biomas intercambiables.
3. **Jefes tipo *It Takes Two*, en 2D.** Cada jefe es una pequeña «danza» de tres tiempos: esquivar patrones legibles → usar el escenario o el botín del jefe para abrir una ventana → castigar el punto débil. Telegrafía generosa, fases con nuevas reglas (no solo más daño), y un centro claro en la arena.
4. **El mapa cuenta la historia.** Mapa grande (3960×2816, casi el doble de superficie que la v0.4) con 4 regiones, 16 Esquirlas, 3 Altares, 4 Monolitos y 8 Faroles de Aurora; el minimapa muestra todos los objetivos y `Tab` abre la carta completa con leyenda y checklist por región.
5. **Conexión permanente con el jugador.** Inercia y búferes, combo de tres tiempos, asistencia de punzado, cámara con adelanto, pasos, latido de vida baja y sonidos suaves.

---

## 2. Personajes

### Emma de la Capa Roja (protagonista)
- **Quién es:** la última exploradora de Valdeluz; una niña que no abandonó su huerto cuando todos huían. La primera Jardinera le dejó la Capa Roja: no abriga, pero recuerda los colores y el camino.
- **Diseño visual 2D:** capucha y campana carmesí (#b02a34) con sombra ciruela (#701a24) y luz coral (#de5256); máscara crema (#f5e8cc) con dos ojos oscuros; broche dorado; cola de capa y cinta al viento; espada clara con guarda dorada y runa naranja. Silueta reconocible a 40 px, contorno oscuro de tinta.
- **Animaciones 2D (escena y cinemáticas):** reposo con respiración y vaivén de capa; caminar 8 poses (fase ligada a velocidad real); combo de 3 tajos con arco y chispa; esquiva con estela y polvo; daño con destello; recoger semilla; plantar semilla; encender farol (E); leve temblor de vida baja; parpadeo; pose heroica con farol para cinemáticas.
- **Juego:** movimiento con inercia, esquiva 0,26 s invulnerable, 3 golpes (18/18/25), asistencia de apuntado, interacción con E.
- **Arco:** de huerto a jardín entero; su juramento no es «vengar» sino «devolver el color».

### El Guardián de Musgo (jefe final)
- **Quién es:** el último jardinero; gigante de roca, musgo y flores con astas de rama y hongos luminosos. Abrazó el Árbol para que no se borrara y su corazón de musgo se apagó. Sus ojos rojos son brasas que intentan alumbrar.
- **Diseño 2D:** moles de rocas verdes con luz superior y sombra inferior, coraza de placas de musgo que cubre el núcleo, flores y hongos en hombros y astas, boca curvada que se cierra cuando descansa, ojos rojos con brillo pulsante. Núcleo turquesa-dorado que late cuando la coraza se abre.
- **Diálogo:** 5 páginas de intro que enseñan la mecánica sin tutorial explícito.
- **Música:** cuerdas/pad en re mayor + tambores suaves; en fases 2-3 se añade percusión y coro.

### Personajes de apoyo (lore y futuras páginas)
- **Las Jardineras:** cosieron la Capa Roja; su voz son los monolitos.
- **Los Custodios:** arquitectos de lo vivo; dejaron altares, faroles y páginas.
- **El Árbol de Aurora:** no habla; da horas (pétalos). Presencia visual omnipresente en cinemáticas y cielo lejano.
- **Figuras planeadas por página:** *el Espantapájaros de Mimbre* (L1), *la Dama de las Campanas* (L2), *el Ciervo de Espigas* (L3) — ver sección de jefes.

---

## 3. Estructura de niveles («Las Cuatro Páginas»)

| Página | Región | Paleta / atmósfera | Verbo único | Jefe |
| --- | --- | --- | --- | --- |
| I | **Pradera de Valdeluz** — El Jardín que Recuerda | Verdes tiernos, oro suave, flores pastel, luz de mañana | **Recordar**: aprender a leer el mundo (esquirlas, altares, monolitos, faroles) | El Espantapájaros de Mimbre (planeado) |
| II | **Brezal Violeta** — El Campanario Dormido | Violetas, lavanda, azul niebla, luces frías | **Escuchar**: campanas y patrones rítmicos | La Dama de las Campanas (planeado) |
| III | **Pastizal Dorado** — El Trigo que Mira al Sol | Trigos de oro, ocre, violeta en sombras, cielo cálido | **Mirar arriba**: viento, espigas, luz direccional | El Ciervo de Espigas (planeado) |
| IV | **Bosque Nocturno** — La Noche que Cuida | Turquesa oscuro, lluvia, hongos y luciérnagas, luces teal | **Bailar**: leer patrones grandes y sembrar luz | **El Guardián de Musgo** (implementado) |

### Cosas que hacer por página (checklist visible en el Mapa)
Todas las páginas comparten una estructura clara y creciente:
- **4 Esquirlas de Aurora** (16 en total): exploración; algunas cerca de caminos, otras escondidas entre árboles o al borde de acantilados.
- **1 Altar**: descanso, vida y punto de guardado; al encenderlo se desbloquea su lore.
- **1 Monolito**: crónica de la página y pista para su jefe.
- **2 Faroles de Aurora** (8 en total): objetivos nuevos; cada uno da +4 de vida máxima y 10 de curación; encender los 8 concede la **Bendición de los Ocho** (+24 vida extra y entrada de Códice). Se muestran apagados en el minimapa/mapa.
- **Jefe de la página**: en L4 el Guardián; en L1–L3 los jefes regionales planeados (abajo).
- **Jefe final**: la barrera de espinas solo se abre con las 16 Esquirlas.

### Pradera de Valdeluz — Página I «El Jardín que Recuerda»
- **Set pieces:** santuario circular con aguja y estandartes; pradera de flores pastel; estanque-remanso con reflejos; camino de tierra que enseña a seguir la línea del cuento; arco de ruina.
- **Layout:** abierta, con bolsillos de exploración; el jugador aprende el radio de interacción y el valor de descansar.
- **Mob propio previsto:** *Larva de Musgo* (persigue en línea, telegrafía mordisco) y *Esporero* (dispara esporas lentas). Nuevo: *Recolector de Bayas* (huye y suelta una curación si lo alcanzas antes de que se esconda).
- **Jefe planeado:** ver §4.

### Brezal Violeta — Página II «El Campanario Dormido»
- **Set pieces:** campanario de piedra cubierto de lavanda; hileras de campanas colgantes; puentes de raíces; niebla azulada.
- **Verbo:** escuchar. Las campanas anuncian peligros (timbre agudo = proyectil; grave = zona de golpe).
- **Mobs previstos:** *Campanero de Lavanda* (golpea una campana y lanza ondas expansivas lentas), *Polilla de Niebla* (vuela en zigzag y se posa para atacar), *Abejorro Somnoliento* (patrulla en círculo; despierta si te acercas demasiado).
- **Jefe planeado:** ver §4.

### Pastizal Dorado — Página III «El Trigo que Mira al Sol»
- **Set pieces:** mar de trigo con ondas de viento (hierba animada), colina del tercer Altar con vista al Árbol de Aurora, molinos de viento caídos, senderos dorados.
- **Verbo:** mirar arriba y usar el viento: las ráfagas empujan al jugador y a los proyectiles; los molinos girando indican la dirección.
- **Mobs previstos:** *Segador de Paja* (embestida en línea recta que puedes hacer chocar con rocas), *Abejón Dorado* (se eleva y cae en picado sobre tu posición), *Espiga Errante* (se entierra y emerge bajo tus pies con telegrafía circular).
- **Jefe planeado:** ver §4.

### Bosque Nocturno — Página IV «La Noche que Cuida»
- **Set pieces:** claro del Guardián con anillo de piedras, tres braseros de raíz, lluvia fina, hongos luminosos y luciérnagas; atajos entre troncos; la barrera de espinas en la entrada.
- **Verbo:** bailar: patrones grandes, muchas ventanas de daño y uso del escenario.
- **Mobs:** Larvas de Musgo (6–9 por región), Esporeros; durante el jefe aparecen **Bulbos** (larvas doradas que al morir sueltan Semilla de Aurora).
- **Jefe implementado:** El Guardián de Musgo — La Danza del Corazón.

---

## 4. Jefes tipo *It Takes Two* (mecánicas y complejidad)

### Reglas de diseño de jefes (todas las páginas)
1. **Arena con centro y periferia:** el centro es territorio del jefe; la periferia alberga los «juguetes» de la mecánica (braseros, campanas, antorchas, espejos).
2. **Tres tiempos por fase:** (a) patrón de ataque legible y esquivallable; (b) el patrón deja un recurso en el suelo; (c) el jugador lleva el recurso a un interactivo de la periferia para romper la coraza y abrir la ventana de daño.
3. **Las fases cambian las reglas, no solo los números:** nueva movilidad, nuevos peligros de arena, nuevos roles para los mobs.
4. **Telegrafía:** círculos/líneas de aviso, cambio de color/brillo de ojos y sonido antes de cada golpe. Los proyectiles se pueden esquivar andando o con dash.
5. **Ventana de castigo:** al abrir la coraza el jefe queda aturdido ~9,5 s y suelta una curación; el jugador aprende a guardar el combo de 3 para ese momento.
6. **Nunca se bloquea:** aunque no se use la mecánica, el daño reducido permite vencer a los jefes con esfuerzo (útil para pruebas y para jugadores expertos).

### Jefe final IMPLEMENTADO — El Guardián de Musgo «La Danza del Corazón»
- **Arena:** claro circular (radio 276), 3 **braseros de raíz** a 0,68 R en abanico (arriba, abajo-derecha, abajo-izquierda), fuera del eje de entrada; el jugador está limitado al círculo interior.
- **Bucle central:**
  1. El Guardián golpea el suelo (círculo de aviso → impacto). En cada impacto brota una **Semilla de Aurora** (también al final de su embestida y de los Bulbos en fase 3).
  2. Emma recoge una semilla (máximo 1; se muestra en el HUD y en el suelo como semilla dorada con hojas). Al acercarse a un brasero apagado aparece «E · Plantar la Semilla de Aurora»; al plantarla el brasero arde (llama, luz dorada, +8 vida).
  3. Con los **3 braseros encendidos**, una ola de luz quema la coraza: el Guardián cae de rodillas, cierra los ojos y su **núcleo turquesa-dorado** queda expuesto 9,5 s. Los golpes hacen ×1,5 de daño y suena un crítico distinto.
  4. Si no muere, la luz se apaga, los braseros se apagan, la coraza vuelve y el jefe se enfurece. Si se cruzó el umbral de vida (66 % / 33 %), entra en la siguiente fase.
- **Fase 1 — El Jardín que Escucha (100–66 %):** persecución lenta; golpe de tierra (radio 104, telegrafía 0,98 s); abanico de 3 esporas dirigidas; una semilla por golpe. Enseña el bucle sin prisa.
- **Fase 2 — La Danza de las Raíces (66–33 %):** más rápido; **embestida** con línea de aviso y círculo de destino, deja **espinas** que erupcionan a los 0,62 s (radio 64) y suelta semilla al chocar; **anillo de 10 esporas**; invoca 1–2 Larvas (máx. 2); fan de 4 esporas. Los braseros se apagan al cambiar de fase.
- **Fase 3 — El Corazón Desbocado (33–0 %):** doble golpe de tierra encadenado (0,56 s); **espiral de esporas** (dos brazos giratorios durante 1,55 s cada 5,4 s); **anillo de 14**; embestida más rápida; invoca **2 Bulbos** (larvas doradas; al morir sueltan semilla extra); fan de 5 esporas; los 3 braseros siguen siendo la única forma de abrir la coraza.
- **HUD del jefe:** nombre, subtítulo con fase y estado («Coraza de musgo» / «¡NÚCLEO EXPUESTO! 8s»), barra con marcas de fase al 33 % y 66 %, 3 pips de braseros encendidos/apagados y etiqueta «Semilla en mano» cuando llevas una; el objetivo superior cambia dinámicamente («Haz brotar Semillas… (1/3)», «Planta la Semilla…», «¡Ataca el núcleo expuesto!»).
- **Arte 2D:** núcleo que late con dos halos, placas de musgo que se rompen en la fase de aturdimiento, ojos cerrados en arco cuando descansa, aura naranja/roja según fase, grietas persistentes en el suelo, círculos de espinas y líneas de embestida.
- **Audio:** rugido grave al cambiar de fase, golpe de tierra, anillo de esporas, campanilleo al brotar semilla, acorde de chispa al plantar brasero, latido del núcleo (implícito en la música de jefe).

### Jefes regionales PLANEADOS (mismo lenguaje, cada uno único)

**L1 — El Espantapájaros de Mimbre (tutorial de jefe, 2 fases)**
- Arena-huerto con 3 pequeños espantapájaros en los bordes y un poste central. El jefe hace rodar calabazas (patrón de bolos), barre con los brazos y salta.
- Mecánica: sus embestidas derriban los espantapájaros pequeños y sueltan **pañuelos de colores**; Emma los recoge y los ata al poste central (E ×3). Al completar los tres, un cuervo gigante se lleva la cabeza de mimbre y el núcleo de paja queda expuesto 8 s.
- Fase 2: el espantapájaros se reconstruye torcido y añade un molinillo de viento que barre la arena en cruz.
- Enseña: esquivar patrones circulares, recoger recurso, llevarlo a un interactivo, castigar ventana.

**L2 — La Dama de las Campanas (3 fases, ritmo)**
- Arena circular con 4 campanas grandes alrededor y un rosetón de luz cenital. La Dama flota y tañe campanas que lanzan ondas expansivas (aros de sonido).
- Mecánica: cada fase propone una **melodía de 3 campanas** (se ilustra con destellos en el rosetón y el color de su manto). Emma debe tañerlas en orden (E) entre las ondas; si falla, la campana lanza un anillo extra. Completar la melodía rompe el velo de la Dama y expone sus cuerdas sensibles 8 s.
- Fase 2: campanas gemelas (dos ondas simultáneas); Fase 3: la Dama tañe ella misma y hay que «responder» solo con las campanas encendidas.
- Enseña: escuchar, memorizar y ejecutar secuencias bajo presión; moverse en círculos.

**L3 — El Ciervo de Espigas (3 fases, direccionalidad)**
- Arena de trigo con 3 espejos de agua que reflejan el sol y 2 molinos que giran según el viento.
- El Ciervo corre en líneas rectas, salta y dispara lluvia de polen (zonas circulares). Sus astas de espigas se iluminan antes de embestir.
- Mecánica: atraer su embestida hacia un molino para que el viento sople y luego colocarse de forma que el sol reflejado en un espejo de agua dé en sus astas (mantener posición en el haz un segundo): el ciervo queda deslumbrado y sus astas se quiebran una a una (3 ventanas). Sin astas, el núcleo de polen del pecho queda expuesto.
- Fase 2: cambia la dirección del viento (los molinos giran al revés) y el Ciervo añade un salto con onda. Fase 3: dos haces de luz a la vez y embestidas dobles.
- Enseña: posicionamiento, uso del escenario direccional y lectura de telegrafías largas.

---

## 5. Mobs: plantilla de diseño y tabla

**Plantilla 2D:** cuerpo redondo con contorno de tinta, dos luces (superior cálida, inferior fría), ojos legibles, animación de 4–6 fotogramas por estado (reposo, aviso, ataque, daño, muerte), silueta distinta por bioma.

| Mob | Página | Comportamiento | Aviso / contrajuego | Nota 2D |
| --- | --- | --- | --- | --- |
| Larva de Musgo | I / IV | Persigue y muerde en corto | Se agacha y brilla antes del mordisco; dash a través | Cuerpo verde hoja, crestas espinosas, salto elástico |
| Esporero | I–IV | Se aleja y dispara esporas lentas | Abre la boca-bulbo; esporas destructibles con tajo | Bulbo pálido con pétalos y punto luminoso |
| Recolector de Bayas (nuevo) | I | Huye hacia arbustos; si lo atrapas suelta curación | Corre en zigzag, se cansa | Morral de hojas, patas rápidas |
| Campanero de Lavanda (nuevo) | II | Tañe una campana y lanza ondas lentas | La campana se balancea antes; hueco central para esquivar | Capucha morada, campana de bronce |
| Polilla de Niebla (nuevo) | II | Vuela en zigzag; se posa y lanza polvo | Se posa e ilumina las alas | Alas translúcidas con lunares |
| Abejorro Somnoliento (nuevo) | II / III | Orbita en círculo; despierta si te acercas | Zumbido creciente y espiral de partículas | Rayas doradas, alas vibrantes |
| Segador de Paja (nuevo) | III | Embestida recta larga | Se inclina y marca línea de polvo; choca con roca | Capa de espigas, guadaña de trigo |
| Abejón Dorado (nuevo) | III | Sube y cae en picado sobre tu posición | Sombra circular en el suelo antes de caer | Silueta dorada con aguijón luminoso |
| Espiga Errante (nuevo) | III | Se entierra y emerge bajo tus pies | Círculo de tierra removida 0,8 s | Penacho que asoma y desaparece |
| Bulbo (del jefe) | IV | Larva dorada del Guardián; al morir suelta semilla | Más lenta, prioridad alta | Brillo dorado en el lomo |

**Reglas de mobs:** cada página introduce 2 mobs y refuerza uno anterior; nunca más de 3 tipos a la vez en pantalla; los mobs de una página comparten un rasgo visual (p. ej., pájaros/abejas voladores en II–III) para leerse de un vistazo.

---

## 6. Animación 2D y cinemáticas

### Animaciones de juego (canvas 2D)
- **Emma:** reposo (respiración + capa), caminar (fase por velocidad, 4 poses×2), combo 1/2/3 (arco, inclinación, chispa distinta), esquiva (estela + polvo), daño (destello + retroceso), muerte/renacer, interactuar (E), recoger/plantar semilla, farol encendido en mano (pose de cinemática), mirada al cursor.
- **Mobs:** reposo, telegrafía, ataque, daño, muerte; todos con contorno y luz superior.
- **Guardián:** reposo, persecución, alzado de brazos (windup), golpe de tierra, embestida (telegrafía + estela), aturdimiento con ojos cerrados y núcleo latiendo, rugido de fase, muerte; placas de coraza que se abren.
- **Escenario:** hierba y flores con vaivén, luz de santuario/altares/faroles, grietas y espinas del jefe, lluvia y luciérnagas.

### Cinemáticas 2D (canon, `blender/cinematics2d.py`)
- Render 1280×720 a 24 fps con PIL/numpy: capas pintadas (cielos, colinas, Árbol de Aurora, pradera), cutout de Emma y del Guardián, partículas, lluvia, letterbox, grano, viñeta, títulos con Georgia y bandas de texto.
- **`videos/intro_juego.mp4` (10,5 s):** El Jardín Pintado. Emma cruza la pradera; los faroles se encienden a su paso; tres rótulos y título.
- **`videos/intro_emma.mp4` (6 s):** Emma en la roca frente al Árbol de Aurora; hojas doradas; cartela «EMMA — La última pincelada de la Capa Roja».
- **`videos/intro_jefe.mp4` (6,5 s):** el claro nocturno con tres braseros apagados y lluvia; el Guardián se incorpora, abre los ojos rojos, alza los brazos y muestra el núcleo; cartela «El Guardián de Musgo — La Danza del Corazón».
- Audio procedural reutilizado/adaptado (`make_audio.py`): intro, emma, jefe.
- Flujo: Nueva partida → intro del mundo → intro de Emma → prólogo; «Saltar» va directo al prólogo; galería Cine en el título.

---

## 7. Experiencia, mapa y progresión

- **Mundo:** 3960×2816 (×1,375 en cada eje respecto a v0.4; ~1,89× superficie). 4 regiones, 39 criaturas base, ~1096 props, 16 esquirlas, 3 altares, 4 monolitos, 8 faroles.
- **Minimapa (HUD):** 216×154 en escritorio / 142×101 en móvil; muestra todo el mundo con todos los objetivos (esquirlas sin recoger, altares, monolitos, faroles, barrera, jefe, santuario, Emma y rectángulo de cámara).
- **Mapa completo (Tab / pausa):** carta pintada con nombres de región, marcadores grandes, barrera y claro del jefe, leyenda de 12 símbolos y checklist por región (Esquirlas x/4, Altar, Monolito, Faroles x/2, Guardián). Se actualiza en vivo.
- **Guardado:** esquirlas, altares, monolitos, faroles (y vida máxima derivada), lore, regiones vistas, jefe y checkpoint. Migración de partidas v0.4 (Nara→Emma) incluida.
- **HUD:** contador de esquirlas, objetivo dinámico con faroles, barra de jefe con fases/pips/semilla, viñeta de vida baja, prompts contextuales, toasts.

---

## 8. Dirección de arte por página (resumen de paleta)

| Página | Cielo / luz | Suelo / props | Acentos | Motivo visual |
| --- | --- | --- | --- | --- |
| Pradera | azul mañana → durazno | verdes tiernos, flores crema/rosa | teal de altar, oro de esquirlas | pétalos, círculos del santuario, arcos |
| Brezal | lavanda grisácea, niebla azul | violetas, colinas suaves, campanarios | bronce de campanas, azul hielo | campanas, pétalos violetas, luciérnagas |
| Pastizal | oro cálido, sombra violeta | trigo ocre, tierra clara, molinos | blanco sol, miel | espigas ondulantes, molinos, polen |
| Bosque Nocturno | turquesa oscuro, lluvia | musgo, piedra húmeda, hongos | teal de luciérnagas, rojo de ojos | hongos luminosos, círculo de piedras, braseros |

---

## 9. Estado de implementación y plan

**Implementado en v0.5:**
- 2D como modo por defecto y dirección de arte; rename completo a Emma.
- Mundo ×1,375; 8 Faroles con recompensa y vida máxima; checklist de mapa; minimapa completo + Mapa de Valdeluz (Tab/pausa).
- Nueva historia y Códice (22 entradas).
- Cinemáticas 2D nuevas: intro del mundo, Emma, Guardián.
- Jefe final rediseñado tipo *It Takes Two* (3 fases) con semillas, braseros, coraza, núcleo, embestida, espinas, anillos, espiral, bulbos, HUD y objetivos dinámicos.
- Guardado y migración.

**Siguiente sprint recomendado (v0.6):**
1. Implementar los 3 jefes regionales y sus arenas (Espantapájaros → Dama de las Campanas → Ciervo de Espigas) con sus mecánicas descritas.
2. Añadir las 6 criaturas nuevas (2 por página) con animaciones 2D y sonidos propios.
3. Mecánicas de escenario: campanas tañibles, espejos de agua, molinos de viento y ráfagas que empujan.
4. Cuarta cinemática: derrota/victoria y presentación de cada jefe.
5. Música por página (variaciones del tema principal) y mezcla de volumen.

**Criterios de aceptación por nivel (checklist QA):**
- Se completa usando solo 2D; el 3D no es necesario.
- Todos los objetivos de la página aparecen en minimapa y mapa.
- Jefe vencible usando la mecánica y también por daño directo reducido (sin bloqueo).
- Sin errores de consola; guardar/continuar conserva todos los avances.
- Móvil vertical/horizontal jugable con joystick y botones.
