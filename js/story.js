export const STORY = {
  title: 'CORAZÓN DE MUSGO',
  subtitle: 'Crónicas de la Capa Roja',
  tagline: 'Un cuento de luz enterrada, niebla y una capa que no se rinde.',
  worldIntroTitle: 'La hora sin aurora',
  introTitle: 'La hora sin aurora',
  intro: [
    'Hubo un tiempo en que el Árbol de Aurora ardía sobre Valdeluz sin consumirse, y cada amanecer nacía de sus ramas. Dieciséis pétalos de luz caían cada día: uno por cada hora clara. Nadie sabía si el Árbol era un dios, una semilla o una promesa; solo que, mientras su copa brillara, la niebla no podía entrar.',
    'Después llegó el Silencio. No fue una guerra ni una peste: fue una ausencia. Las flores olvidaron su nombre, los caminos se llenaron de niebla y el Guardián de Musgo, el último jardinero de Valdeluz, quiso abrazar el Árbol con tanta fuerza que su corazón de musgo se apagó. Ahora sus ojos son brasas rojas, y la copa dorada es ceniza entre las nubes.',
    'Tú eres Nara, la última portadora de la Capa Roja. La tejieron las Jardineras con hilo de aurora y sangre de amapola: no da calor, pero recuerda el camino. Reúne las dieciséis Esquirlas de Aurora, enciende los tres Altares para despertar los antiguos caminos y llega al claro del Guardián antes de que la noche sea definitiva.',
    'Valdeluz aún respira. Escucha. En cada piedra, en cada flor de luz, alguien dejó una memoria esperando que alguien la sostenga.',
  ],
  introHint: 'WASD / flechas para moverte · Espacio o clic para atacar · Shift para esquivar · E para interactuar',
  controls: [
    ['WASD / Flechas', 'Moverse (con inercia suave)'],
    ['Ratón', 'Apuntar: Nara gira hacia el cursor con asistencia cercana'],
    ['Espacio / J / Clic', 'Atacar en arco (mantén para encadenar; el tercer golpe es un tajo amplio)'],
    ['Shift / K', 'Esquivar: invulnerable un instante y atraviesa los golpes'],
    ['E / Enter', 'Interactuar: santuario, altares, monolitos, barrera'],
    ['Esc / P', 'Pausa · M Silenciar · Códice de Valdeluz'],
  ],
  regions: {
    0: { name: 'Pradera de Valdeluz', sub: 'Donde despierta la Capa Roja' },
    1: { name: 'Brezal Violeta', sub: 'Campanas de lavanda bajo la niebla' },
    2: { name: 'Pastizal Dorado', sub: 'El trigo recuerda el verano' },
    3: { name: 'Bosque Nocturno', sub: 'Donde duerme el Guardián' },
  },
  regionWhispers: {
    0: 'Eco de Valdeluz: aquí nació la primera Jardinera; el río aún lleva su nombre.',
    1: 'Eco de Valdeluz: las campanas de lavanda tañen por los Custodios que no volvieron.',
    2: 'Eco de Valdeluz: el trigo dorado creció sobre el antiguo camino que llevaba al Árbol.',
    3: 'Eco de Valdeluz: el Guardián sigue contando las flores que ya no puede cuidar.',
  },
  tablets: {
    1: {
      title: 'Monolito de la Pradera · I',
      text: 'Los Custodios plantaron el Árbol de Aurora en el corazón de Valdeluz y le confiaron dieciséis pétalos: uno por cada hora de luz. No lo adoraban: lo escuchaban. — Crónica de los Jardineros, I',
    },
    2: {
      title: 'Monolito del Brezal · II',
      text: 'El Guardián de Musgo no nació monstruo. Fue el último jardinero: un gigante de piedra y musgo que aprendió el nombre de cada brote. Cuando el Silencio llegó, quiso sostener el Árbol con sus propios brazos para que no cayera. — Crónica de los Jardineros, II',
    },
    3: {
      title: 'Monolito del Pastizal · III',
      text: 'La niebla no entra por las puertas: entra por las heridas. El corazón del Guardián se llenó de miedo antes que de brasas. Dicen que aún recuerda el peso de un pétalo dorado sobre su musgo. — Crónica de los Jardineros, III',
    },
    4: {
      title: 'Monolito del Bosque Nocturno · IV',
      text: 'La Capa Roja perteneció a la primera Jardinera. Quien la viste no lleva una tela: lleva su juramento. Puede devolver la luz a un corazón de musgo… si no se rinde a la oscuridad antes de encender los tres Altares. — Crónica de los Jardineros, IV',
    },
  },
  shardPhrases: [
    'Un pétalo de la hora azul.',
    'Luz que se quedó entre las hojas.',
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
      'La barrera de espinas se deshace. Al fondo del claro, una mole cubierta de musgo se despereza; dos ojos rojos se abren entre la lluvia, como brasas que recordaran ser estrellas.',
      '«…Luz… no… te… lleves…» La voz del Guardián es el crujido de un árbol viejo. No ruge como una bestia: suplica como un jardinero que ha perdido su jardín.',
      'Sobre sus hombros aún florecen las flores que juraba proteger. En su pecho, un núcleo de aurora resiste entre las grietas. No vino a destruirte, Nara: vino a pedirte que le devuelvas el Árbol.',
      'El Guardián alza los brazos. La tierra tiembla. Esquiva sus golpes, observa el brillo de su pecho y devuélvele la luz: el corazón de musgo todavía sabe latir.',
    ],
  },
  bossVictoryToast: 'El Guardián exhala. Entre sus grietas vuelve a crecer un brote dorado.',
  ending: {
    title: 'AMANECE EN VALDELUZ',
    text: 'Las dieciséis Esquirlas de Aurora flotan y regresan al corazón del Guardián. La Podredumbre se deshace en polvo de luciérnagas y el primer rayo de aurora cruza el bosque por primera vez en una eternidad. Nara baja la espada. El Guardián exhala una última vez y sonríe como una montaña vieja que, al fin, puede descansar. Sobre las nubes, el Árbol de Aurora enciende una hoja. Luego otra. Valdeluz respira.',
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
    codex: 'Pulsa C para abrir el Códice de Valdeluz y leer todo lo que has recuperado.',
  },
  // ------------------------------------------------------------------ Códice
  codexCategories: ['Génesis', 'Personajes', 'Lugares', 'Juramentos'],
  codex: [
    {
      id: 'arbol', cat: 'Génesis', title: 'El Árbol de Aurora', unlock: 'start',
      text: 'Antes de que existieran los caminos, existía el Árbol. No daba fruto: daba horas. De su copa caían dieciséis pétalos de luz al día, y mientras la copa ardía, la niebla no podía cruzar los linderos de Valdeluz. Los Custodios no lo adoraban; se limitaban a escucharlo. Y a veces, dicen las crónicas, el Árbol contestaba.',
    },
    {
      id: 'nara', cat: 'Personajes', title: 'Nara de la Capa Roja', unlock: 'start',
      text: 'La última exploradora de Valdeluz. No desciende de reyes ni de Custodios: era una niña que se negó a abandonar su huerto cuando todos huían. La primera Jardinera le dejó la Capa Roja antes de desaparecer en la niebla. Nara no es fuerte porque no tiene miedo; lo es porque camina despacio cuando lo tiene.',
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
      id: 'pradera', cat: 'Lugares', title: 'Pradera de Valdeluz', unlock: 'tablet1',
      text: 'El corazón del antiguo jardín. Aquí se alza el santuario circular donde las Jardineras cosían sus capas y el primer Altar donde se despertó la luz. La niebla llega tarde a esta pradera, como si todavía le avergonzara pisarla.',
    },
    {
      id: 'brezal', cat: 'Lugares', title: 'Brezal Violeta', unlock: 'tablet2',
      text: 'Tierra de campanas de lavanda y de las últimas abejas del mundo. Los Custodios plantaron aquí su segundo Altar para recordar que dormir también es un oficio sagrado. Si escuchas con atención, el brezal entona los nombres de los que no volvieron.',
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
      id: 'juramento', cat: 'Juramentos', title: 'Juramento de la Capa Roja', unlock: 'tablet4',
      text: 'No juro salvar el mundo, ni vencer al Guardián, ni devolver la aurora por la fuerza. Juro recordar el nombre de cada flor que pise, escuchar antes de atacar y volver por los que se quedaron en la niebla. Si caigo, que la Capa roja no se manche; si me alzo, que sea para que otro brille.',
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
      kind: 'intro', file: 'videos/intro_juego.mp4', title: 'La hora sin aurora',
      sub: 'Introducción', blurb: 'El santuario de Valdeluz, las dieciséis Esquirlas y la llegada de la niebla.',
    },
    {
      kind: 'nara', file: 'videos/intro_nara.mp4', title: 'Nara de la Capa Roja',
      sub: 'Introducción de personaje', blurb: 'La última portadora de la Capa Roja contempla el Árbol de Aurora.',
    },
    {
      kind: 'boss', file: 'videos/intro_jefe.mp4', title: 'El Guardián de Musgo',
      sub: 'Introducción del jefe', blurb: 'En el claro nocturno, los ojos rojos del último jardinero se abren por fin.',
    },
  ],
};
