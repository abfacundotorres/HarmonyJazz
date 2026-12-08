/**
 * Corrección por armonía de lo que leyó el OCR: con la tonalidad del tema, un acorde que no cuadra se marca y se propone el más
 * probable (nunca se aplica solo). Cubre las confusiones típicas de la letra manuscrita:
 *  - un acorde mayor «pelado» sobre un grado que en la tonalidad es menor (se perdió el «-»: F# en vez de F#-);
 *  - un acorde de otra tonalidad cuya raíz está a un tono o un semitono de un acorde de la misma calidad que sí es de la tonalidad
 *    (C△7 en lugar de D△7 en La mayor / Fa# menor).
 */
import { type Chord, parseChord, QUALITIES } from '../theory/chords';
import { degreeNote, mod, noteName, parseNote, pc } from '../theory/notes';

export interface Sugerencia {
  de: string;
  a: string;
  motivo: string;
}

const GRADOS = [0, 2, 4, 5, 7, 9, 11];
type Fam = 'major' | 'minor' | 'dominant' | 'halfdim' | 'dim';
// qué familias de acorde son normales en cada grado de la escala mayor (V admite dominante; el resto, la diatónica)
const NORMAL: Fam[][] = [['major'], ['minor'], ['minor'], ['major'], ['major', 'dominant'], ['minor'], ['halfdim', 'dim']];
const DEGREE_NAME = ['1', '2', '3', '4', '5', '6', '7'];

/** Sugerencias por (compás, acorde) para `bars` (los acordes de cada compás de la grilla). */
export function sugerirAcordes(bars: string[][], key: string | null, mode: 'major' | 'minor'): Map<string, Sugerencia> {
  const out = new Map<string, Sugerencia>();
  if (!key) return out;
  let tonica;
  try {
    tonica = parseNote(key);
  } catch {
    return out;
  }
  // las siete notas de la escala mayor (de la tonalidad o de su relativa mayor), bien escritas
  const mayor = mode === 'minor' ? degreeNote(tonica, 'b3') : tonica;
  const notas = DEGREE_NAME.map((d) => degreeNote(mayor, d));
  const pcMayor = pc(mayor);
  const grado = (n: number) => GRADOS.indexOf(mod(n - pcMayor, 12));

  bars.forEach((acordes, b) => acordes.forEach((sym, i) => {
    let c: Chord;
    try {
      c = parseChord(sym);
    } catch {
      return;
    }
    if (c.bass) return;
    const fam = QUALITIES[c.quality].family;
    const g = grado(pc(c.root));
    const clave = `${b}:${i}`;
    if (g >= 0) {
      // acorde mayor sin más sobre un grado menor: se perdió el «-»
      if (c.quality === 'maj' && c.suffix === '' && NORMAL[g].includes('minor')) out.set(clave, { de: sym, a: `${noteName(c.root)}-`, motivo: `en esta tonalidad ${noteName(c.root)} es un acorde menor: ¿se perdió el «-»?` });
      return;
    }
    if (fam === 'dominant') return; // dominantes secundarios y cambios de modo son normales en jazz
    // raíz fuera de la tonalidad: el grado cercano cuya calidad normal coincide
    const cand = notas
      .map((n, k) => ({ n, k, d: mod(pc(n) - pc(c.root) + 6, 12) - 6 }))
      .filter((x) => Math.abs(x.d) <= 2 && NORMAL[x.k].includes(fam))
      .sort((p, q) => Math.abs(p.d) - Math.abs(q.d));
    if (!cand.length || (cand[1] && Math.abs(cand[1].d) === Math.abs(cand[0].d))) return;
    const a = noteName(cand[0].n) + c.suffix;
    out.set(clave, { de: sym, a, motivo: `${noteName(c.root)} no es de la tonalidad; ¿era ${a}?` });
  }));
  return out;
}
