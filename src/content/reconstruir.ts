/**
 * Reconstruir la forma: completar de memoria los acordes de una parte del tema, compás por compás. Lo que sale vuelve más espaciado, igual
 * que las pruebas en frío; lo que no, vuelve mañana.
 */
import { chordSymbol, type Chord } from '../theory/chords';
import type { Chart } from '../theory/chart';
import { ESPERAS } from './meta';
import type { Parte } from './partes';
import { parecidos } from './quizAcordes';

export interface Casilla {
  bar: number;
  chord: Chord;
}
export interface ParteForma {
  nombre: string;
  desde: number;
  hasta: number;
  casillas: Casilla[];
}
/** Día en que se probó, y cuántos días esperar. */
export type Formas = Record<string, Record<string, { d: number; i: number }>>;

const firma = (c: Casilla[], desde: number) => c.map((x) => `${x.bar - desde}${chordSymbol(x.chord)}`).join(' ');
/** Las partes distintas del tema (una A que se repite igual se pregunta una sola vez). */
export function partesForma(chart: Chart, partes: readonly Parte[]): ParteForma[] {
  const vistas = new Set<string>();
  return partes.flatMap((p) => {
    const casillas = chart.chords.filter((c) => c.bar >= p.desde && c.bar <= p.hasta).map(({ bar, chord }) => ({ bar, chord }));
    const f = firma(casillas, p.desde);
    if (!casillas.length || vistas.has(f)) return [];
    vistas.add(f);
    return [{ nombre: p.nombre, desde: p.desde, hasta: p.hasta, casillas }];
  });
}
export const claveParte = (p: ParteForma) => `${p.desde}-${p.hasta}`;

/** Los acordes para elegir: los de la parte y algunos parecidos, mezclados. */
export function paleta(p: ParteForma, r: () => number = Math.random): Chord[] {
  const m = new Map(p.casillas.map((c) => [chordSymbol(c.chord), c.chord]));
  const extra = p.casillas.flatMap((c) => parecidos(c.chord).slice(0, 4)).sort(() => r() - 0.5);
  const tope = Math.max(6, Math.min(12, m.size + 3));
  for (const c of extra) if (m.size < tope) m.set(chordSymbol(c), c);
  const l = [...m.values()];
  for (let i = l.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [l[i], l[j]] = [l[j], l[i]];
  }
  return l;
}
/** Con esto o más, la parte se da por recordada. */
export const RECORDADA = 90;
export function anotarForma(f: Formas, tema: string, clave: string, pct: number, dia: number): Formas {
  const antes = f[tema]?.[clave];
  // dos veces el mismo día no alarga la espera: eso no es recordar
  const i = pct < RECORDADA ? ESPERAS[0] : antes?.d === dia ? antes.i : (ESPERAS.find((e) => e > (antes?.i ?? 0)) ?? ESPERAS[ESPERAS.length - 1]);
  return { ...f, [tema]: { ...f[tema], [clave]: { d: dia, i } } };
}
/** La parte que toca: la más atrasada o, si no hay, la primera que nunca se probó. Null: por hoy está. */
export function parteQueToca(f: Formas, tema: string, partes: readonly ParteForma[], hoy: number): number | null {
  const atraso = partes.map((p) => {
    const x = f[tema]?.[claveParte(p)];
    return x ? hoy - x.d - x.i : null;
  });
  const vencida = atraso.reduce<number | null>((a, x, k) => (x !== null && x >= 0 && (a === null || x > atraso[a]!) ? k : a), null);
  if (vencida !== null) return vencida;
  const nueva = atraso.indexOf(null);
  return nueva < 0 ? null : nueva;
}
