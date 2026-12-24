import type { DocLayout } from './chartDoc';
import type { MemoriaModo } from './memoria';

/**
 * Memorizar por partes: de dónde se cae uno a dónde repetir. Cada vez que se mira la grilla tocando de memoria queda anotado el compás; la
 * parte con más caídas se trabaja sola, después unida con la anterior (lo que se olvida suele ser la entrada) y al final en el tema entero.
 */
export interface Parte {
  nombre: string;
  /** Compases que suenan (con las repeticiones desplegadas), hasta inclusive. */
  desde: number;
  hasta: number;
}
/** Por tema, los compases en que hizo falta mirar (los últimos). */
export type Caidas = Record<string, number[]>;
export const MAX_CAIDAS = 40;

/** Las partes de la forma como suena: las secciones escritas (cada repetición cuenta aparte) o, si no hay, tramos de ocho compases (de cuatro en las formas cortas). */
export function partesDe(compases: number, layout?: DocLayout | null, orden?: readonly number[]): Parte[] {
  const cortes: { nombre: string; desde: number }[] = [];
  const orden_ = orden ?? Array.from({ length: compases }, (_, i) => i);
  if (layout?.bars.some((b) => b.section)) {
    orden_.forEach((w, i) => {
      const s = layout.bars[w]?.section;
      if (s && (w === 0 || layout.bars[w - 1]?.section !== s || (i > 0 && orden_[i - 1] !== w - 1))) cortes.push({ nombre: s, desde: i });
      else if (i === 0) cortes.push({ nombre: s || 'Comienzo', desde: 0 });
    });
  }
  if (cortes.length < 2) {
    cortes.length = 0;
    const largo = compases <= 16 ? 4 : 8;
    for (let d = 0; d < compases; d += largo) cortes.push({ nombre: '', desde: d });
  }
  const veces: Record<string, number> = {};
  const total: Record<string, number> = {};
  for (const c of cortes) total[c.nombre] = (total[c.nombre] ?? 0) + 1;
  return cortes.map((c, k) => {
    const hasta = (cortes[k + 1]?.desde ?? compases) - 1;
    veces[c.nombre] = (veces[c.nombre] ?? 0) + 1;
    const nombre = !c.nombre ? (c.desde === hasta ? `Compás ${c.desde + 1}` : `Compases ${c.desde + 1}–${hasta + 1}`) : total[c.nombre] > 1 ? `${c.nombre} (${veces[c.nombre]}.ª vez)` : c.nombre;
    return { nombre, desde: c.desde, hasta };
  });
}

export const anotarCaida = (lista: readonly number[] | undefined, compas: number): number[] => [...(lista ?? []), compas].slice(-MAX_CAIDAS);
export const caidasEn = (p: Parte, lista: readonly number[]) => lista.filter((c) => c >= p.desde && c <= p.hasta).length;
/** La parte donde más se cae (índice), o null si no hay caídas. */
export function parteFloja(partes: readonly Parte[], lista: readonly number[]): number | null {
  let mejor: number | null = null;
  partes.forEach((p, k) => {
    const n = caidasEn(p, lista);
    if (n > 0 && (mejor === null || n > caidasEn(partes[mejor], lista))) mejor = k;
  });
  return mejor;
}

export interface PasoParte {
  tramo: [number, number];
  memo: MemoriaModo;
  texto: string;
}
/** Los pasos para una parte: con la grilla, sin la grilla, unida a la anterior (la primera, a la que sigue) y el tema entero. */
export function pasosDeParte(partes: readonly Parte[], k: number): PasoParte[] {
  const p = partes[k];
  if (!p || partes.length < 2) return [];
  const vecina = partes[k === 0 ? 1 : k - 1];
  const junto: [number, number] = [Math.min(p.desde, vecina.desde), Math.max(p.hasta, vecina.hasta)];
  const entero: [number, number] = [0, partes[partes.length - 1].hasta];
  const pasos: PasoParte[] = [
    { tramo: [p.desde, p.hasta], memo: 'off', texto: 'Sola, mirando la grilla.' },
    { tramo: [p.desde, p.hasta], memo: 'oculto', texto: 'Sola, sin mirar.' },
    { tramo: junto, memo: 'oculto', texto: k === 0 ? 'Unida a la que sigue, sin mirar.' : 'Unida a la anterior, sin mirar: fijate cómo se entra.' },
  ];
  if (partes.length > 2) pasos.push({ tramo: entero, memo: 'oculto', texto: 'El tema entero, sin mirar.' });
  return pasos;
}
