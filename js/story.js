export const STORY = {
  title: 'CORAZÓN DE MUSGO',
  subtitle: 'Crónicas de la Capa Roja',
  tagline: 'Un cuento pintado a mano, donde una capa roja se niega a que lo borren.',
  worldIntroTitle: 'El Jardín Pintado',
  introTitle: 'El Jardín Pintado',
  intro: [
    'Cuenta la leyenda que Valdeluz no era un reino, sino un cuento que se pintaba solo. En el centro de sus páginas crecía el Árbol de Aurora: de su copa caían dieciséis pétalos de luz al día, uno por cada hora, y cada pétalo era un poco de color para el mundo.',
    'Una noche alguien dejó de pasar la página. Llegó entonces el Silencio, como una niebla que borra: primero se apagaron los nombres, después los caminos, y las flores quedaron en blanco. El Guardián de Musgo, el último jardinero del Árbol, quiso abrazar su tronco para que no se borrara. Lo abrazó tan fuerte que su corazón de musgo dejó de latir, y sus ojos se volvieron dos brasas rojas.',
    'Tú eres Emma, la última portadora de la Capa Roja. Te la dejó la primera Jardinera: no abriga ni da calor, pero recuerda los colores y el camino de vuelta. Sobre tus hombros pesa un juramento pequeño y terco: no dejar que borren lo que aún brilla.',
    'Recorre las cuatro páginas de Valdeluz. Reúne las dieciséis Esquirlas de Aurora, enciende los tres Altares y los ocho Faroles, escucha lo que guardan los monolitos y llega al claro del Guardián antes de la Hora sin Aurora. Su corazón aún late: solo hay que enseñarle a bailar otra vez.',
  ],
  introHint: 'WASD / flechas para moverte · Espacio o clic para atacar · Shift para esquivar · E para interactuar · Tab para el mapa',
  controls: [
    ['WASD / Flechas', 'Moverse (con inercia suave)'],
    ['Ratón', 'Apuntar: Emma gira hacia el cursor con asistencia cercana'],
    ['Espacio / J / Clic', 'Atacar en arco (mantén para encadenar; el tercer golpe es un tajo amplio)'],
    ['Shift / K', 'Esquivar: invulnerable un instante y atraviesa los golpes'],
    ['E / Enter', 'Interactuar: santuario, altares, monolitos, faroles, braseros, barrera'],
    ['Tab', 'Mapa de Valdeluz (todos los objetivos y regiones)'],
    ['C', 'Códice de Valdeluz (lore recuperado)'],
    ['Esc / P', 'Pausa · M Silenciar'],
  ],
  regions: {
    0: { name: 'Pradera de Valdeluz', sub: 'El Jardín que Recuerda' },
    1: { name: 'Brezal Violeta', sub: 'El Campanario Dormido' },
    2: { name: 'Pastizal Dorado', sub: 'El Trigo que Mira al Sol' },
    3: { name: 'Bosque Nocturno', sub: 'La Noche que Cuida' },
  },
  regionWhispers: {
    0: 'Eco de Valdeluz: aquí se pintó la primera flor; el jardín todavía recuerda su nombre.',
    1: 'Eco de Valdeluz: las campanas del brezal tañen por los Custodios que no volvieron de la página.',
    2: 'Eco de Valdeluz: el trigo dorado creció sobre el camino que subía al Árbol de Aurora.',
    3: 'Eco de Valdeluz: la noche no esconde monstruos; cuida el sueño del último jardinero.',
  },
  tablets: {
    1: {
      title: 'Monolito de la Pradera · I',
      text: 'Los Custodios pintaron Valdeluz como se pinta un libro para los que aún no saben leer: cada sendero era una línea, cada flor una palabra. En el centro plantaron el Árbol de Aurora y le confiaron dieciséis pétalos de luz. No lo adoraban: lo escuchaban. — Crónica de los Jardineros, I',
    },
    2: {
      title: 'Monolito del Brezal · II',
      text: 'El Guardián de Musgo no nació monstruo: fue el último jardinero, un gigante de piedra y musgo que aprendió el nombre de cada brote. Cuando el Silencio llegó, abrazó el Árbol para que no se borrara. Su corazón de musgo se apagó de miedo, no de maldad. — Crónica de los Jardineros, II',
    },
    3: {
      title: 'Monolito del Pastizal · III',
      text: 'La niebla no entra por las puertas: entra por las heridas. En cada página del cuento los Custodios dejaron un Farol de Aurora para que el camino no olvidara su color. Si los ocho faroles vuelven a arder, Valdeluz recuerda cómo se llamaba. — Crónica de los Jardineros, III',
    },
    4: {
      title: 'Monolito del Bosque Nocturno · IV',
      text: 'La Capa Roja perteneció a la primera Jardinera. Quien la viste no lleva una tela: lleva su juramento. En el claro del Guardián no basta con golpear: sus golpes hacen brotar Semillas de Aurora. Plántalas en los tres braseros de raíz y el corazón de musgo volverá a latir al descubierto. — Crónica de los Jardineros, IV',
    },
  },
  shardPhrases: [
    'Un pétalo de la hora azul.',
    'Color que se quedó entre las hojas.',
    'El pulso lento de la pradera.',
    'Un recuerdo del primer mediodía.',
    'Rocío que nunca se secó.',
    'Una chispa del viejo jardín.',
    'El suspiro de una amapola.',
    'Polvo de estrella sobre el trigo.',
    'La canción que aprendió la lavanda.',
    'Un eco de risas que nadie recuerda.',
    'El calor de un verano que fue promesa.',
    'Una brasa que se negó a quemar.',
    'Lo que la noche no pudo llevarse.',
    'Una luciérnaga que eligió quedarse.',
    'El latido más hondo del bosque.',
    'La última hora antes del alba.',
  ],
  bossIntro: {
    title: 'El Guardián de Musgo',
    pages: [
      'La barrera de espinas se deshace como una página rasgada. Al fondo del claro, entre tres braseros apagados, una mole cubierta de musgo se despereza. Dos ojos rojos se abren en la lluvia, como brasas que recordaran ser estrellas.',
      '«…Luz… no… te… lleves…» La voz del Guardián es el crujido de un árbol viejo. No ruge como una bestia: suplica como un jardinero que ha perdido su jardín.',
      'Sobre su pecho, bajo una coraza de musgo y raíces, late un núcleo de aurora. Sus brazos son demasiado fuertes y demasiado torpes: cada vez que golpea la tierra, hace brotar Semillas de Aurora de las grietas.',
      'Escucha bien, Emma: recoge una Semilla y plántala en un brasero de raíz. Cuando los tres ardan, la luz quemará su coraza y el corazón quedará expuesto. Entonces, y solo entonces, hiérele de verdad.',
      'El Guardián alza los brazos. La tierra tiembla. La primera página de la Danza del Corazón está a punto de empezar.',
    ],
  },
  bossVictoryToast: 'El Guardián exhala. Entre sus grietas vuelve a crecer un brote dorado.',
  bossPhases: [
    { name: 'El Jardín que Escucha', hint: 'Sus golpes sueltan Semillas de Aurora. Plántalas en los tres braseros.' },
    { name: 'La Danza de las Raíces', hint: 'Cuidado con su embestida y las espinas del suelo. ¡Sigue plantando semillas!' },
    { name: 'El Corazón Desbocado', hint: 'Los bulbos también sueltan semillas. Enciende los braseros y ataca el núcleo.' },
  ],
  ending: {
    title: 'AMANECE EN VALDELUZ',
    text: 'Las dieciséis Esquirlas de Aurora flotan y regresan al corazón del Guardián. La coraza de musgo se abre como una flor y la Podredumbre se deshace en polvo de luciérnagas. El primer rayo de aurora cruza el bosque por primera vez en una eternidad y el color vuelve a las páginas: la pradera, el brezal, el trigo y la noche respiran a la vez. Emma baja la espada. El Guardián exhala, sonríe como una montaña vieja que por fin puede descansar y le ofrece un brote dorado. Ella lo planta junto al santuario. El Árbol de Aurora enciende una hoja. Luego otra. Valdeluz sigue siendo un cuento, pero ya nadie se ha olvidado de pasar la página.',
    thanks: 'Gracias por jugar al prototipo. Fin de la demo — puedes seguir explorando si te quedan flores por ver.',
  },
  hints: {
    start: 'Muévete con WASD / flechas · Ataca con Espacio o clic · Shift esquiva',
    dash: 'Pulsa Shift para esquivar. ¡Esquiva mientras atacas!',
    shard: 'Recoge las 16 Esquirlas de Aurora que brillan en cada bioma',
    altar: 'Enciende los altares: restauran tu vida y despiertan los caminos antiguos.',
    lowHp: 'La niebla te cubre… respira. Los altares y el santuario devuelven la vida.',
    barrier: 'La barrera de espinas solo se abre con las 16 Esquirlas de Aurora.',
    tablet: 'Los monolitos guardan la memoria de Valdeluz. Léelos cuando pases junto a ellos.',
    codex: 'Pulsa C para abrir el Códice de Valdeluz y Tab para ver el mapa completo.',
    lantern: 'Los Faroles de Aurora devuelven el color al camino. Enciéndelos al pasar.',
    seed: 'Has recogido una Semilla de Aurora. Llévala a uno de los braseros de raíz del claro.',
    brazier: 'Planta la Semilla de Aurora en el brasero con E.',
    core: '¡La coraza se abrió! Ataca el núcleo brillante del pecho del Guardián.',
    brazierWait: 'Los tres braseros arden. Cuando la luz se apague, el Guardián volverá a cubrirse de musgo.',
  },
  // ------------------------------------------------------------------ Códice
  codexCategories: ['Génesis', 'Personajes', 'Lugares', 'Juramentos'],
  codex: [
    {
      id: 'arbol', cat: 'Génesis', title: 'El Árbol de Aurora', unlock: 'start',
      text: 'Antes de que existieran los caminos, existía el Árbol. No daba fruto: daba horas. De su copa caían dieciséis pétalos de luz al día, y mientras la copa ardía, la niebla no podía cruzar los linderos de Valdeluz. Los Custodios no lo adoraban; se limitaban a escucharlo. Y a veces, dicen las crónicas, el Árbol contestaba.',
    },
    {
      id: 'jardin', cat: 'Génesis', title: 'El Jardín Pintado', unlock: 'start',
      text: 'Valdeluz no es un lugar: es un cuento que se pinta solo. Cada región es una página, cada flor una palabra y cada camino una línea que alguien trazó con cuidado. El Silencio no quema las páginas: las deja en blanco. Por eso la Capa Roja no lucha contra monstruos, sino contra el olvido.',
    },
    {
      id: 'paginas', cat: 'Génesis', title: 'Las Cuatro Páginas', unlock: 'start',
      text: 'La Pradera enseña a recordar; el Brezal, a escuchar; el Pastizal, a mirar hacia arriba; el Bosque Nocturno, a descansar sin miedo. Los Custodios dejaron una página para cada estación del alma, y en la última guardaron al jardinero que las cuidaba a todas.',
    },
    {
      id: 'emma', cat: 'Personajes', title: 'Emma de la Capa Roja', unlock: 'start',
      text: 'La última exploradora de Valdeluz. No desciende de reyes ni de Custodios: era una niña que se negó a abandonar su huerto cuando todos huían. La primera Jardinera le dejó la Capa Roja antes de desaparecer en la niebla. Emma no es fuerte porque no tiene miedo; lo es porque camina despacio cuando lo tiene.',
    },
    {
      id: 'capa', cat: 'Juramentos', title: 'La Capa Roja', unlock: 'start',
      text: 'Tejida con hilo de aurora y sangre de amapola por las Jardineras. No abriga, pero recuerda: guarda el camino a casa y la forma de los nombres antiguos. Quien la viste lleva un juramento sencillo: no apagar lo que aún brilla. Por eso sus pliegues se agitan incluso cuando no hay viento.',
    },
    {
      id: 'esquirlas', cat: 'Génesis', title: 'Las Dieciséis Esquirlas', unlock: 'start',
      text: 'Cada Esquirla es una hora del día que el Árbol guardó antes de apagarse. Por eso las flores que las cobijan tienen colores que no existen en ningún otro sitio: son recuerdos. Reunirlas todas no reconstruye el Árbol; solo le recuerda al mundo que un día fue posible.',
    },
    {
      id: 'silencio', cat: 'Génesis', title: 'El Silencio', unlock: 'shard4',
      text: 'El Silencio no llegó con estrépito. Llegó cuando los Custodios dejaron de escuchar al Árbol y empezaron a defenderlo. Primero se callaron los pájaros; después las campanas; después las flores. La niebla vino al final, como una cortina que solo cae cuando ya no hay nada que ver.',
    },
    {
      id: 'aurora', cat: 'Génesis', title: 'La Hora sin Aurora', unlock: 'shard8',
      text: 'Los antiguos contaban dieciséis horas, más una. Cuando el Árbol se apaga, esa decimoséptima hora se alarga y se llena de gris: es la Hora sin Aurora. Las crónicas dicen que en ella los muertos recuerdan su nombre y los vivos, en cambio, lo olvidan. Noche definitiva, la llaman.',
    },
    {
      id: 'custodios', cat: 'Personajes', title: 'Los Custodios', unlock: 'tablet1',
      text: 'Hombres y mujeres de manos sucias y paciencia larga que trazaron los senderos y levantaron los Altares. No eran beatos: eran arquitectos de lo vivo. Escribieron en monolitos solo lo que necesitaba ser recordado, y dejaron el resto para que lo aprendieran las estaciones.',
    },
    {
      id: 'jardinero', cat: 'Personajes', title: 'El último jardinero', unlock: 'tablet2',
      text: 'El Guardián de Musgo nació de la piedra de las Colinas y del musgo que crece donde nadie mira. Aprendió a contar hojas, a nombrar brotes, a envolver las raíces heridas. Fue el más paciente de los sirvientes y el más olvidado de los amigos. Cuando el Árbol enfermó, nadie acudió a socorrerle salvo él.',
    },
    {
      id: 'bravas', cat: 'Personajes', title: 'Brasas rojas, no furia', unlock: 'boss',
      text: 'Los ojos del Guardián no brillan por odio. Son dos brasas que intentó mantener encendidas para alumbrar al Árbol cuando su copa ya no daba luz. Cada vez que golpea, lo hace con la delicadeza terrible de quien aparta ramas sin conocer su propia fuerza.',
    },
    {
      id: 'danza', cat: 'Personajes', title: 'La Danza del Corazón', unlock: 'boss',
      text: 'En el claro del Guardián no se gana por fuerza. Sus golpes abren grietas en la tierra de las que brotan Semillas de Aurora; una Semilla plantada en un brasero de raíz enciende una luz que quema la coraza de musgo. Con los tres braseros ardiendo, el pecho del jardinero queda al descubierto. La pelea es una danza en tres tiempos: esquivar, sembrar, florecer.',
    },
    {
      id: 'pradera', cat: 'Lugares', title: 'Pradera de Valdeluz', unlock: 'tablet1',
      text: 'El corazón del antiguo jardín: la primera página y el sitio donde las Jardineras cosían sus capas. Aquí se alza el santuario circular y el primer Altar. La niebla llega tarde a esta pradera, como si todavía le avergonzara pisarla.',
    },
    {
      id: 'brezal', cat: 'Lugares', title: 'Brezal Violeta', unlock: 'tablet2',
      text: 'Tierra de campanas de lavanda y de las últimas abejas del mundo. Los Custodios levantaron aquí su segundo Altar para recordar que dormir también es un oficio sagrado. Si escuchas con atención, el brezal entona los nombres de los que no volvieron.',
    },
    {
      id: 'pastizal', cat: 'Lugares', title: 'Pastizal Dorado', unlock: 'tablet3',
      text: 'El trigo de las Colinas creció sobre el camino que conducía al Árbol. Cuando el Silencio llegó, maduró de golpe y nunca fue segado: ahora brilla como una marea quieta. Desde el tercer Altar se ve la copa de Aurora cuando la niebla se abre.',
    },
    {
      id: 'bosque', cat: 'Lugares', title: 'Bosque Nocturno', unlock: 'tablet4',
      text: 'La última frontera antes del claro del Guardián. Las flores de luz, que en los demás biomas bailan, aquí solo susurran. Se dice que el bosque no está oscuro para esconder algo, sino para que los cansados puedan cerrar los ojos sin miedo. Aun así, quienes cruzan suelen mirar atrás.',
    },
    {
      id: 'altares', cat: 'Juramentos', title: 'Los Tres Altares', unlock: 'altar1',
      text: 'Tres piedras, tres raíces del Árbol. Encenderlas restaura la vida y despierta los caminos antiguos. No son altares de sacrificio: son mesas de descanso. El peregrino deja en ellas su cansancio; a cambio, la aurora le presta fuerzas para seguir.',
    },
    {
      id: 'faroles', cat: 'Juramentos', title: 'Los Ocho Faroles', unlock: 'lantern1',
      text: 'Dos faroles por página, ocho en total. Los Custodios los encendían al caer la tarde para que el camino no olvidara su color. Cada Farol de Aurora encendido devuelve un poco de luz al cuerpo de Emma y un poco de memoria al mapa.',
    },
    {
      id: 'bendicion', cat: 'Juramentos', title: 'La Bendición de los Ocho', unlock: 'lantern8',
      text: 'Cuando los ocho Faroles de Aurora arden a la vez, Valdeluz recuerda cómo se llamaba. La Capa Roja se vuelve más resistente y las esquirlas brillan con más fuerza. No es magia: es la certeza de que alguien volvió a cuidar el camino.',
    },
    {
      id: 'juramento', cat: 'Juramentos', title: 'Juramento de la Capa Roja', unlock: 'tablet4',
      text: 'No juro salvar el mundo, ni vencer al Guardián, ni devolver la aurora por la fuerza. Juro recordar el nombre de cada flor que pise, escuchar antes de atacar y volver por los que se quedaron en la niebla. Si caigo, que la Capa Roja no se manche; si me alzo, que sea para que otro brille.',
    },
    {
      id: 'corazon', cat: 'Juramentos', title: 'El corazón de musgo', unlock: 'boss',
      text: 'Bajo la roca y el miedo, el corazón del Guardián sigue siendo un nido de aurora. No hay que herirlo hasta vencerlo: hay que resistir sus embestidas hasta que recuerde cómo se acaricia un brote. La verdadera victoria no es una muerte: es un golpe que devuelve la luz.',
    },
    {
      id: 'amanecer', cat: 'Génesis', title: 'El Amanecer', unlock: 'ending',
      text: 'Cuando las dieciséis Esquirlas volvieron al corazón del Guardián, el Árbol de Aurora encendió una sola hoja. Los Custodios habrían dicho que era poco. Pero una hoja es el sitio exacto donde empieza un bosque, y el alba es solo una hora: la primera de las dieciséis que vendrán.',
    },
  ],
  // ------------------------------------------------------------------ Galería de cine
  cinematics: [
    {
      kind: 'intro', file: 'videos/intro_juego.mp4', title: 'El Jardín Pintado',
      sub: 'Introducción', blurb: 'El cuento de Valdeluz, la niebla que borra y la Capa Roja que recuerda.',
    },
    {
      kind: 'emma', file: 'videos/intro_emma.mp4', title: 'Emma de la Capa Roja',
      sub: 'Introducción de personaje', blurb: 'La última portadora de la Capa Roja frente al Árbol de Aurora, pintada en 2D.',
    },
    {
      kind: 'boss', file: 'videos/intro_jefe.mp4', title: 'El Guardián de Musgo',
      sub: 'Introducción del jefe', blurb: 'En el claro nocturno, el último jardinero despierta entre tres braseros apagados.',
    },
  ],
};
