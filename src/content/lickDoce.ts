import { barLen, CYCLE_OF_FOURTHS, keyInterval, type Chart } from '../theory/chart';
import type { GenOptions, MelNote } from '../exercises/generators';
import { lickInKey, type Lick } from './licks';

/** En qué orden se recorren las doce tonalidades. */
export type OrdenDoce = 'cuartas' | 'semitonos';
export const ORDENES_DOCE: { id: OrdenDoce; label: string }[] = [
  { id: 'cuartas', label: 'Ciclo de cuartas (C, F, B♭, E♭…)' },
  { id: 'semitonos', label: 'Por semitonos hacia arriba' },
];

const CROMATICAS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const pcDe = (k: string) => keyInterval('C', k).semis % 12;

/** Las doce tonalidades (en concierto) empezando por `inicio`. */
export function tonalidadesDoce(inicio: string, orden: OrdenDoce): string[] {
  const lista = orden === 'cuartas' ? CYCLE_OF_FOURTHS : CROMATICAS;
  const i = Math.max(0, lista.findIndex((k) => pcDe(k) === pcDe(inicio)));
  return Array.from({ length: 12 }, (_, j) => lista[(i + j) % 12]);
}

export interface LickDoce {
  chart: Chart;
  notes: MelNote[];
  /** La tonalidad de cada tramo, en orden (cada una `vueltas` veces seguidas). */
  claves: string[];
  /** Compases que dura cada tonalidad (la frase por `vueltas`). */
  compasesPorClave: number;
}

/**
 * La frase en las doce tonalidades, una detrás de otra, en un solo ejercicio: la grilla suena de corrido y la frase se repite en cada
 * tonalidad (`vueltas` veces cada una). Cada tonalidad se acomoda sola al registro elegido.
 */
export function lickEnDoce(l: Lick, inicio: string, orden: OrdenDoce, vueltas: number, opt: GenOptions): LickDoce {
  const claves = tonalidadesDoce(inicio, orden);
  const n = Math.max(1, Math.min(4, Math.round(vueltas)));
  const chords: Chart['chords'] = [];
  const notes: MelNote[] = [];
  let bars = 0;
  let meter: Chart['meter'];
  let porClave = 0;
  for (const k of claves) {
    const { chart, notes: ns } = lickInKey(l, k, opt);
    meter = chart.meter;
    porClave = chart.bars * n;
    for (let v = 0; v < n; v++) {
      const base = bars * barLen(chart);
      for (const c of chart.chords) chords.push({ ...c, bar: c.bar + bars, start: c.start + base });
      for (const x of ns) notes.push({ ...x, start: x.start + base });
      bars += chart.bars;
    }
  }
  return { chart: { bars, chords, ...(meter ? { meter } : {}) }, notes, claves, compasesPorClave: porClave };
}
