/**
 * Dictado de frases reales: suena una frase (con la armonía de abajo, en una tonalidad al azar) y se escribe de oído. Núcleo puro:
 * arma lo que suena y corrige lo escrito comparando alturas (el ritmo no se corrige: se pide sólo la melodía).
 */
import type { Lick } from '../content/licks';
import { lickInKey } from '../content/licks';
import { chordTones } from '../theory/chords';
import { CYCLE_OF_FOURTHS } from '../theory/chart';
import { midi, placeNear } from '../theory/notes';
import type { GenOptions } from '../exercises/generators';
import type { EarEvent, Rng } from './core';

export interface FraseDictado {
  lick: Lick;
  key: string;
  /** Alturas (MIDI, concierto) de las notas que suenan, en orden. */
  midis: number[];
  events: EarEvent[];
}

/** Segundos por corchea al tocar la frase (rectas, a tempo cómodo para escuchar). */
export const SEG_CORCHEA = 0.3;
const ENTRADA = 1.2;

/** Elige una frase (sin repetir la anterior) y una tonalidad, y arma lo que suena: piano con cada acorde y trompeta con la línea. */
export function fraseDictado(licks: Lick[], rng: Rng, opt: GenOptions, anterior?: string): FraseDictado {
  const cand = licks.filter((l) => l.id !== anterior);
  const lick = cand[Math.floor(rng() * cand.length)] ?? licks[0];
  const key = CYCLE_OF_FOURTHS[Math.floor(rng() * 12)];
  const { chart, notes } = lickInKey(lick, key, opt);
  const events: EarEvent[] = [];
  for (const c of chart.chords) {
    const root = midi(placeNear(c.chord.root, 48, 'near'));
    const tonos = chordTones(c.chord).slice(0, 4);
    const t0 = ENTRADA + c.start * SEG_CORCHEA;
    const dur = c.dur * SEG_CORCHEA * 0.95;
    events.push({ midi: root - 12 >= 36 ? root - 12 : root, start: t0, dur, voice: 'piano' });
    for (const n of tonos.slice(1)) events.push({ midi: midi(placeNear(n, 60, 'near')), start: t0, dur, voice: 'piano' });
  }
  const midis: number[] = [];
  for (const n of notes) {
    if (!n.pitch) continue;
    const m = midi(n.pitch);
    midis.push(m);
    events.push({ midi: m, start: ENTRADA + n.start * SEG_CORCHEA, dur: Math.max(0.15, n.dur * SEG_CORCHEA * 0.9), voice: 'horn' });
  }
  return { lick, key, midis, events };
}

export type Marca = 'ok' | 'octava' | 'falta';

export interface Correccion {
  /** Una marca por nota de la frase. */
  marcas: Marca[];
  /** Notas escritas que no corresponden a ninguna de la frase. */
  sobran: number;
  aciertos: number;
}

/**
 * Compara lo escrito con la frase por alturas: la subsecuencia común más larga cuenta como acierto; de lo que queda, una nota con
 * el nombre correcto pero otra octava se marca aparte.
 */
export function corregirDictado(original: number[], escrito: number[]): Correccion {
  const n = original.length;
  const m = escrito.length;
  const L: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = original[i] === escrito[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const marcas: Marca[] = new Array<Marca>(n).fill('falta');
  const usadaE = new Array<boolean>(m).fill(false);
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (original[i] === escrito[j]) {
      marcas[i] = 'ok';
      usadaE[j] = true;
      i++;
      j++;
    } else if (L[i + 1][j] >= L[i][j + 1]) i++;
    else j++;
  }
  for (let k = 0; k < n; k++) {
    if (marcas[k] !== 'falta') continue;
    const e = escrito.findIndex((x, idx) => !usadaE[idx] && ((x % 12) + 12) % 12 === ((original[k] % 12) + 12) % 12);
    if (e >= 0) {
      marcas[k] = 'octava';
      usadaE[e] = true;
    }
  }
  return { marcas, sobran: usadaE.filter((u) => !u).length, aciertos: marcas.filter((x) => x === 'ok').length };
}
