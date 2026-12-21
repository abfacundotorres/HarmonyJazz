/**
 * Qué escala conviene sobre cada acorde de un tema según adónde va y en qué tonalidad está. La «Ayuda memoria» da una escala fija por
 * tipo de acorde; acá el contexto decide: un G7 que resuelve a Do menor pide ♭9 y ♭13, y el mismo G7 hacia Do mayor, 9 y 13.
 *
 * Es una guía por reglas sobre los símbolos del cifrado (no mira la melodía): casi siempre hay más de una opción buena, por eso cada
 * sugerencia lleva el motivo y, cuando la hay, una alternativa.
 */
import { chordSymbol, qdef, type Chord } from '../theory/chords';
import type { Chart } from '../theory/chart';
import { mod, pc } from '../theory/notes';
import { mapaArmonico } from './mapaArmonico';

export interface SugerenciaEscala {
  chord: Chord;
  /** Compases (1-based, como se leen en la grilla) donde pasa lo mismo. */
  compases: number[];
  /** Id de la escala (`SCALES`). */
  escala: string;
  /** Tensiones que mejor suenan, escritas como se leen. */
  tensiones: string;
  motivo: string;
  alternativa?: string;
}

const TENSIONES: Record<string, string> = {
  ionian: '9, 13 (la 4.ª, de paso: choca con la 3.ª)',
  lydian: '9, ♯11, 13',
  dorian: '9, 11, 13',
  phrygian: '♭9, 11, ♭13',
  aeolian: '9, 11, ♭13',
  locrian: '♭9, 11, ♭13',
  locrian2: '9, 11, ♭13',
  melodicMinor: '9, 11, 13',
  mixolydian: '9, 13',
  lydianDominant: '9, ♯11, 13',
  mixolydianb6: '9, ♭13',
  altered: '♭9, ♯9, ♯11, ♭13',
  phrygianDominant: '♭9, ♭13',
  halfWhole: '♭9, ♯9, ♯11, 13',
  wholeHalf: '9, 11, ♭13, 7.ª mayor',
  wholeTone: '9, ♯11, ♯5',
};

interface Reglas {
  escala: string;
  motivo: string;
  alternativa?: string;
}

const nombre = (c: Chord) => chordSymbol(c, true);

function paraDominante(c: Chord, sig: Chord | undefined, tonica: { pc: number; menor: boolean } | null): Reglas {
  switch (c.quality) {
    case '7alt': return { escala: 'altered', motivo: 'El cifrado ya pide un dominante alterado.' };
    case '7b9': return { escala: 'halfWhole', motivo: 'Con ♭9 en el cifrado: la disminuida semitono-tono tiene todas las notas del acorde y sus tensiones.' };
    case '7b9b13': return { escala: 'phrygianDominant', motivo: 'El cifrado pide ♭9 y ♭13: es el color de un dominante que va a un menor.' };
    case '7#11': return { escala: 'lydianDominant', motivo: 'Con ♯11 en el cifrado: lidia ♭7.' };
    case '7b13': return { escala: 'mixolydianb6', motivo: 'Con ♭13 en el cifrado: mixolidia ♭13.' };
    case '7#5': return { escala: 'wholeTone', motivo: 'Con ♯5 en el cifrado: escala de tonos enteros.' };
    case '7sus': return { escala: 'mixolydian', motivo: 'Dominante suspendido: mixolidia, sin tocar la 3.ª mayor (el acorde la reemplaza por la 4.ª).' };
    default:
  }
  const d = pc(c.root);
  if (sig) {
    const t = pc(sig.root);
    const fam = qdef(sig).family;
    if (mod(t - d, 12) === 5) {
      if (fam === 'minor' || fam === 'halfdim') return { escala: 'phrygianDominant', motivo: `Resuelve a ${nombre(sig)}, un acorde menor: ♭9 y ♭13 tiran hacia él.`, alternativa: 'altered' };
      if (fam === 'dominant') return { escala: 'mixolydian', motivo: `Resuelve a ${nombre(sig)}, otro dominante (cadena de dominantes): mixolidia en cada uno; ♭9 y ♭13 si querés tensión.`, alternativa: 'altered' };
      return { escala: 'mixolydian', motivo: `Resuelve a ${nombre(sig)}, mayor: mixolidia (9 y 13); alterada si querés más tensión.`, alternativa: 'altered' };
    }
    if (mod(d - t, 12) === 1) return { escala: 'lydianDominant', motivo: `Baja un semitono a ${nombre(sig)}: es un sustituto tritonal (♭II7), y su escala natural es la lidia ♭7.` };
  }
  if (tonica && d === tonica.pc) return { escala: 'mixolydian', motivo: 'Dominante sobre la tónica (blues): mixolidia, o la escala de blues.', alternativa: 'blues' };
  return { escala: 'mixolydian', motivo: 'Dominante que no resuelve por quinta: mixolidia, sin tensiones alteradas.' };
}

function paraMayor(c: Chord, tonica: { pc: number; menor: boolean } | null): Reglas {
  if (c.quality === 'maj7#11') return { escala: 'lydian', motivo: 'Con ♯11 en el cifrado: lidia.' };
  if (!tonica) return { escala: 'ionian', motivo: 'Acorde mayor: escala mayor (jónica); lidia si buscás un color más abierto.', alternativa: 'lydian' };
  const g = mod(pc(c.root) - tonica.pc, 12);
  if (!tonica.menor && g === 0) return { escala: 'ionian', motivo: 'Tónica mayor: la escala mayor. La 4.ª sólo de paso, porque choca con la 3.ª.', alternativa: 'lydian' };
  if (!tonica.menor && g === 5) return { escala: 'lydian', motivo: 'Es el IV mayor: la lidia (♯11 en lugar de la 4.ª) es su escala natural.', alternativa: 'ionian' };
  if (tonica.menor && g === 3) return { escala: 'ionian', motivo: 'Es el III mayor (el relativo mayor): escala mayor.', alternativa: 'lydian' };
  if (g === 1 || g === 3 || g === 8 || g === 10) return { escala: 'lydian', motivo: 'Mayor fuera de la tonalidad (acorde prestado): la lidia le queda más natural.', alternativa: 'ionian' };
  return { escala: 'ionian', motivo: 'Acorde mayor: escala mayor.', alternativa: 'lydian' };
}

function paraMenor(c: Chord, sig: Chord | undefined, tonica: { pc: number; menor: boolean } | null): Reglas {
  if (c.quality === 'm6' || c.quality === 'mMaj7') return { escala: 'melodicMinor', motivo: 'Menor con 6.ª o 7.ª mayor: la menor melódica.' };
  if (!tonica) return { escala: 'dorian', motivo: 'Acorde menor: dórica (la 6.ª natural le da el aire del jazz).' };
  const g = mod(pc(c.root) - tonica.pc, 12);
  const llegaV = sig && qdef(sig).family === 'dominant' && mod(pc(sig.root) - pc(c.root), 12) === 5;
  if (!tonica.menor && g === 2) return { escala: 'dorian', motivo: llegaV ? `Es el ii y va a ${nombre(sig!)} (el V): dórica.` : 'Es el ii: dórica.' };
  if (!tonica.menor && g === 4) return { escala: 'phrygian', motivo: 'Es el iii: la frigia (♭9 natural del modo).', alternativa: 'dorian' };
  if (!tonica.menor && g === 9) return { escala: 'aeolian', motivo: 'Es el vi: eólica (menor natural, con ♭13).', alternativa: 'dorian' };
  if (tonica.menor && g === 0) return { escala: 'dorian', motivo: 'Tónica menor: dórica, o melódica menor si querés la 7.ª mayor.', alternativa: 'melodicMinor' };
  return { escala: 'dorian', motivo: 'Acorde menor: dórica.', alternativa: 'aeolian' };
}

/** Reglas para un acorde en su lugar de la progresión; null si no hay nada que sugerir. */
export function reglasDe(c: Chord, sig: Chord | undefined, tonica: { pc: number; menor: boolean } | null): Reglas {
  switch (qdef(c).family) {
    case 'dominant': return paraDominante(c, sig, tonica);
    case 'major': return paraMayor(c, tonica);
    case 'minor': return paraMenor(c, sig, tonica);
    case 'halfdim': {
      const llegaV = sig && qdef(sig).family === 'dominant' && mod(pc(sig.root) - pc(c.root), 12) === 5;
      return llegaV
        ? { escala: 'locrian2', motivo: `Es el ii de un menor y va a ${nombre(sig!)}: locria ♮2 (la 9.ª natural suena mejor que la ♭9).`, alternativa: 'locrian' }
        : { escala: 'locrian', motivo: 'Semidisminuido sin dominante que lo siga: locria.', alternativa: 'locrian2' };
    }
    default: return { escala: 'wholeHalf', motivo: 'Disminuido: la escala tono-semitono, que repite la forma del acorde cada tercera menor.' };
  }
}

/**
 * Una sugerencia por cada acorde distinto del tema con su contexto (el mismo acorde con el mismo destino se junta). `orden` traduce el
 * compás que suena al escrito. `tonica` se estima si no se pasa.
 */
export function escalasEnContexto(chart: Chart, opts: { tonica?: { pc: number; menor: boolean }; orden?: readonly number[] } = {}): SugerenciaEscala[] {
  const tonica = opts.tonica ?? mapaArmonico(chart, { orden: opts.orden }).tonica ?? null;
  const t = tonica ? { pc: tonica.pc, menor: tonica.menor } : null;
  const cs = chart.chords;
  const grupos = new Map<string, SugerenciaEscala>();
  cs.forEach((cc, i) => {
    // el acorde siguiente distinto (en un tema que da la vuelta, el último va al primero)
    let sig: Chord | undefined;
    for (let k = 1; k <= cs.length; k++) {
      const x = cs[(i + k) % cs.length].chord;
      if (chordSymbol(x) !== chordSymbol(cc.chord)) {
        sig = x;
        break;
      }
    }
    const r = reglasDe(cc.chord, sig, t);
    const clave = `${chordSymbol(cc.chord)}|${r.escala}|${r.motivo}`;
    const escrito = (opts.orden ? opts.orden[cc.bar] : cc.bar) + 1;
    const g = grupos.get(clave) ?? { chord: cc.chord, compases: [], escala: r.escala, tensiones: TENSIONES[r.escala] ?? '', motivo: r.motivo, alternativa: r.alternativa };
    if (!g.compases.includes(escrito)) g.compases.push(escrito);
    grupos.set(clave, g);
  });
  return [...grupos.values()].map((g) => ({ ...g, compases: g.compases.sort((a, b) => a - b) }));
}
