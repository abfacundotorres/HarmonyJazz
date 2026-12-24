import type { GenOptions, MelNote } from '../exercises/generators';
import { type Chart, chordAt, CONCERT_KEYS, parseChart } from '../theory/chart';
import { type Chord, qdef } from '../theory/chords';
import { mod, parseNote, pc } from '../theory/notes';
import { type Lick, lickInKey, parseLine } from './licks';

/**
 * Frases del Vocabulario que entran en un tema: se busca en qué compases la armonía del tema es la misma que la de la frase, en la
 * tonalidad que sea, y se la lleva ahí. Se comparan la fundamental y el tipo de acorde, corchea por corchea, mientras dura la frase.
 */
export interface Lugar {
  /** Compás de arranque (0 = el primero). */
  compas: number;
  /** A qué tonalidad hay que llevarla ahí. */
  key: string;
  /** Compases que ocupa. */
  compases: number;
  /** Va al doble de velocidad (corcheas → semicorcheas): el tema pasa por los mismos acordes en la mitad de tiempo. */
  doble?: boolean;
}
export interface FraseEnTema {
  lick: Lick;
  lugares: Lugar[];
}
/** Pocas por tema: para que se peguen hay que usarlas muchas veces. */
export const MAX_FRASES_TEMA = 3;
/** Más rápido que esto, las semicorcheas dejan de ser una frase para practicar. */
export const TEMPO_MAX_DOBLE = 140;

const mismoTipo = (a: Chord, b: Chord) => qdef(a).family === qdef(b).family;

export function lugaresDe(lick: Lick, tema: Chart, doble = false): FraseEnTema | null {
  if (tema.meter) return null;
  let c: Chart;
  let notas: MelNote[];
  try {
    c = parseChart(lick.chart);
    notas = parseLine(lick.line).filter((n) => n.pitch);
  } catch {
    return null;
  }
  if (c.meter || !notas.length) return null;
  const ini = notas[0].start;
  const fin = Math.min(c.bars * 8, notas[notas.length - 1].start + 1);
  const ref = chordAt(c, ini)!.chord;
  // sólo se dobla lo que cruza un cambio: una célula de un acorde entraría en cualquier lado
  const cruza = notas.some((n) => n.start < fin && chordAt(c, n.start)!.chord !== ref);
  const buscar = (v: number): Lugar[] => {
    const compases = Math.ceil(fin / (8 * v));
    const out: Lugar[] = [];
    for (let b = 0; b + compases <= tema.bars; b++) {
      const primero = chordAt(tema, b * 8 + ini / v)?.chord;
      if (!primero) continue;
      const sube = mod(pc(primero.root) - pc(ref.root), 12);
      let entra = true;
      for (let e = ini; e < fin && entra; e++) {
        const x = chordAt(c, e)!.chord;
        const y = chordAt(tema, b * 8 + e / v)?.chord;
        entra = !!y && mismoTipo(x, y) && mod(pc(y.root) - pc(x.root), 12) === sube;
      }
      if (entra) out.push({ compas: b, key: CONCERT_KEYS[mod(pc(parseNote(lick.key)) + sube, 12)], compases, ...(v === 2 ? { doble: true } : {}) });
    }
    return out;
  };
  const lugares = [...buscar(1), ...(doble && cruza ? buscar(2) : [])].sort((a, b) => a.compas - b.compas);
  return lugares.length ? { lick, lugares } : null;
}

/** Las que entran en el tema: primero las que cruzan un cambio de acorde y, entre ésas, las que van a su velocidad y las que entran en más lugares. */
export function frasesParaTema(tema: Chart, licks: readonly Lick[], tempo = 0): FraseEnTema[] {
  const cruza = (f: FraseEnTema) => (/\S\s+\S|\|\s*\S+\s*\|\s*\S/.test(f.lick.chart.replace(/^\s*\||\|\s*$/g, '')) ? 1 : 0);
  const comoVa = (f: FraseEnTema) => (f.lugares.some((l) => !l.doble) ? 1 : 0);
  return licks.flatMap((l) => lugaresDe(l, tema, tempo <= TEMPO_MAX_DOBLE) ?? []).sort((a, b) => cruza(b) - cruza(a) || comoVa(b) - comoVa(a) || b.lugares.length - a.lugares.length);
}

/** La frase en un lugar: transportada y, si va al doble, con los tiempos por la mitad. */
export function fraseEn(lick: Lick, l: Lugar, opt: GenOptions): { chart: Chart; notes: MelNote[] } {
  const r = lickInKey(lick, l.key, opt);
  if (!l.doble) return r;
  const bars = Math.ceil(r.chart.bars / 2);
  return {
    chart: { ...r.chart, bars, chords: r.chart.chords.map((c) => ({ ...c, start: c.start / 2, dur: c.dur / 2, bar: Math.floor(c.start / 16) })) },
    notes: r.notes.map((n) => ({ ...n, start: n.start / 2, dur: n.dur / 2 })),
  };
}

/** Las frases elegidas puestas en su lugar a lo largo de la forma, por turno cuando varias entran en el mismo compás, y sin pisarse. */
export function ponerFrases(frases: readonly FraseEnTema[], tema: Chart, opt: GenOptions): MelNote[] {
  const out: MelNote[] = [];
  const veces = frases.map(() => 0);
  let libre = 0;
  for (let b = 0; b < tema.bars; b++) {
    if (b < libre) continue;
    const i = frases
      .map((f, k) => ({ k, l: f.lugares.find((x) => x.compas === b) }))
      .filter((x) => x.l)
      .sort((x, y) => veces[x.k] - veces[y.k])[0];
    if (!i) continue;
    const f = frases[i.k];
    veces[i.k]++;
    libre = b + i.l!.compases;
    const tope = Math.min(libre, tema.bars) * 8;
    for (const n of fraseEn(f.lick, i.l!, opt).notes) {
      const start = b * 8 + n.start;
      if (n.pitch && start < tope) out.push({ ...n, start, dur: Math.min(n.dur, tope - start) });
    }
  }
  return out;
}
