import { barLen, beatsPerBar, type Chart, sliceChart } from '../theory/chart';
import { type Chord, parseChord, qdef } from '../theory/chords';
import { pc, parseNote } from '../theory/notes';
import { isBallad, mulberry32, type Style } from './patterns';

/**
 * Lo que rodea a la forma cuando se toca con otros: la intro, el final y los silencios de la banda. Funciones puras; el motor las hace sonar.
 */

/** Corchea (con decimales: las semicorcheas) → pulsos, con swing: la segunda corchea del pulso cae en `swing` y lo de adentro se reparte parejo. */
export function corcheasAPulsos(e: number, swing: number): number {
  const p = Math.floor(e / 2);
  const f = e - p * 2;
  return p + (f <= 1 ? f * swing : swing + (f - 1) * (1 - swing));
}

// ---------- intro ----------

/** La intro son los últimos compases de la forma: es la más común en una jam, y deja a todos parados en el comienzo. */
export const LARGO_INTRO = 4;
export const tramoIntro = (c: Chart): Chart | null => (c.bars >= LARGO_INTRO * 2 ? sliceChart(c, c.bars - LARGO_INTRO, c.bars - 1) : null);

// ---------- final ----------

export interface Final {
  /** Repeticiones de la última frase. `hasta`: compases que suenan (lo que sigue es la llegada, que toca `acorde`). */
  pasadas: { chart: Chart; hasta: number }[];
  /** Acorde final, sostenido. */
  acorde: Chord;
  /** La última pasada va frenando (baladas). */
  frena: boolean;
}

/** Acorde de reposo del tema: el de su tonalidad, con la calidad con que aparece. Sin tonalidad, el último que no sea dominante. */
export function acordeDeReposo(chart: Chart, tono?: string | null, menor = false): Chord {
  if (tono) {
    const r = pc(parseNote(tono));
    // el blues reposa en un dominante: si el tema arranca así, termina así
    const primero = chart.chords[0]?.chord;
    if (primero && pc(primero.root) === r && qdef(primero).family === 'dominant') return parseChord(`${tono}7`);
    return parseChord(tono + (menor ? 'm6' : '6'));
  }
  const estables = chart.chords.filter((c) => ['major', 'minor'].includes(qdef(c.chord).family));
  return (estables[estables.length - 1] ?? chart.chords[chart.chords.length - 1]).chord;
}

/**
 * El final: la última frase dos veces más (tres en total, con la que cierra la forma) y el acorde de reposo. En las baladas, una sola vez
 * más y frenando. En la última pasada se corta donde llega la tónica, para no sostenerla dos veces.
 */
export function armarFinal(chart: Chart, style: Style, tono?: string | null, menor = false): Final {
  const frase = sliceChart(chart, Math.max(0, chart.bars - 4), chart.bars - 1);
  const acorde = acordeDeReposo(chart, tono, menor);
  const r = pc(acorde.root);
  const llega = frase.chords.find((c) => c.bar >= 1 && c.start === c.bar * barLen(frase) && pc(c.chord.root) === r);
  const hasta = llega ? llega.bar : frase.bars;
  const cuerpo = sliceChart(frase, 0, hasta - 1);
  const bl = barLen(frase);
  // el compás de la llegada va en la grilla para que el bajo se dirija ahí, pero no suena como los demás
  const ultima: Chart = { ...cuerpo, bars: hasta + 1, chords: [...cuerpo.chords, { chord: acorde, bar: hasta, start: hasta * bl, dur: bl }] };
  const frena = isBallad(style);
  return { pasadas: [...(frena ? [] : [{ chart: frase, hasta: frase.bars }]), { chart: ultima, hasta }], acorde, frena };
}

/** Hasta qué fracción del tempo se frena al final de una balada. */
export const FRENO = 0.6;
/** Segundos desde el comienzo de un tramo de `total` pulsos hasta el pulso `p`, si el tempo baja en línea recta hasta `FRENO`. */
export const segundosFrenando = (p: number, total: number, beat: number) => {
  const k = (1 - FRENO) / total;
  return (-Math.log(1 - k * Math.min(p, total)) / k + Math.max(0, p - total) / FRENO) * beat;
};
/** Cuánto se sostiene el acorde final (segundos). */
export const segundosAcorde = (bpb: number, beat: number) => Math.min(6, Math.max(2.5, 2 * bpb * beat));

export const duracionFinal = (f: Final, tempo: number): number => {
  const beat = 60 / tempo;
  return f.pasadas.reduce((s, p, i) => {
    const pulsos = p.hasta * beatsPerBar(p.chart);
    return s + (f.frena && i === f.pasadas.length - 1 ? segundosFrenando(pulsos, pulsos, beat) : pulsos * beat);
  }, segundosAcorde(beatsPerBar(f.pasadas[0].chart), beat));
};

// ---------- silencios de la banda ----------

export type LargoSilencio = '2' | '4' | 'mezcla';
export const LARGOS_SILENCIO: { id: LargoSilencio; nombre: string }[] = [
  { id: '2', nombre: '2 compases' }, { id: '4', nombre: '4 compases' }, { id: 'mezcla', nombre: 'De todo, hasta 8' },
];
const OPCIONES: Record<LargoSilencio, number[]> = { '2': [2], '4': [4], mezcla: [2, 4, 4, 8] };
export type Silencio = (vuelta: number, compas: number) => boolean;

/**
 * En qué compases se calla la banda en una vuelta: uno cada dieciséis, en un lugar que no se anuncia y con dos compases de banda antes, como
 * mínimo. La primera vuelta va entera, para asentar la forma. Siempre sale lo mismo con la misma semilla.
 */
export function silenciosDe(semilla: number, vuelta: number, compases: number, largo: LargoSilencio): [number, number][] {
  if (vuelta < 1) return [];
  const r = mulberry32((semilla * 7919 + vuelta * 104729) >>> 0);
  const out: [number, number][] = [];
  for (let desde = 0; desde < compases; desde += 16) {
    const tramo = Math.min(16, compases - desde);
    const caben = OPCIONES[largo].filter((n) => n + 2 <= tramo);
    if (!caben.length) continue;
    const n = caben[Math.floor(r() * caben.length)];
    const a = desde + 2 + Math.floor(r() * (tramo - n - 1));
    out.push([a, a + n - 1]);
  }
  return out;
}

/** `vueltas`: si se sabe cuántas son, la última también va entera (es la melodía final). */
export const silencio = (semilla: number, compases: number, largo: LargoSilencio, vueltas?: number): Silencio => (vuelta, compas) =>
  (vueltas === undefined || vuelta < vueltas - 1) && silenciosDe(semilla, vuelta, compases, largo).some(([a, b]) => compas >= a && compas <= b);
