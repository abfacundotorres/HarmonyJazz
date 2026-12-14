import { barLen, keyInterval, parseChart, transposeChart, type Chart } from '../theory/chart';
import { tonalidadesDoce, type OrdenDoce } from './lickDoce';

export interface FormaDoce {
  chart: Chart;
  /** La tonalidad de cada vuelta, en orden. */
  claves: string[];
  /** Compases de cada vuelta (la forma entera). */
  compasesPorClave: number;
}

/**
 * Una forma (blues, rhythm changes, un ii–V…) recorrida de corrido por las doce tonalidades, una vuelta completa en cada una: la
 * grilla cambia de tonalidad sola al terminar cada coro. `claveBase` es la tonalidad en la que está escrito el cifrado.
 */
export function formaEnDoce(chartTexto: string, claveBase: string, inicio: string, orden: OrdenDoce): FormaDoce {
  const base = parseChart(chartTexto);
  const claves = tonalidadesDoce(inicio, orden);
  const chords: Chart['chords'] = [];
  let bars = 0;
  for (const k of claves) {
    const c = transposeChart(base, keyInterval(claveBase, k));
    const desde = bars * barLen(base);
    for (const x of c.chords) chords.push({ ...x, bar: x.bar + bars, start: x.start + desde });
    bars += base.bars;
  }
  return { chart: { bars, chords, ...(base.meter ? { meter: base.meter } : {}) }, claves, compasesPorClave: base.bars };
}
