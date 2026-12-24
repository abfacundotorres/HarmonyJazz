import type { GenOptions, MelNote } from '../exercises/generators';
import { type Chart, chordAt, CONCERT_KEYS, parseChart } from '../theory/chart';
import { type Chord, qdef } from '../theory/chords';
import { mod, parseNote, pc } from '../theory/notes';
import { type Lick, lickInKey, parseLine } from './licks';

/**
 * Frases del Vocabulario que entran en un tema: se busca en qué compases la armonía del tema es la misma que la de la frase, en la
 * tonalidad que sea, y se la lleva ahí. Se comparan la fundamental y el tipo de acorde, corchea por corchea, mientras dura la frase.
 */
export interface FraseEnTema {
  lick: Lick;
  /** Dónde entra: compás de arranque (0 = el primero) y a qué tonalidad hay que llevarla ahí. */
  lugares: { compas: number; key: string }[];
  /** Compases que ocupa. */
  compases: number;
}
/** Pocas por tema: para que se peguen hay que usarlas muchas veces. */
export const MAX_FRASES_TEMA = 3;

const mismoTipo = (a: Chord, b: Chord) => qdef(a).family === qdef(b).family;

export function lugaresDe(lick: Lick, tema: Chart): FraseEnTema | null {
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
  const compases = Math.ceil(fin / 8);
  const ref = chordAt(c, ini)!.chord;
  const lugares: FraseEnTema['lugares'] = [];
  for (let b = 0; b + compases <= tema.bars; b++) {
    const primero = chordAt(tema, b * 8 + ini)?.chord;
    if (!primero) continue;
    const sube = mod(pc(primero.root) - pc(ref.root), 12);
    let entra = true;
    for (let e = ini; e < fin && entra; e++) {
      const x = chordAt(c, e)!.chord;
      const y = chordAt(tema, b * 8 + e)?.chord;
      entra = !!y && mismoTipo(x, y) && mod(pc(y.root) - pc(x.root), 12) === sube;
    }
    if (entra) lugares.push({ compas: b, key: CONCERT_KEYS[mod(pc(parseNote(lick.key)) + sube, 12)] });
  }
  return lugares.length ? { lick, lugares, compases } : null;
}

/** Las que entran en el tema: primero las que cruzan un cambio de acorde y, entre ésas, las que entran en más lugares. */
export function frasesParaTema(tema: Chart, licks: readonly Lick[]): FraseEnTema[] {
  const cruza = (f: FraseEnTema) => (/\S\s+\S|\|\s*\S+\s*\|\s*\S/.test(f.lick.chart.replace(/^\s*\||\|\s*$/g, '')) ? 1 : 0);
  return licks.flatMap((l) => lugaresDe(l, tema) ?? []).sort((a, b) => cruza(b) - cruza(a) || b.lugares.length - a.lugares.length);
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
    libre = b + f.compases;
    const tope = Math.min(libre, tema.bars) * 8;
    for (const n of lickInKey(f.lick, i.l!.key, opt).notes) {
      const start = b * 8 + n.start;
      if (n.pitch && start < tope) out.push({ ...n, start, dur: Math.min(n.dur, tope - start) });
    }
  }
  return out;
}
