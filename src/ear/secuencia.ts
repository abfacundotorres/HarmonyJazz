import { chordId, CHORD_SETS, QUALITY_DEFS, type ChordSet, type EarEvent, type Rng } from './core';

/** Cuatro acordes seguidos: se reconoce la calidad de cada uno. */
export interface Secuencia {
  /** Calidad de cada acorde, en orden. */
  calidades: string[];
  /** Los acordes tocados en bloque con el piano, uno tras otro. */
  events: EarEvent[];
  /** Cómo suena cada calidad con la fundamental de ese acorde, para comparar la respuesta con la correcta. */
  opciones: { id: string; label: string }[];
}

export const LARGO_SECUENCIA = 4;
/** Cuánto dura cada acorde (segundos) y la pausa entre uno y el siguiente. */
const DURA = 1.6;
const PASO = 2;

/**
 * Cuatro acordes con las fundamentales al azar (no se repite la calidad seguida: con dos iguales no se oye el contraste). La fundamental
 * de cada uno va entre Do3 y Do♯4 y las notas se acomodan cerca de la anterior para que suene como una progresión y no como saltos.
 */
export function secuenciaAcordes(set: ChordSet, rng: Rng): Secuencia {
  const calidades: string[] = [];
  const pool = CHORD_SETS[set];
  for (let i = 0; i < LARGO_SECUENCIA; i++) {
    const posibles = pool.filter((q) => q !== calidades[i - 1]);
    calidades.push(posibles[Math.floor(rng() * posibles.length)]);
  }
  const events: EarEvent[] = [];
  let raiz = 48 + Math.floor(rng() * 12);
  calidades.forEach((q, i) => {
    if (i > 0) {
      // la nueva fundamental, a una distancia de hasta una quinta de la anterior
      const salto = [-7, -5, -4, -3, -2, 2, 3, 4, 5, 7][Math.floor(rng() * 10)];
      raiz = Math.max(48, Math.min(59, raiz + salto));
    }
    for (const t of QUALITY_DEFS[q].tones) events.push({ midi: raiz + t, start: i * PASO, dur: DURA, voice: 'piano' });
  });
  return { calidades, events, opciones: pool.map((k) => ({ id: k, label: QUALITY_DEFS[k].label })) };
}

/** Qué tal salió: acierto de cada acorde y los ítems de estadística que corresponden (una calidad por acorde, en bloque). */
export function corregirSecuencia(s: Secuencia, respuestas: (string | undefined)[]): { ok: boolean[]; aciertos: number; items: { id: string; right: boolean }[] } {
  const ok = s.calidades.map((q, i) => respuestas[i] === q);
  return { ok, aciertos: ok.filter(Boolean).length, items: s.calidades.map((q, i) => ({ id: chordId('block', q), right: ok[i] })) };
}
