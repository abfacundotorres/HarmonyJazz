/**
 * Motivo y desarrollo: la app propone un motivo corto sobre el primer acorde del tema (armado con reglas, no es la melodía de ningún
 * tema), lo toca al comienzo de cada chorus, y vos lo desarrollás: repetirlo sobre otros acordes, en otra altura, variado. Después se mira
 * la toma y se cuentan las veces que el motivo vuelve (idéntico o con el mismo dibujo) y en cuántos acordes distintos.
 */
import type { MelNote } from '../exercises/generators';
import { chordAt, type Chart } from '../theory/chart';
import { chordTones } from '../theory/chords';
import { midi, placeNear } from '../theory/notes';
import { frasesDe } from './retosSolo';

export interface Motivo {
  /** Notas en concierto, empezando en el primer compás. */
  notas: MelNote[];
  /** Saltos entre notas consecutivas, en semitonos. */
  intervalos: number[];
}

/** Ritmos de un compás (inicio y duración en corcheas): todos con un contratiempo para que no suene a escala. */
const RITMOS: [number, number][][] = [
  [[1, 1], [2, 1], [3, 2], [6, 2]],
  [[0, 2], [2, 1], [3, 1], [4, 4]],
  [[1, 1], [2, 1], [3, 1], [4, 2]],
  [[0, 1], [1, 1], [2, 2], [5, 1], [6, 2]],
];
/** Dibujos: índice de nota del acorde (0 = fundamental, 1 = 3.ª, 2 = 5.ª, 3 = 7.ª, 4 = fundamental arriba). */
const DIBUJOS: number[][] = [
  [1, 2, 3, 2],
  [2, 3, 4, 3, 1],
  [0, 1, 2, 1],
  [3, 2, 1, 2, 0],
  [1, 3, 2, 1],
];

/** Motivo desde un número (semilla): el mismo número da el mismo motivo para la misma progresión. */
export function generarMotivo(chart: Chart, semilla: number): Motivo | null {
  const c = chart.chords[0]?.chord;
  if (!c) return null;
  const tones = chordTones(c); // fundamental, 3.ª, 5.ª, 7.ª…
  if (tones.length < 3) return null;
  const ritmo = RITMOS[Math.abs(semilla) % RITMOS.length];
  const candidatos = DIBUJOS.filter((d) => d.length === ritmo.length);
  const dibujo = (candidatos.length ? candidatos : DIBUJOS)[(Math.abs(semilla) + Math.floor(Math.abs(semilla) / RITMOS.length)) % (candidatos.length || DIBUJOS.length)];
  let ref = 62; // alrededor de Re4 (concierto): cómodo en trompeta
  const notas: MelNote[] = [];
  ritmo.forEach(([start, dur], i) => {
    const idx = dibujo[i % dibujo.length];
    const nota = tones[idx % tones.length];
    const pitch = placeNear(nota, idx >= tones.length ? ref + 7 : ref, idx >= tones.length ? 'up' : 'near');
    ref = midi(pitch);
    notas.push({ start, dur, pitch });
  });
  const ms = notas.map((n) => midi(n.pitch!));
  return { notas, intervalos: ms.slice(1).map((m, i) => m - ms[i]) };
}

export interface Desarrollo {
  /** Veces que apareció idéntico (mismos saltos, aunque sea en otra altura). */
  exactas: number;
  /** Veces que apareció con el mismo dibujo (sube/baja igual) pero distintos saltos. */
  variaciones: number;
  /** En cuántos acordes distintos de la forma apareció. */
  acordes: number;
  logrado: boolean;
}

export const MIN_APARICIONES = 3;
export const MIN_ACORDES = 2;

const signo = (n: number) => (n > 0 ? 1 : n < 0 ? -1 : 0);

/** Cuenta cuántas veces vuelve el motivo en lo que tocaste. Cada frase aporta como mucho una aparición. */
export function desarrollo(motivo: Motivo, notas: MelNote[], chart: Chart): Desarrollo {
  const tocadas = notas.filter((n) => n.pitch).sort((a, b) => a.start - b.start);
  const m = motivo.intervalos.length;
  let exactas = 0;
  let variaciones = 0;
  const acordes = new Set<number>();
  if (m < 2) return { exactas, variaciones, acordes: 0, logrado: false };
  for (const f of frasesDe(tocadas)) {
    const ms = f.map((n) => midi(n.pitch!));
    const saltos = ms.slice(1).map((x, i) => x - ms[i]);
    let mejor: 'exacta' | 'variacion' | null = null;
    let donde = 0;
    for (let i = 0; i + m <= saltos.length; i++) {
      const v = saltos.slice(i, i + m);
      if (v.every((x, k) => x === motivo.intervalos[k])) {
        mejor = 'exacta';
        donde = i;
        break;
      }
      if (!mejor && v.every((x, k) => signo(x) === signo(motivo.intervalos[k]) && Math.abs(Math.abs(x) - Math.abs(motivo.intervalos[k])) <= 2)) {
        mejor = 'variacion';
        donde = i;
      }
    }
    if (!mejor) continue;
    if (mejor === 'exacta') exactas++;
    else variaciones++;
    const cc = chordAt(chart, f[donde].start);
    if (cc) acordes.add(chart.chords.indexOf(cc));
  }
  return { exactas, variaciones, acordes: acordes.size, logrado: exactas + variaciones >= MIN_APARICIONES && acordes.size >= MIN_ACORDES };
}
