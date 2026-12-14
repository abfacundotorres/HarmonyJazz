import type { Progression } from './progressions';

/**
 * Formas genéricas de ejercicio (no son temas): estructuras armónicas de uso común
 * en el jazz —ciclos de cuartas, variantes de rhythm changes, blues con sustituciones,
 * AABA/ABAC, menores con ♭II, vamps modales y formas de 8 y 16 compases—.
 * Las armonías son combinaciones de funciones (ii–V–I, dominantes secundarios, etc.),
 * no el cifrado de ningún tema en particular.
 */
const F = (p: Omit<Progression, 'category'> & { category?: Progression['category'] }): Progression => ({
  category: 'Formas',
  mode: 'major',
  ...p,
});

export const FORMAS_GENERICAS: Progression[] = [
  // ───── Rhythm changes en otras tonalidades y con variantes ─────
  F({
    id: 'rhythm-eb', name: 'Rhythm changes en E♭', key: 'Eb', tempo: 190, style: 'swing',
    chart:
      'Ebmaj7 C7b9 | Fm7 Bb7 | Gm7 C7b9 | Fm7 Bb7 | Bbm7 Eb7 | Abmaj7 Db7 | Gm7 C7b9 | Fm7 Bb7 | ' +
      'Ebmaj7 C7b9 | Fm7 Bb7 | Gm7 C7b9 | Fm7 Bb7 | Bbm7 Eb7 | Abmaj7 Db7 | Fm7 Bb7 | Eb6 | ' +
      'G7 | G7 | C7 | C7 | F7 | F7 | Bb7 | Bb7 | ' +
      'Ebmaj7 C7b9 | Fm7 Bb7 | Gm7 C7b9 | Fm7 Bb7 | Bbm7 Eb7 | Abmaj7 Db7 | Fm7 Bb7 | Eb6',
    notes: 'La misma forma AABA de 32 compases que rhythm changes en B♭, pero en otra tonalidad, para no depender de una sola.',
  }),
  F({
    id: 'rhythm-c', name: 'Rhythm changes en C', key: 'C', tempo: 200, style: 'swing',
    chart:
      'Cmaj7 A7b9 | Dm7 G7 | Em7 A7b9 | Dm7 G7 | Gm7 C7 | Fmaj7 Bb7 | Em7 A7b9 | Dm7 G7 | ' +
      'Cmaj7 A7b9 | Dm7 G7 | Em7 A7b9 | Dm7 G7 | Gm7 C7 | Fmaj7 Bb7 | Dm7 G7 | C6 | ' +
      'E7 | E7 | A7 | A7 | D7 | D7 | G7 | G7 | ' +
      'Cmaj7 A7b9 | Dm7 G7 | Em7 A7b9 | Dm7 G7 | Gm7 C7 | Fmaj7 Bb7 | Dm7 G7 | C6',
    notes: 'AABA de 32 compases en C (D en la trompeta). El puente recorre E7–A7–D7–G7: dominantes que caen de a una cuarta.',
  }),
  F({
    id: 'rhythm-f', name: 'Rhythm changes en F', key: 'F', tempo: 190, style: 'swing',
    chart:
      'Fmaj7 D7b9 | Gm7 C7 | Am7 D7b9 | Gm7 C7 | Cm7 F7 | Bbmaj7 Eb7 | Am7 D7b9 | Gm7 C7 | ' +
      'Fmaj7 D7b9 | Gm7 C7 | Am7 D7b9 | Gm7 C7 | Cm7 F7 | Bbmaj7 Eb7 | Gm7 C7 | F6 | ' +
      'A7 | A7 | D7 | D7 | G7 | G7 | C7 | C7 | ' +
      'Fmaj7 D7b9 | Gm7 C7 | Am7 D7b9 | Gm7 C7 | Cm7 F7 | Bbmaj7 Eb7 | Gm7 C7 | F6',
    notes: 'AABA de 32 compases en F (G en la trompeta). Buena para pasar de los bemoles a una tonalidad abierta.',
  }),
  F({
    id: 'rhythm-sust', name: 'Rhythm changes con sustituciones tritonales (B♭)', key: 'Bb', tempo: 190, style: 'swing',
    category: 'Avanzado',
    chart:
      'Bbmaj7 Bdim7 | Cm7 F7 | Dm7 Db7 | Cm7 B7 | Fm7 Bb7 | Ebmaj7 Ab7 | Dm7 Db7 | Cm7 F7 | ' +
      'Bbmaj7 Bdim7 | Cm7 F7 | Dm7 Db7 | Cm7 B7 | Fm7 Bb7 | Ebmaj7 Ab7 | Cm7 F7 | Bb6 | ' +
      'D7 | Ab7 | G7 | Db7 | C7 | Gb7 | F7 | B7 | ' +
      'Bbmaj7 Bdim7 | Cm7 F7 | Dm7 Db7 | Cm7 B7 | Fm7 Bb7 | Ebmaj7 Ab7 | Cm7 F7 | Bb6',
    notes: 'Rhythm changes con el V7 de cada ii–V reemplazado por su sustituto tritonal (♭II7) y el puente alternando dominante y sustituto. Los bajos se mueven por semitono: practicá guide tones 7→3.',
  }),
  F({
    id: 'rhythm-puente-ii-v', name: 'Rhythm changes con puente de ii–V (B♭)', key: 'Bb', tempo: 180, style: 'swing',
    category: 'Avanzado',
    chart:
      'Bbmaj7 G7b9 | Cm7 F7 | Dm7 G7b9 | Cm7 F7 | Fm7 Bb7 | Ebmaj7 Ab7 | Dm7 G7b9 | Cm7 F7 | ' +
      'Bbmaj7 G7b9 | Cm7 F7 | Dm7 G7b9 | Cm7 F7 | Fm7 Bb7 | Ebmaj7 Ab7 | Cm7 F7 | Bb6 | ' +
      'F#m7 B7 | Em7 A7 | Am7 D7 | Dm7 G7 | Gm7 C7 | Cm7 F7 | F7 | F7 | ' +
      'Bbmaj7 G7b9 | Cm7 F7 | Dm7 G7b9 | Cm7 F7 | Fm7 Bb7 | Ebmaj7 Ab7 | Cm7 F7 | Bb6',
    notes: 'El puente deja de ser dominantes sueltos y pasa a ser una cadena de ii–V que baja por cuartas. Cada dos compases hay un centro nuevo: ensayá la escala del acorde de llegada.',
  }),
  F({
    id: 'rhythm-16', name: 'Rhythm changes abreviado (16 compases, B♭)', key: 'Bb', tempo: 200, style: 'swing',
    chart:
      'Bbmaj7 G7b9 | Cm7 F7 | Dm7 G7b9 | Cm7 F7 | Fm7 Bb7 | Ebmaj7 Ab7 | Dm7 G7b9 | Cm7 F7 | ' +
      'D7 | D7 | G7 | G7 | Cm7 F7 | Dm7 G7b9 | Cm7 F7 | Bb6',
    notes: 'Versión corta para repetir más veces en menos tiempo: una A de 8 compases y un puente comprimido. Sirve para practicar la forma entera sin perder el hilo.',
  }),

  // ───── Ciclos y cadenas ─────
  F({
    id: 'ciclo-dominantes', name: 'Ciclo de dominantes (12 compases)', key: null, tempo: 120, style: 'swing',
    category: 'Fundamentos',
    chart: 'C7 | F7 | Bb7 | Eb7 | Ab7 | Db7 | Gb7 | B7 | E7 | A7 | D7 | G7',
    notes: 'Un dominante por compás, cada uno a una cuarta del anterior, recorriendo las doce tonalidades. Tocá siempre 3→7 y 7→3 de un acorde al siguiente (la 7ª baja medio tono y es la 3ª del próximo).',
  }),
  F({
    id: 'ciclo-dominantes-2', name: 'Ciclo de dominantes de a dos por compás', key: null, tempo: 100, style: 'swing',
    category: 'Fundamentos',
    chart: 'C7 F7 | Bb7 Eb7 | Ab7 Db7 | Gb7 B7 | E7 A7 | D7 G7 | C7 | C7',
    notes: 'El mismo ciclo, pero con dos acordes por compás: exige resolver rápido. Empezá lento y subí el metrónomo de a 5 bpm.',
  }),
  F({
    id: 'ii-v-tonos', name: 'ii–V encadenados descendentes por tono', key: null, tempo: 130, style: 'swing',
    category: 'Avanzado',
    chart: 'Dm7 G7 | Cm7 F7 | Bbm7 Eb7 | Abm7 Db7 | F#m7 B7 | Em7 A7 | Dm7 G7 | Cm7 F7',
    notes: 'Cada ii–V cae un tono sin resolver al acorde de llegada (Dm7–G7 se resuelve mentalmente a C, pero llega Cm7). Ejercicio de línea continua: unir la 7ª del V con la 3ª del siguiente ii.',
  }),
  F({
    id: 'ii-v-menores-ciclo', name: 'ii–V menores en ciclo de cuartas', key: null, mode: 'minor', tempo: 110, style: 'swing',
    category: 'Avanzado',
    chart: 'Dm7b5 G7alt | Gm7b5 C7alt | Cm7b5 F7alt | Fm7b5 Bb7alt | Bbm7b5 Eb7alt | Ebm7b5 Ab7alt',
    notes: 'ii–V menores sin resolver, cada uno a una cuarta del anterior. Sobre el m7♭5 usá locria o locria ♮2; sobre el V alterado, la escala alterada.',
  }),
  F({
    id: 'cuartas-diatonico-mayor', name: 'Ciclo diatónico de cuartas (C mayor)', key: 'C', tempo: 120, style: 'swing',
    category: 'Fundamentos',
    chart: 'Cmaj7 | Fmaj7 | Bm7b5 | E7 | Am7 | Dm7 | G7 | Cmaj7',
    notes: 'Los siete acordes de la tonalidad uno por compás, cada uno a una cuarta del anterior (I–IV–vii–III–vi–ii–V–I). Practicá la escala mayor con la nota guía de cada acorde.',
  }),
  F({
    id: 'cuartas-diatonico-menor', name: 'Ciclo diatónico de cuartas (A menor)', key: 'A', mode: 'minor', tempo: 110, style: 'swing',
    category: 'Fundamentos',
    chart: 'Am7 | Dm7 | G7 | Cmaj7 | Fmaj7 | Bm7b5 | E7b9 | Am6',
    notes: 'El ciclo de cuartas dentro de A menor: i–iv–♭VII–♭III–♭VI–ii°–V–i. Resolver el E7♭9 a Am6 es la cadencia menor completa.',
  }),
  F({
    id: 'terceras-descenso', name: 'I–iii–vi–ii–V (descenso por terceras)', key: 'C', tempo: 140, style: 'swing',
    category: 'Fundamentos',
    chart: 'Cmaj7 Em7 | Am7 Dm7 | G7 | Cmaj7 | Cmaj7 Em7 | Am7 Dm7 | G7 | Cmaj7',
    notes: 'La progresión de dos acordes por compás que se usa de comienzo y de final en muchas formas. Ensayá conectar las 3ª y 7ª en cada cambio.',
  }),
  F({
    id: 'turn-terceras-menores', name: 'Turnaround por terceras menores', key: 'C', tempo: 130, style: 'swing',
    category: 'Avanzado',
    chart: 'Cmaj7 Eb7 | Abmaj7 Db7 | Cmaj7 Eb7 | Abmaj7 Db7',
    notes: 'I–♭III7–♭VI–♭II7: los cuatro acordes están a una tercera menor de distancia. Se usa como vuelta final. Cantá las notas guía antes de improvisar.',
  }),
  F({
    id: 'ii-v-i-bvi', name: 'ii–V–I con visita a ♭VI', key: 'C', tempo: 140, style: 'swing',
    category: 'Avanzado',
    chart: 'Dm7 G7 | Cmaj7 | Bbm7 Eb7 | Abmaj7 | Dm7 G7 | Cmaj7 | Cmaj7',
    notes: 'ii–V–I en C y luego ii–V–I en A♭ (un modo común: ♭VI). Dos centros a distancia de tercera mayor: trabajá la transición con la nota común.',
  }),

  // ───── Blues con variantes ─────
  F({
    id: 'blues-jazz-bb', name: 'Blues de jazz en B♭ (con ii–V y disminuido)', key: 'Bb', tempo: 150, style: 'swing',
    category: 'Blues',
    chart: 'Bb7 | Eb7 | Bb7 | Fm7 Bb7 | Eb7 | Edim7 | Bb7 | G7b9 | Cm7 | F7 | Bb7 G7b9 | Cm7 F7',
    notes: 'El blues "de jazz" básico: IV7 en el 2º compás, disminuido en el 6º, y VI7–ii–V para resolver. Es el punto de partida de todas las variantes que siguen.',
  }),
  F({
    id: 'blues-tritonal', name: 'Blues con sustituciones tritonales (B♭)', key: 'Bb', tempo: 150, style: 'swing',
    category: 'Blues',
    chart: 'Bb7 | Eb7 | Bb7 | Fm7 E7 | Eb7 | Edim7 | Dm7 Db7 | Cm7 B7 | Bb7 | Ab7 | Bb7 G7alt | Cm7 F7',
    notes: 'Blues con los V7 de los ii–V reemplazados por su ♭II7. La línea de bajo cae por semitono: ensayá la 7ª que se convierte en la 3ª siguiente.',
  }),
  F({
    id: 'blues-turnaround-iii', name: 'Blues con turnaround III–VI–II–V (B♭)', key: 'Bb', tempo: 160, style: 'swing',
    category: 'Blues',
    chart: 'Bb7 | Eb7 | Bb7 | Fm7 Bb7 | Eb7 | Edim7 | Bb7 | Bb7 | Cm7 | F7 | Dm7 G7 | Cm7 F7',
    notes: 'La vuelta final recorre III–VI–II–V (Dm7–G7–Cm7–F7) para volver al principio. Es la manera más común de cerrar un chorus de blues en un tema de jam.',
  }),
  F({
    id: 'blues-8', name: 'Blues de 8 compases (C)', key: 'C', tempo: 120, style: 'swing',
    category: 'Blues',
    chart: 'C7 | F7 | C7 | Am7b5 D7b9 | Dm7 | G7 | C7 A7 | Dm7 G7',
    notes: 'Forma corta de 8 compases: ideal para estudiar frases sin esperar una vuelta larga. El ii–V del cuarto compás lleva a la subdominante.',
  }),
  F({
    id: 'blues-menor-bii', name: 'Blues menor con ♭II (A menor)', key: 'A', mode: 'minor', tempo: 140, style: 'swing',
    category: 'Blues',
    chart: 'Am7 | Am7 | Am7 | Am7 | Dm7 | Dm7 | Am7 | Am7 | Bb7 | E7alt | Am7 | E7alt',
    notes: 'En el compás 9 el ♭II7 (B♭7) reemplaza al ♭VI y baja por semitono hasta V7: un color más oscuro. Mixolidia ♭9 ♭13 sobre el B♭7 aporta la nota guía de A.',
  }),
  F({
    id: 'blues-menor-ii-v', name: 'Blues menor con ii–V (G menor)', key: 'G', mode: 'minor', tempo: 150, style: 'swing',
    category: 'Blues',
    chart: 'Gm7 | Gm7 | Gm7 | Dm7b5 G7b9 | Cm7 | Cm7 | Gm7 | Gm7 | Eb7 | D7alt | Gm7 Eb7 | D7alt',
    notes: 'Blues menor con el ii–V de cuatro compases a la subdominante y la vuelta ♭VI7–V7. Cada cadencia pide una escala distinta: dórica, mixolidia ♭9 y alterada.',
  }),

  // ───── AABA / ABAC / 16 compases ─────
  F({
    id: 'aaba-puente-iv', name: 'AABA con puente en IV (C)', key: 'C', tempo: 150, style: 'swing',
    chart:
      'Cmaj7 A7 | Dm7 G7 | Em7 A7 | Dm7 G7 | Cmaj7 A7 | Dm7 G7 | Em7 Am7 | Dm7 G7 | ' +
      'Cmaj7 A7 | Dm7 G7 | Em7 A7 | Dm7 G7 | Cmaj7 A7 | Dm7 G7 | Em7 Am7 | Dm7 G7 | ' +
      'Fmaj7 | Fm7 Bb7 | Cmaj7 | Am7 D7 | Dm7 | G7 | Em7 A7 | Dm7 G7 | ' +
      'Cmaj7 A7 | Dm7 G7 | Em7 A7 | Dm7 G7 | Cmaj7 Am7 | Dm7 G7 | Cmaj7 | Cmaj7',
    notes: 'AABA donde el puente sube a la subdominante y regresa por un ii–V. Esta forma obliga a escuchar la subida a IV y a recuperar el centro en el último compás del puente.',
  }),
  F({
    id: 'aaba-puente-tonos', name: 'AABA con puente por tonos descendentes (C)', key: 'C', tempo: 160, style: 'swing',
    category: 'Avanzado',
    chart:
      'Cmaj7 | Am7 | Dm7 | G7 | Em7 A7 | Dm7 G7 | Cmaj7 | Cmaj7 | ' +
      'Cmaj7 | Am7 | Dm7 | G7 | Em7 A7 | Dm7 G7 | Cmaj7 | Cmaj7 | ' +
      'Gm7 C7 | Fmaj7 | Fm7 Bb7 | Ebmaj7 | Dm7 G7 | Cmaj7 | Dm7 | G7 | ' +
      'Cmaj7 | Am7 | Dm7 | G7 | Em7 A7 | Dm7 G7 | Cmaj7 | Cmaj7',
    notes: 'El puente cae por centros tonales: F, E♭ y de vuelta a C. Los dos últimos compases del puente (Dm7–G7) preparan la entrada de la A final.',
  }),
  F({
    id: 'abac-16', name: 'ABAC de 16 compases (C)', key: 'C', tempo: 140, style: 'swing',
    chart: 'Cmaj7 | Am7 | Dm7 | G7 | Em7 | A7 | Dm7 | G7 | Cmaj7 | Am7 | Dm7 | G7 | Fmaj7 | Fm7 Bb7 | Cmaj7 Am7 | Dm7 G7',
    notes: 'La primera frase se repite pero la segunda vez termina distinto (C). Fraseá igual los primeros 4 compases de A y deja la variación para el final.',
  }),
  F({
    id: 'forma-16-subdominante', name: 'Forma de 16 compases con subdominante (F)', key: 'F', tempo: 140, style: 'swing',
    chart: 'Fmaj7 | Gm7 C7 | Fmaj7 | Am7 D7 | Gm7 | C7 | Fmaj7 D7 | Gm7 C7 | Fmaj7 | Bb7 | Am7 D7b9 | Gm7 | Gm7 C7 | Fmaj7 Dm7 | Gm7 C7 | Fmaj7',
    notes: 'Forma de 16 compases: tónica con ii–V cortos, vuelta a IV y cierre por cadencia. Una buena base para empezar a pensar por frases de 4 compases.',
  }),
  F({
    id: 'menor-16', name: 'Menor de 16 compases (A menor)', key: 'A', mode: 'minor', tempo: 130, style: 'swing',
    chart: 'Am7 | Dm7 | Bm7b5 E7b9 | Am7 | Dm7 | G7 | Cmaj7 | Bm7b5 E7b9 | Am7 | Dm7 | Bm7b5 E7b9 | Am6 | Bm7b5 | E7alt | Am7 | Am7',
    notes: 'Forma menor de 16 compases: la cadencia i–iv–ii°–V–i en las dos primeras frases, y un ii°–V más largo hacia el final. Usá menor melódica sobre el Am6 y alterada sobre E7.',
  }),
  F({
    id: 'intercambio-modal', name: 'Intercambio modal: ♭VII, ♭VI y V (C)', key: 'C', tempo: 110, style: 'swing',
    category: 'Avanzado',
    chart: 'Cmaj7 | Bb7 | Abmaj7 | G7 | Cmaj7 | Bb7 | Abmaj7 | G7alt',
    notes: 'Acordes tomados prestados de C menor (♭VII y ♭VI) contra la tónica mayor. Cada sustitución cambia la escala de un compás a otro: escuchá la nota que cambia.',
  }),

  // ───── Menores con ♭II ─────
  F({
    id: 'menor-bii-frigio', name: 'Menor con ♭II (color frigio, A menor)', key: 'A', mode: 'minor', tempo: 120, style: 'swing',
    category: 'Avanzado',
    chart: 'Am7 | Bbmaj7 | Am7 | Bbmaj7 | Dm7 | Bbmaj7 E7 | Am7 | E7alt',
    notes: 'El acorde ♭II mayor (B♭maj7) sobre una tónica menor da el color frigio. Probá la escala frigia sobre el Am7 y la lidia sobre el B♭maj7.',
  }),
  F({
    id: 'menor-bii-tritonal', name: 'Menor con sustitución ♭II7 (A menor)', key: 'A', mode: 'minor', tempo: 130, style: 'swing',
    category: 'Avanzado',
    chart: 'Bm7b5 E7alt | Am7 | Bb7 | Am7 | Dm7 | Bb7 | Bm7b5 E7b9 | Am7',
    notes: 'El ♭II7 (B♭7) en lugar del V7: resuelve a la tónica menor por semitono. Escuchá cómo suena la caída por semitono (B♭7→Am7) frente al V7 clásico (E7→Am7).',
  }),

  F({
    id: 'rhythm-ab', name: 'Rhythm changes en A♭', key: 'Ab', tempo: 180, style: 'swing',
    chart:
      'Abmaj7 F7 | Bbm7 Eb7 | Cm7 F7 | Bbm7 Eb7 | Ebm7 Ab7 | Dbmaj7 Gb7 | Cm7 F7 | Bbm7 Eb7 | ' +
      'Abmaj7 F7 | Bbm7 Eb7 | Cm7 F7 | Bbm7 Eb7 | Ebm7 Ab7 | Dbmaj7 Gb7 | Bbm7 Eb7 | Ab6 | ' +
      'C7 | C7 | F7 | F7 | Bb7 | Bb7 | Eb7 | Eb7 | ' +
      'Abmaj7 F7 | Bbm7 Eb7 | Cm7 F7 | Bbm7 Eb7 | Ebm7 Ab7 | Dbmaj7 Gb7 | Bbm7 Eb7 | Ab6',
    notes: 'La misma AABA de 32 compases en A♭ (F en la trompeta): obliga a pensar la forma por funciones y no por la tonalidad de siempre.',
  }),
  F({
    id: 'rhythm-g', name: 'Rhythm changes en G', key: 'G', tempo: 200, style: 'swing',
    chart:
      'Gmaj7 E7b9 | Am7 D7 | Bm7 E7b9 | Am7 D7 | Dm7 G7 | Cmaj7 F7 | Bm7 E7b9 | Am7 D7 | ' +
      'Gmaj7 E7b9 | Am7 D7 | Bm7 E7b9 | Am7 D7 | Dm7 G7 | Cmaj7 F7 | Am7 D7 | G6 | ' +
      'B7 | B7 | E7 | E7 | A7 | A7 | D7 | D7 | ' +
      'Gmaj7 E7b9 | Am7 D7 | Bm7 E7b9 | Am7 D7 | Dm7 G7 | Cmaj7 F7 | Am7 D7 | G6',
    notes: 'AABA en G (A en la trompeta). El puente baja por dominantes de a una cuarta: B7, E7, A7, D7.',
  }),
  F({
    id: 'blues-bebop-f', name: 'Blues bebop en F (12 compases)', key: 'F', tempo: 200, style: 'swing',
    chart: 'F7 | Bb7 Bdim7 | F7 Cm7 | F7 | Bb7 | Bdim7 | F7 D7 | Gm7 C7 | Gm7 | C7 | F7 D7 | Gm7 C7',
    notes: 'Blues de 12 compases con la armonía de movimiento constante: el IV7 con su disminuido, el VI7 que lleva al ii–V, y el turnaround. Pensá las líneas de tonos guía entre acorde y acorde.',
  }),

  // ───── Cambios tipo Coltrane (ciclos de terceras mayores) ─────
  F({
    id: 'coltrane-descendente', name: 'Ciclo de terceras mayores, descendente (C, A♭, E; 8 compases)', key: 'C', tempo: 170, style: 'swing',
    chart: 'Cmaj7 | Bbm7 Eb7 | Abmaj7 | F#m7 B7 | Emaj7 | Dm7 G7 | Cmaj7 | %',
    notes: 'Tres centros tonales a distancia de tercera mayor (C, A♭, E). Cada uno llega con su ii–V. Practicá una sola idea melódica que se mueva sin tropezar entre los tres centros.',
  }),
  F({
    id: 'coltrane-ascendente', name: 'Ciclo de terceras mayores, ascendente (C, E, A♭; 8 compases)', key: 'C', tempo: 170, style: 'swing',
    chart: 'Cmaj7 | F#m7 B7 | Emaj7 | Bbm7 Eb7 | Abmaj7 | Dm7 G7 | Cmaj7 | %',
    notes: 'El mismo sistema de tres centros pero en sentido contrario: sube de tercera mayor. Es otra dirección de la misma idea, y las líneas aprendidas descendiendo no sirven al revés.',
  }),
  F({
    id: 'coltrane-dominantes', name: 'Ciclo de terceras mayores con dominantes (C, A♭, E; 4 compases)', key: 'C', tempo: 220, style: 'swing',
    chart: 'Cmaj7 Eb7 | Abmaj7 B7 | Emaj7 G7 | Cmaj7',
    notes: 'La versión rápida: sólo un dominante entre centro y centro (E♭7, B7, G7), uno por compás. Es la forma más densa; empezá a la mitad del tempo.',
  }),
  F({
    id: 'coltrane-doble', name: 'Ciclo de terceras mayores en las dos direcciones (16 compases)', key: 'C', tempo: 160, style: 'swing',
    chart:
      'Cmaj7 | Bbm7 Eb7 | Abmaj7 | F#m7 B7 | Emaj7 | Dm7 G7 | Cmaj7 | % | ' +
      'Cmaj7 | F#m7 B7 | Emaj7 | Bbm7 Eb7 | Abmaj7 | Dm7 G7 | Cmaj7 | %',
    notes: 'Ocho compases descendiendo y ocho subiendo. Sirve para pasar de un sentido al otro sin cortar el discurso.',
  }),

  // ───── Modales ─────
  F({
    id: 'modal-16', name: 'Modal de 16 compases (D dórico / E♭ dórico)', key: 'D', mode: 'minor', tempo: 150, style: 'swing',
    chart: 'Dm7 | % | % | % | Ebm7 | % | % | % | Dm7 | % | % | % | Dm7 | % | Ebm7 | Dm7',
    notes: 'Dos centros dóricos a distancia de semitono. Practicá cambiar de escala sin cambiar de registro y viceversa.',
  }),
  F({
    id: 'vamp-mixolidio', name: 'Vamp mixolidio (G7sus / F7sus / E♭7sus)', key: 'G', tempo: 130, style: 'funk',
    chart: 'G7sus | % | F7sus | % | Eb7sus | % | G7sus | %',
    notes: 'Tres dominantes sin resolver que bajan por tonos, sobre un bajo de corcheas. La escala es mixolidia en cada uno: pensá en pentatónicas mayores a tono de distancia.',
  }),
  F({
    id: 'vamp-lidio', name: 'Vamp lidio (acordes maj7♯11)', key: 'C', tempo: 120, style: 'bossa',
    chart: 'Cmaj7#11 | % | Dmaj7#11 | % | Cmaj7#11 | % | Bbmaj7#11 | %',
    notes: 'Acordes de tipo lidio sobre un compás sostenido. Inventá frases con la ♯11 como nota estructural y descansa en la 5ª del acorde.',
  }),
  F({
    id: 'vamp-cuartas-dorico', name: 'Vamp dórico en cuartas (E, A, D, G)', key: 'E', mode: 'minor', tempo: 140, style: 'swing',
    chart: 'Em7 | % | Am7 | % | Dm7 | % | Gm7 | %',
    notes: 'Cuatro acordes menores que bajan una cuarta: forma lenta de aprender a cambiar de modo dórico en el momento exacto. Cada acorde dura dos compases.',
  }),
  F({
    id: 'vamp-pedal', name: 'Vamp en D menor con ♭VI', key: 'D', tempo: 100, style: 'ballad',
    chart: 'Dm7 | Dm7 | Bbmaj7 | Dm7 | Dm7 | Dm7 | Bbmaj7 | A7sus',
    notes: 'Una tónica menor que sólo se mueve al ♭VI y vuelve. Fraseá largo y dejá respirar la melodía.',
  }),

  // ───── Otros estilos y compases ─────
  F({
    id: 'vals-menor', name: 'Vals menor: i–ii°–V (forma de ejercicio, 3/4)', key: 'A', mode: 'minor', tempo: 150, style: 'swing',
    category: 'Fundamentos',
    chart: '@3/4 Am7 | Bm7b5 | E7b9 | Am7 | Dm7 | G7 | Cmaj7 | E7alt',
    notes: 'Forma de ejercicio (no es un tema) en 3/4, menor: cadencia i–ii°–V–i y vuelta por subdominante. Practicá frases de 3 y 6 tiempos.',
  }),
  F({
    id: 'bossa-menor', name: 'Corcheas rectas en menor (8 compases, A menor)', key: 'A', mode: 'minor', tempo: 120, style: 'bossa',
    category: 'Fundamentos',
    chart: 'Am7 | Bm7b5 E7b9 | Am7 | Dm7 | Bm7b5 | E7b9 | Am6 | Am6',
    notes: 'Forma de ejercicio de 8 compases en estilo bossa. Corcheas rectas, pocos acentos fuera del tiempo y ataques suaves.',
  }),
  F({
    id: 'balada-vi-ii-v', name: 'Balada: I–vi–ii–V con extensiones (E♭)', key: 'Eb', tempo: 66, style: 'ballad',
    category: 'Fundamentos',
    chart: 'Ebmaj7 | Cm7 | Fm7 | Bb7sus Bb7 | Ebmaj7 | Cm7 | Fm7 Bb7 | Ebmaj7',
    notes: 'Balada lenta de 8 compases con extensiones: pensá en notas largas, vibrato en el final de frase y silencios entre ellas.',
  }),
];
