import { barLen, maxChordsPerBar, type Chart, type ChartChord } from '../theory/chart';
import { chordSymbol, parseChord, QUALITIES, type Chord, type Quality } from '../theory/chords';
import { INTERVAL, pc, simplify, transposeNote } from '../theory/notes';

/** Sustituciones armónicas típicas que se pueden escuchar sobre la grilla de un tema. */
export type TipoSust = 'tritono' | 'preparar';
export const TIPOS_SUST: { id: TipoSust; label: string; ayuda: string }[] = [
  {
    id: 'tritono',
    label: 'Dominante por tritono',
    ayuda: 'Un dominante que baja una quinta (G7 → C) se cambia por el que está a un tritono (D♭7 → C). Comparten la 3.ª y la 7.ª, con los papeles invertidos; el bajo pasa a bajar por semitono.',
  },
  {
    id: 'preparar',
    label: 'Preparar con II–V',
    ayuda: 'Antes de cada acorde de llegada (mayor o menor) se mete su V7, o su II–V completo si hay lugar, en la segunda mitad del acorde anterior. Es la forma más usada de dar movimiento a una grilla quieta.',
  },
];

export interface CambioSust {
  /** Compás (desde 1). */
  compas: number;
  antes: string;
  despues: string;
}

const DOMINANTES: Quality[] = ['7', '7alt', '7b9', '7b9b13', '7#11', '7b13', '7#5'];
const esDominante = (c: Chord) => DOMINANTES.includes(c.quality);
const familia = (c: Chord) => QUALITIES[c.quality].family;
const nuevo = (raiz: Chord['root'], suffix: string): Chord => parseChord(chordSymbol({ root: raiz, quality: '7', suffix: '' }) + suffix);
const pcDe = (c: Chord) => pc(c.root);

/** Cada dominante que baja una quinta se cambia por el de un tritono más allá. */
function tritono(chart: Chart): { chords: ChartChord[]; cambios: CambioSust[] } {
  const cambios: CambioSust[] = [];
  const chords = chart.chords.map((cc, i) => {
    const sig = chart.chords[(i + 1) % chart.chords.length];
    if (!esDominante(cc.chord) || cc.chord.quality === '7sus' || sig === cc) return cc;
    // sólo si resuelve como dominante: el acorde siguiente está una quinta abajo
    if (pcDe(sig.chord) !== (pcDe(cc.chord) + 5) % 12) return cc;
    const raiz = simplify(transposeNote(cc.chord.root, INTERVAL.d5));
    const chord = nuevo(raiz, '7');
    cambios.push({ compas: cc.bar + 1, antes: chordSymbol(cc.chord), despues: chordSymbol(chord) });
    return { ...cc, chord };
  });
  return { chords, cambios };
}

/** Antes de cada acorde de llegada se agrega su V7 (o su II–V). */
function preparar(chart: Chart): { chords: ChartChord[]; cambios: CambioSust[] } {
  const cambios: CambioSust[] = [];
  const bl = barLen(chart);
  const tope = maxChordsPerBar(chart.meter);
  const porCompas = (xs: ChartChord[], bar: number) => xs.filter((x) => x.bar === bar).length;
  let out: ChartChord[] = chart.chords.map((x) => ({ ...x }));
  for (let i = 0; i < chart.chords.length; i++) {
    const cc = chart.chords[i];
    const llegada = chart.chords[(i + 1) % chart.chords.length];
    const fam = familia(llegada.chord);
    if (fam !== 'major' && fam !== 'minor') continue;
    if (llegada === cc || cc.dur < 4 || (cc.start % bl) + cc.dur > bl) continue;
    const t = pcDe(llegada.chord);
    if (pcDe(cc.chord) === t) continue;
    // ya llega preparado: es su V7 o su II
    if (esDominante(cc.chord) && pcDe(cc.chord) === (t + 7) % 12) continue;
    if (familia(cc.chord) === 'minor' && pcDe(cc.chord) === (t + 2) % 12) continue;
    const menor = fam === 'minor';
    const V = nuevo(simplify(transposeNote(llegada.chord.root, INTERVAL.P5)), menor ? '7b9' : '7');
    const completo = cc.dur >= 6;
    const II = completo ? parseChord(chordSymbol({ root: simplify(transposeNote(llegada.chord.root, INTERVAL.M2)), quality: 'm7', suffix: '' }) + (menor ? 'm7b5' : 'm7')) : null;
    const nuevos = completo ? 2 : 1;
    if (porCompas(out, cc.bar) + nuevos > tope) continue;
    const largo = completo ? 4 : 2;
    const j = out.findIndex((x) => x.start === cc.start);
    const orig = out[j];
    const resto: ChartChord[] = [{ ...orig, dur: orig.dur - largo }];
    let t0 = orig.start + orig.dur - largo;
    if (II) {
      resto.push({ chord: II, bar: orig.bar, start: t0, dur: 2 });
      t0 += 2;
    }
    resto.push({ chord: V, bar: orig.bar, start: t0, dur: 2 });
    out = [...out.slice(0, j), ...resto, ...out.slice(j + 1)];
    cambios.push({ compas: cc.bar + 1, antes: chordSymbol(cc.chord), despues: `${chordSymbol(cc.chord)} ${II ? chordSymbol(II) + ' ' : ''}${chordSymbol(V)}` });
  }
  return { chords: out, cambios };
}

/** La grilla con la sustitución aplicada y la lista de lo que cambió. Con compás de 6/8 no se toca nada. */
export function sustituir(chart: Chart, tipo: TipoSust): { chart: Chart; cambios: CambioSust[] } {
  if (chart.meter === '6/8') return { chart, cambios: [] };
  const r = tipo === 'tritono' ? tritono(chart) : preparar(chart);
  return { chart: { ...chart, chords: r.chords }, cambios: r.cambios };
}
