import type { Forma } from '../exercises/generators';

/** Qué trabaja cada forma, para qué sirve en una frase y cómo practicarla. */
export interface FormaPractica {
  /** Qué se entrena con esta forma. */
  trabaja: string;
  /** Dónde se escucha / para qué sirve al improvisar. */
  sirve: string;
  /** Pasos concretos, en orden de dificultad. */
  pasos: string[];
}

export const PRACTICA_FORMAS: Record<Forma, FormaPractica> = {
  asc: {
    trabaja: 'La digitación y el oído de la célula en sentido ascendente, sin la muleta de volver por el mismo camino.',
    sirve: 'Es el arranque clásico de una frase: subir desde la fundamental o la 3ª y llegar arriba con energía, típico del bebop y de Coltrane.',
    pasos: [
      'Tocá un solo acorde (el primero) a negras, muy lento, diciendo en voz alta los números: «uno, dos, tres, cinco».',
      'Pasá a corcheas con el metrónomo en 2 y 4, sobre dos acordes seguidos.',
      'Hacelo sobre todo el tema, y fijate que la última nota de un acorde quede cerca de la primera del siguiente.',
      'Probalo cantándolo antes de tocar: si no lo podés cantar, todavía no lo tenés en el oído.',
      'Cuando te sea cómodo, repetilo en las 12 tonalidades (quintas o cuartas) sin subir el tempo hasta que salga limpio.',
    ],
  },
  desc: {
    trabaja: 'Lo mismo pero hacia abajo: casi todos lo practican menos, y las frases de bebop se resuelven bajando.',
    sirve: 'Las frases terminan casi siempre descendiendo hacia una nota guía (3ª o 7ª) del acorde que viene. Esta forma te entrena a llegar abajo con claridad.',
    pasos: [
      'Empezá por la nota de arriba de la célula y bajala lento, una nota por pulso, escuchando que cada una caiga en el acorde.',
      'Pasá a corcheas y fijate que la última nota de cada acorde baje por semitono o tono hacia una nota del acorde siguiente.',
      'Tocala con la forma ascendente alternando acorde por acorde: un acorde sube, el siguiente baja.',
      'Terminá cada frase en un pulso fuerte con una nota larga (una blanca) que sea la 3ª o la 7ª del acorde de destino.',
    ],
  },
  sb: {
    trabaja: 'La célula como arco: sube y vuelve. Es la forma más musical porque el contorno se parece a una frase cantada.',
    sirve: 'Casi todas las líneas de bebop tienen un arco de subida y bajada. Practicarlo así te acostumbra a que el punto más alto caiga en el pulso fuerte.',
    pasos: [
      'Marcá con el pie los pulsos 1 y 3 y cuidá que la nota más alta caiga ahí, no en un contratiempo.',
      'Tocala con swing, no recta: las corcheas pares un poco más largas, como en un standard.',
      'Variá el arranque: empezá por la 3ª, por la 5ª o por la 7ª en lugar de la fundamental, con el mismo arco.',
      'En un ii–V–I, hacé arco en el ii, arco en el V y cerrá el I con una sola nota larga.',
      'Grabate y escuchá si se nota un compás cuadrado: si es así, quitá notas y dejá silencios.',
    ],
  },
  bs: {
    trabaja: 'El arco invertido: baja y vuelve a subir. Menos intuitivo, por eso mejora la independencia de los dedos.',
    sirve: 'Sirve para arrancar una frase desde arriba (una nota aguda de color) y para que el solo no suene siempre «de abajo hacia arriba».',
    pasos: [
      'Primero tocá la forma sube y baja en un acorde y después esta, alternando, para sentir el espejo.',
      'Empezá en la nota más alta de la célula con aire (una respiración antes) y dejá que baje con naturalidad.',
      'Hacela sobre un II–V–I y fijate que la nota más grave del arco coincida con la 3ª o la 7ª de cada acorde.',
      'Combinala: acorde 1 sube y baja, acorde 2 baja y sube, y así alternando.',
    ],
  },
  des1: {
    trabaja: 'Saltos de tercera dentro de la célula: rompe la costumbre de tocar por grados conjuntos y fortalece el oído interválico.',
    sirve: 'Los saltos le dan angulosidad a la línea. Muchos solistas modernos (Coltrane, Brecker) alternan grados conjuntos con saltos.',
    pasos: [
      'Tocá lento las dos primeras notas, 1 y 3 de la célula, y escuchá el salto antes de seguir.',
      'Cantá el patrón sin trompeta con los números (por ejemplo 1-3-2-4) hasta que se pueda decir sin dudar.',
      'Tocalo en un solo acorde hasta que salga sin mirar; recién entonces cambialo de acorde.',
      'Probalo con el metrónomo a 60, subí de a 4 pulsaciones por minuto, no más.',
      'Inventá tu propio orden (por ejemplo 2-1-4-3) y probalo en el mismo acorde.',
    ],
  },
  des2: {
    trabaja: 'Otro orden salteado que arranca por la segunda nota: entrena a empezar una frase desde un lugar que no sea la fundamental.',
    sirve: 'Arrancar en el 2.º o 3.er grado del acorde (la 9ª o la 3ª) suena más moderno y menos obvio que arrancar siempre en la raíz.',
    pasos: [
      'Hacelo con una sola célula repetida seis veces antes de cambiar de acorde.',
      'Alternalo con la forma A: un acorde A, uno B, y escuchá cómo cambian los saltos.',
      'Tocalo con un acento distinto cada vez: acentuá la 1.ª, después la 3.ª, después la 5.ª corchea.',
      'Hacelo sobre las primeras 8 compases de tu standard y grabate.',
    ],
  },
};

/** Maneras de practicar que sirven para cualquier forma de cualquier patrón. */
export const MANERAS_DE_PRACTICAR: { titulo: string; texto: string }[] = [
  { titulo: 'Lento y cantado', texto: 'Antes de tocar, cantá la línea con los números o con sílabas. Después tocala a la mitad del tempo.' },
  { titulo: 'Un acorde, no todo el tema', texto: 'Quedate en un acorde hasta que salga solo; después sumá el siguiente. Si te trabás, el problema es el cambio, no la célula.' },
  { titulo: 'De a doce', texto: 'Cuando salga limpio en la tonalidad del tema, pasá a las 12 tonalidades, en el orden del círculo de quintas.' },
  { titulo: 'Metrónomo en 2 y 4', texto: 'Poné el click sólo en los tiempos débiles (2 y 4): es cómo se siente el swing y te obliga a tocar «con el pie».' },
  { titulo: 'Con el play-along', texto: 'Cuando la forma ya sea cómoda, tocala con el acompañamiento y mirá si suena como música, no como ejercicio.' },
  { titulo: 'Cambiá el ritmo', texto: 'Con la misma forma, probá tresillos, una corchea de silencio al principio, o dos corcheas y una negra.' },
  { titulo: 'Combiná formas', texto: 'Primer acorde asc, segundo desc, tercero sube y baja, y así. Después, elegí una forma por compás de memoria.' },
  { titulo: 'Terminá bien', texto: 'Cada frase termina en una nota larga que sea la 3ª o la 7ª del acorde que viene. Es lo que separa un ejercicio de una frase.' },
];

/** Secuencia sugerida para trabajar una célula con todas sus formas. */
export const SECUENCIA_DE_ESTUDIO = [
  'Ascendente y descendente, lentos.',
  'Sube y baja y baja y sube.',
  'Desordenado A, luego B.',
  'Alternar formas acorde por acorde.',
  'Repetir lo mismo en las 12 tonalidades.',
  'Sacar las notas de la célula y armar una frase propia sobre el tema.',
];

/** Articulaciones para practicar cualquier forma en la trompeta (la app no las escribe: se eligen al tocar). */
export const ARTICULACIONES: { titulo: string; texto: string }[] = [
  { titulo: 'Todo ligado', texto: 'Una sola columna de aire, sin picar: parejo y cantado. Si se oyen las valvas, el aire se está cortando.' },
  { titulo: 'Todo picado suave', texto: 'Sílaba «du» muy ligera, sin pegar con la lengua. Es la articulación base del swing.' },
  { titulo: '2 ligadas, 2 picadas', texto: 'Ligá la 1.ª y la 2.ª, picá la 3.ª y la 4.ª, y repetí. Después al revés (pica, pica, liga, liga).' },
  { titulo: 'Acentuar el contratiempo', texto: 'Las corcheas del «y» un poco más fuertes y largas, las del tiempo más suaves: así se sienten los acentos del jazz.' },
  { titulo: 'Ghost notes', texto: 'Tocá una nota de cada cuatro casi sin sonido (apenas insinuada) manteniendo el ritmo: da naturalidad a la línea.' },
  { titulo: 'Acentos que se mueven', texto: 'Repetí la forma acentuando primero la 1.ª, después la 3.ª, la 5.ª, la 7.ª nota de cada compás.' },
];
