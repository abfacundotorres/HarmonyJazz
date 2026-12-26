/** Lo que guarda Entrenar: el nivel de cada ejercicio, las tandas y los chequeos mensuales. */
import type { NivelEco } from './eco';
import type { NivelLectura } from './lectura';

export const PRUEBAS = [['eco', 'Eco'], ['reflejos', 'Reflejos'], ['lectura', 'Lectura'], ['pulso', 'Pulso']] as const;
export type Prueba = (typeof PRUEBAS)[number][0];
export interface Tanda {
  d: number;
  que: Prueba;
  pct: number;
  /** Nivel con que se hizo, si tiene. */
  n?: number;
}
export type Chequeo = { d: number } & Partial<Record<Prueba, number>>;
export interface Entrenar {
  eco?: NivelEco;
  lectura?: NivelLectura;
  hist?: Tanda[];
  chequeos?: Chequeo[];
}
export const MAX_TANDAS = 300;
export const MAX_CHEQUEOS = 36;
/** El chequeo usa siempre los mismos niveles: si no, no se puede comparar. */
export const NIVEL_CHEQUEO = { eco: 2 as NivelEco, lectura: 2 as NivelLectura, bpm: 80 };
export const DIAS_CHEQUEO = 28;

export const sumarTanda = (e: Entrenar, t: Tanda): Entrenar => ({ ...e, hist: [...(e.hist ?? []), t].slice(-MAX_TANDAS) });
/** Uno por día: repetirlo el mismo día pisa el anterior. */
export const sumarChequeo = (e: Entrenar, c: Chequeo): Entrenar => ({ ...e, chequeos: [...(e.chequeos ?? []).filter((x) => x.d !== c.d), c].slice(-MAX_CHEQUEOS) });
export const tocaChequeo = (e: Entrenar, hoy: number) => {
  const u = e.chequeos?.[e.chequeos.length - 1];
  return !u || hoy - u.d >= DIAS_CHEQUEO;
};
/** Los ejercicios en rotación: el que hace más que no se practica. */
export function pruebaQueToca(e: Entrenar): Prueba {
  const ultimo = (p: Prueba) => (e.hist ?? []).reduce((a, t) => (t.que === p ? Math.max(a, t.d) : a), -1);
  return PRUEBAS.map(([p]) => p).filter((p) => p !== 'pulso').reduce((a, p) => (ultimo(p) < ultimo(a) ? p : a));
}
/** «Eco 3 veces (72 a 85 %), Reflejos una vez (60 %)» en los últimos siete días; vacío si no hubo. */
export function resumenSemana(e: Entrenar, hoy: number): string {
  return PRUEBAS.flatMap(([p, nombre]) => {
    const l = (e.hist ?? []).filter((t) => t.que === p && t.d > hoy - 7 && t.d <= hoy);
    if (!l.length) return [];
    const [a, b] = [l[0].pct, l[l.length - 1].pct];
    return [`${nombre} ${l.length === 1 ? 'una vez' : `${l.length} veces`} (${l.length === 1 || a === b ? b : `${a} a ${b}`} %)`];
  }).join(', ');
}
