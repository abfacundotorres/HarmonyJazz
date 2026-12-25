import type { MelNote } from '../exercises/generators';
import { type Chart, parseChart } from '../theory/chart';
import { degreeNote, midi, parseNote, placeNear } from '../theory/notes';
import type { Lick } from './licks';

/**
 * Técnica de trompeta: flexibilidad (ligaduras por armónicos), registro y rutina de calentamiento.
 *
 * La flexibilidad se escribe en números de armónico y no en notas: con una digitación fija sólo existen las notas de su serie, y están en
 * una altura sola. Por eso no se transporta a doce tonalidades ni se acomoda al registro: se repite en las siete posiciones de los pistones.
 */
export interface Posicion {
  /** Pistones apretados. */
  pistones: string;
  /** Fundamental en concierto. */
  key: string;
  /** Semitonos que baja respecto de la posición abierta. */
  baja: number;
}
export const POSICIONES: Posicion[] = [
  { pistones: '0', key: 'Bb', baja: 0 }, { pistones: '2', key: 'A', baja: 1 }, { pistones: '1', key: 'Ab', baja: 2 }, { pistones: '1-2', key: 'G', baja: 3 },
  { pistones: '2-3', key: 'Gb', baja: 4 }, { pistones: '1-3', key: 'F', baja: 5 }, { pistones: '1-2-3', key: 'E', baja: 6 },
];

/** Armónico → grado y semitonos sobre la fundamental (el pedal). El 7.º no está: sale muy bajo y no se usa. */
const ARMONICOS: Record<number, { grado: string; semis: number }> = {
  2: { grado: '1', semis: 12 }, 3: { grado: '5', semis: 19 }, 4: { grado: '1', semis: 24 }, 5: { grado: '3', semis: 28 }, 6: { grado: '5', semis: 31 }, 8: { grado: '1', semis: 36 },
};
/** El pedal de la posición abierta (Si♭2 de concierto; Do3 escrito). */
const PEDAL_ABIERTO = 46;

export interface PatronFlex {
  id: string;
  nombre: string;
  ayuda: string;
  /** Armónicos con su duración en corcheas («3:2» = negra); dos compases. */
  serie: string;
}

const VECINOS = 'El dedo no se mueve: el cambio lo hacen el aire y la lengua («aaa» abajo, «iii» arriba), sin apretar la boquilla.';
/** De lo más fácil a lo más difícil. */
export const PATRONES_FLEX: PatronFlex[] = [
  { id: 'arm-23', nombre: 'Dos vecinas graves (armónicos 2 y 3)', serie: '2:2 3:2 2:2 3:2 2 3 2 3 2:4', ayuda: `Al aire es Do–Sol. ${VECINOS}` },
  { id: 'arm-34', nombre: 'Dos vecinas del medio (3 y 4)', serie: '3:2 4:2 3:2 4:2 3 4 3 4 3:4', ayuda: `Al aire es Sol–Do. ${VECINOS}` },
  { id: 'arm-45', nombre: 'Dos vecinas más agudas (4 y 5)', serie: '4:2 5:2 4:2 5:2 4 5 4 5 4:4', ayuda: `Al aire es Do–Mi: la tercera es el paso más difícil de ligar. ${VECINOS}` },
  { id: 'arm-234', nombre: 'Tres notas, ida y vuelta (2-3-4)', serie: '2:2 3:2 4:2 3:2 2:8', ayuda: 'Al aire es Do–Sol–Do–Sol–Do, todo en un solo aire: un golpe de lengua al principio y nada más.' },
  { id: 'arm-2345', nombre: 'Cuatro notas, ida y vuelta (2-3-4-5)', serie: '2:2 3:2 4:2 5:2 4:2 3:2 2:4', ayuda: 'Suma el Mi (al aire). El 5.º armónico sale un poco bajo: escuchalo y acomodalo con el labio.' },
  { id: 'arm-23456', nombre: 'Cinco notas, ida y vuelta (2 a 6)', serie: '2 3 4 5 6 5 4 3 2:8', ayuda: 'Al aire llega al Sol de arriba del pentagrama. Si no sale, bajá el tempo y no aprietes.' },
  { id: 'arm-octavas', nombre: 'Octavas ligadas (2–4 y 3–6)', serie: '2:2 4:2 2:2 4:2 3:2 6:2 3:4', ayuda: 'Acá se saltean armónicos a propósito: que no se oiga el del medio. Pensá la nota de llegada antes de saltar. Para cuando lo anterior salga limpio.' },
  { id: 'arm-agudo', nombre: 'Hasta el Do agudo (4-5-6-8)', serie: '4:2 5:2 6:2 8:2 6:2 5:2 4:4', ayuda: 'Al aire llega al Do sobre el pentagrama; se saltea el 7.º, que sale desafinado. Sólo descansado y sin forzar.' },
];

/** El ejercicio en una posición: las notas que de verdad salen con esos pistones. */
export function flexEn(p: PatronFlex, pos: Posicion): { chart: Chart; notes: MelNote[] } {
  const raiz = parseNote(pos.key);
  let start = 0;
  const notes = p.serie.split(' ').map((t) => {
    const [n, d] = t.split(':').map(Number);
    const { grado, semis } = ARMONICOS[n];
    const dur = d || 1;
    const nota = { start, dur, pitch: placeNear(degreeNote(raiz, grado), PEDAL_ABIERTO - pos.baja + semis - 1, 'up') };
    start += dur;
    return nota;
  });
  return { chart: parseChart(`${pos.key} | ${pos.key}`), notes };
}
/** Los pistones con los que salen esas notas (concierto) como una misma serie de armónicos. */
export const pistonesPara = (notas: readonly MelNote[]): string[] =>
  POSICIONES.filter((pos) => notas.every((n) => !n.pitch || Object.values(ARMONICOS).some((a) => a.semis === midi(n.pitch!) - PEDAL_ABIERTO + pos.baja) || midi(n.pitch) === PEDAL_ABIERTO - pos.baja)).map((p) => p.pistones);

/**
 * Pedales y contrapedales. Las notas están en concierto y no se transportan ni se acomodan al registro elegido: la gracia es justo
 * dónde caen. Escritas para la trompeta en Si♭ van un tono arriba: el pedal «Do3» suena Si♭2.
 */
export interface EjercicioPedal {
  id: string;
  nombre: string;
  ayuda: string;
  chart: string;
  line: string;
  tempo: number;
}

export const EJERCICIOS_PEDAL: EjercicioPedal[] = [
  {
    id: 'serie', nombre: 'Serie cromática de pedales', chart: 'Bb7 | Bb7', tempo: 60,
    line: 'Bb2:2 A2:2 Ab2:2 G2:2 Gb2:2 F2:2 E2:2 r:2',
    ayuda: 'Del pedal de Do3 (escrito) hacia abajo, un semitono por vez, hasta Fa♯2: las siete posiciones de los pistones. Aire abierto y labios flojos; no empujes con la presión. Con la nota que no sale, parás y volvés a empezar.',
  },
  {
    id: 'octavas', nombre: 'Del pedal a la octava, ida y vuelta', chart: 'Bb7 | Bb7', tempo: 60,
    line: 'Bb2:2 Bb3:2 F4:2 Bb3:2 | Bb2:2 Bb3:2 Bb2:2 r:2',
    ayuda: 'Todo al aire, sin pistones: pedal, octava, quinta y vuelta, ligado y sin cortar el aire. Sirve para que la embocadura no se cierre al volver de lo agudo a lo grave.',
  },
  {
    id: 'contra', nombre: 'Contrapedales (Si♭1 hacia abajo)', chart: 'Bb7 | Bb7', tempo: 50,
    line: 'Bb1:4 A1:4 | Ab1:4 G1:4',
    ayuda: 'El primer contrapedal (Do2 escrito) y tres semitonos hacia abajo, cada uno largo. Es un registro de efecto: tocalo sólo si te sale sin tensión, y descansá entre repeticiones.',
  },
];

export const pedalLick = (e: EjercicioPedal): Lick => ({ id: `pedal-${e.id}`, name: e.nombre, key: 'Bb', mode: 'major', tempo: e.tempo, chart: e.chart, line: e.line, idea: e.ayuda });

/** Un paso de la rutina de calentamiento. */
export interface PasoRutina {
  id: string;
  titulo: string;
  minutos: number;
  que: string;
  href: string;
}

type Base = Omit<PasoRutina, 'minutos'>;
const ENTRADA: Base = { id: 'largas', titulo: 'Entrar en calor: notas largas', que: 'Respirá hondo, un poco de zumbido y después notas largas en el registro medio, parejas y sin apuro. El afinador muestra cuánto se mueven.', href: '#/escucha' };
/** Lo que se trabaja a fondo: uno por vez, y va rotando. */
export const FOCOS_RUTINA: Base[] = [
  { id: 'flex', titulo: 'Flexibilidad', que: 'Un solo ejercicio de armónicos por varias posiciones, despacio. Descansá tanto como tocás.', href: '#/tecnica' },
  { id: 'escalas', titulo: 'Escalas', que: 'Una sola escala, lenta, hasta que salga pareja. Recién después cambiá de tonalidad o de tempo.', href: '#/escalas' },
  { id: 'frase', titulo: 'Una frase', que: 'Una sola frase del Vocabulario: primero que salga en una tonalidad, después la llevás a otras. Las que entren, bien.', href: '#/vocabulario' },
];
/** Con menos que esto por foco no se llega a trabajar: se hacen menos cosas. */
export const MINIMO_FOCO = 10;

/** La rutina para `minutos` minutos (de 5 a 60): notas largas y pocos focos con tiempo de verdad, desde `foco` (los demás van otro día). */
export function rutina(minutos: number, foco = 0): PasoRutina[] {
  const total = Math.max(5, Math.min(60, Math.round(minutos)));
  const entrada = total < 15 ? 5 : total < 40 ? Math.max(5, Math.round(total / 4)) : 10;
  const queda = total - entrada;
  // con 10 minutos entran 5 y 5; de ahí para arriba, ningún foco baja del mínimo
  const n = queda <= 0 ? 0 : Math.max(1, Math.min(FOCOS_RUTINA.length, Math.floor(queda / MINIMO_FOCO)));
  const focos = Array.from({ length: n }, (_, k) => {
    const f = FOCOS_RUTINA[(((foco + k) % FOCOS_RUTINA.length) + FOCOS_RUTINA.length) % FOCOS_RUTINA.length];
    return { ...f, minutos: Math.floor(queda / n) + (k < queda % n ? 1 : 0) };
  });
  return [{ ...ENTRADA, minutos: entrada }, ...focos];
}

/** Un tramo de la rutina guiada: un paso o un descanso entre pasos. */
export interface TramoGuiado {
  id: string;
  titulo: string;
  segundos: number;
  que: string;
  descanso: boolean;
  href: string;
}

/** Descanso de labios entre un paso y el siguiente (no cuenta en los minutos de la rutina: se suma aparte). */
export const DESCANSO_SEG = 30;

/** La rutina como una lista de tramos para el temporizador: cada paso, con un descanso corto entre uno y otro. */
export function secuenciaGuiada(pasos: PasoRutina[], descanso = DESCANSO_SEG): TramoGuiado[] {
  const out: TramoGuiado[] = [];
  pasos.forEach((p, i) => {
    if (i > 0 && descanso > 0) out.push({ id: `descanso-${i}`, titulo: 'Descanso', segundos: descanso, que: 'Sacá la boquilla de los labios, respirá y relajá la cara.', descanso: true, href: '#/tecnica' });
    out.push({ id: p.id, titulo: p.titulo, segundos: p.minutos * 60, que: p.que, descanso: false, href: p.href });
  });
  return out;
}

/** Registro: la nota más aguda y la más grave que salieron limpias cada día. */
export interface FilaRegistro {
  day: number;
  midi: number;
  /** Verdadero si es la nota más grave del día (si falta, es la más aguda). */
  grave?: true;
}
export const MAX_FILAS_REGISTRO = 400;

const porDia = (a: FilaRegistro, b: FilaRegistro) => a.day - b.day;

/** Anota la nota más aguda de hoy (si ya había una, queda la más aguda). */
export function anotarRegistro(rows: FilaRegistro[], day: number, midi: number): FilaRegistro[] {
  const graves = rows.filter((r) => r.grave);
  const agudas = rows.filter((r) => !r.grave);
  const hoy = agudas.find((r) => r.day === day);
  const nuevas = [...agudas.filter((r) => r.day !== day), { day, midi: Math.max(midi, hoy?.midi ?? 0) }];
  return [...nuevas, ...graves].sort(porDia).slice(-MAX_FILAS_REGISTRO);
}

/** Anota la nota más grave de hoy (si ya había una, queda la más grave). */
export function anotarGrave(rows: FilaRegistro[], day: number, midi: number): FilaRegistro[] {
  const agudas = rows.filter((r) => !r.grave);
  const graves = rows.filter((r) => r.grave);
  const hoy = graves.find((r) => r.day === day);
  const nuevas = [...graves.filter((r) => r.day !== day), { day, midi: Math.min(midi, hoy?.midi ?? 999), grave: true as const }];
  return [...agudas, ...nuevas].sort(porDia).slice(-MAX_FILAS_REGISTRO);
}

/** Mejor nota aguda de siempre y mejor de los últimos `dias` días. */
export function resumenRegistro(rows: FilaRegistro[], hoy: number, dias = 14): { mejor: number | null; reciente: number | null } {
  const agudas = rows.filter((r) => !r.grave);
  const m = (xs: FilaRegistro[]) => (xs.length ? Math.max(...xs.map((r) => r.midi)) : null);
  return { mejor: m(agudas), reciente: m(agudas.filter((r) => r.day > hoy - dias)) };
}

/** Lo mismo para la nota más grave: «mejor» es la más baja de siempre. */
export function resumenGrave(rows: FilaRegistro[], hoy: number, dias = 14): { mejor: number | null; reciente: number | null } {
  const graves = rows.filter((r) => r.grave);
  const m = (xs: FilaRegistro[]) => (xs.length ? Math.min(...xs.map((r) => r.midi)) : null);
  return { mejor: m(graves), reciente: m(graves.filter((r) => r.day > hoy - dias)) };
}
