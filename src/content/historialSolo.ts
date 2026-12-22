/**
 * Historial de tus tomas: por tema, las últimas medidas de cada solo grabado (aterrizajes en guide tones, cierre de frases, aire…).
 * De ahí sale el diagnóstico de qué te conviene practicar. Se guarda lo mínimo: números cortos, no el audio ni las notas.
 */
import type { Medidas } from './retosSolo';

export interface Registro {
  /** Día (número de día) de la toma. */
  d: number;
  /** Notas detectadas. */
  n: number;
  /** % de cambios con guide tone al llegar. */
  g: number;
  /** % de notas en tiempo fuerte del acorde. */
  f: number;
  /** % de frases que cierran en el acorde. */
  e: number;
  /** % de frases que empiezan en contratiempo. */
  c: number;
  /** % de silencio. */
  s: number;
  /** Aproximaciones cromáticas. */
  a: number;
  /** Rango en semitonos. */
  r: number;
  /** Frases. */
  p: number;
}

export type Historial = Record<string, Registro[]>;

export const MAX_REGISTROS = 12;
/** Una toma con menos notas que esto no dice nada del solo (el micrófono no te oyó o casi no tocaste). */
export const MIN_NOTAS = 10;

export const aRegistro = (m: Medidas, d: number): Registro => ({ d, n: m.notas, g: m.guide, f: m.fuertes, e: m.finalAcorde, c: m.inicioContratiempo, s: m.espacio, a: m.aproximaciones, r: m.registro, p: m.frases });

/** Suma una toma al historial del tema (las últimas `MAX_REGISTROS`). Una toma casi vacía no se guarda. */
export function agregarToma(h: Historial, tema: string, m: Medidas, dia: number): Historial {
  if (m.notas < MIN_NOTAS) return h;
  const lista = [...(h[tema] ?? []), aRegistro(m, dia)].slice(-MAX_REGISTROS);
  return { ...h, [tema]: lista };
}
