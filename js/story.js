export const STORY = {
  title: 'CORAZÓN DE MUSGO',
  subtitle: 'Crónicas de la Capa Roja',
  tagline: 'Un action-adventure pintado con código, niebla y lucecitas.',
  introTitle: 'El bosque se apaga',
  intro: [
    'Valdeluz se apaga. Desde que despertó el Guardián de Musgo, la niebla cubre los senderos y las flores han perdido su luz.',
    'Eres Nara, la última exploradora de la Capa Roja. Reúne las 16 Esquirlas de Aurora, enciende los altares y llega al claro del Guardián antes de que caiga la noche definitiva.',
  ],
  introHint: 'WASD / flechas para moverte · Espacio o clic para atacar · Shift para esquivar · E para interactuar',
  controls: [
    ['WASD / Flechas', 'Moverse'],
    ['Espacio / J / Clic', 'Atacar en arco (mantén pulsado para encadenar)'],
    ['Shift / K', 'Esquivar (invulnerable un instante)'],
    ['E / Enter', 'Interactuar: santuario, altares, monolíticos, barrera'],
    ['Esc / P', 'Pausa'],
    ['M', 'Silenciar / activar sonido'],
  ],
  tablets: {
    1: {
      title: 'Monolito de la Pradera · I',
      text: 'Los antiguos Custodios plantaron el Árbol de Aurora en el corazón de Valdeluz. De sus ramas caían dieciséis pétalos de luz, uno por cada hora del día. — Crónica de los Jardineros, I',
    },
    2: {
      title: 'Monolito del Brezal · II',
      text: 'El Guardián de Musgo no era un monstruo: era el jardinero del bosque, un gigante de piedra y musgo que velaba por cada brote. — Crónica de los Jardineros, II',
    },
    3: {
      title: 'Monolito del Pastizal · III',
      text: 'Cuando el Silencio llegó, el Guardián quiso proteger el Árbol por la fuerza. Su corazón se apagó y sus ojos se volvieron brasas rojas. — Crónica de los Jardineros, III',
    },
    4: {
      title: 'Monolito del Bosque Nocturno · IV',
      text: 'Dicen que la Capa Roja perteneció a la primera jardinera. Quien la viste puede devolver la luz a un corazón de musgo... si no se rinde a la oscuridad. — Crónica de los Jardineros, IV',
    },
  },
  shardPhrases: [
    'Un pétalo de la hora azul.',
    'Luz que queda entre las hojas.',
    'El pulso de la pradera.',
    'Un recuerdo del mediodía.',
    'Rocío que nunca se seca.',
    'Una chispa del viejo jardín.',
    'El suspiro de una amapola.',
    'Polvo de estrella sobre el trigo.',
    'La canción de la lavanda.',
    'Un eco de risas olvidadas.',
    'El calor de un verano antiguo.',
    'Una brasa que no quema.',
    'Lo que la noche no pudo llevarse.',
    'Una luciérnaga que eligió quedarse.',
    'El latido más profundo del bosque.',
    'La última hora antes del alba.',
  ],
  bossIntro: {
    title: 'El Guardián de Musgo',
    pages: [
      'La barrera de espinas se deshace. Al fondo del claro, una mole cubierta de musgo se despereza y dos ojos rojos se abren entre la niebla.',
      '«...Luz... no... te... lleves...»',
      'El Guardián se alza. La tierra tiembla. ¡Esquiva sus golpes y devuelve la luz a su corazón!',
    ],
  },
  ending: {
    title: 'AMANECE EN VALDELUZ',
    text: 'Las dieciséis esquirlas flotan y regresan al corazón del Guardián. La Podredumbre se deshace en polvo de luciérnagas y el primer rayo de aurora cruza el bosque. Nara baja la espada. El Guardián exhala una última vez y sonríe como una montaña vieja. Por fin, Valdeluz respira.',
    thanks: 'Gracias por jugar al prototipo. Fin de la demo — puedes seguir explorando si te quedan flores por ver.',
  },
  hints: {
    start: 'Muévete con WASD / flechas · Ataca con Espacio o clic',
    dash: 'Pulsa Shift para esquivar. ¡Esquiva mientras atacas!',
    shard: 'Recoge las 16 Esquirlas de Aurora que brillan en cada bioma',
  },
};
