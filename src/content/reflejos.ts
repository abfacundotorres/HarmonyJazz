/**
 * Reflejos: aparece un acorde y se toca la nota pedida, en cualquier octava. Lo que cuenta es saberla sin pensar: una respuesta correcta pero
 * lenta no se da por sabida y vuelve a salir. También recorre los acordes de un tema, en orden y por las guide tones más cercanas.
 */
import { pickItem } from '../ear/core';
import { CONCERT_KEYS, type Chart } from '../theory/chart';
import { type Chord, chordDegreeNote, parseChord, qdef } from '../theory/chords';
import { mod, noteName, pc } from '../theory/notes';
import { acordesSeguidos } from './quizAcordes';

export type Clase = 'guia' | 'acorde' | 'color';
const PEDIDOS: Record<Clase, [string, string[]][]> = {
  guia: [['m7', ['b3', 'b7']], ['7', ['3', 'b7']], ['maj7', ['3', '7']]],
  acorde: [['m7', ['1', 'b3', '5', 'b7']], ['7', ['1', '3', '5', 'b7']], ['maj7', ['1', '3', '5', '7']], ['m7b5', ['1', 'b3', 'b5', 'b7']]],
  color: [['m7', ['9', '11']], ['7', ['9', '13']], ['maj7', ['9', '13']], ['7alt', ['b9', '#9', 'b13']]],
};
export const CLASES: { id: Clase; nombre: string; texto: string }[] = [
  { id: 'guia', nombre: '3.ª y 7.ª', texto: 'Las dos notas que dicen qué acorde es.' },
  { id: 'acorde', nombre: 'Todo el acorde', texto: 'Fundamental, 3.ª, 5.ª y 7.ª, con semidisminuidos.' },
  { id: 'color', nombre: 'Tensiones', texto: '9.ª, 11.ª, 13.ª y las alteradas del dominante.' },
];
export interface PreguntaReflejo {
  id: string;
  chord: Chord;
  grado: string;
  /** Compás del tema, si viene de uno. */
  bar?: number;
}
export type Marcas = Record<string, { n: number; ok: number; d: number; /** Demora media (ms). */ ms: number }>;

export const PREGUNTAS_POR_TANDA = 12;
/** Más que esto es haberlo pensado. */
export const SIN_PENSAR_MS = 2500;

const pregunta = (chord: Chord, grado: string, bar?: number): PreguntaReflejo => ({ id: `${chord.quality}:${grado}:${noteName(chord.root)}`, chord, grado, ...(bar === undefined ? {} : { bar }) });
export const idsDe = (c: Clase) => PEDIDOS[c].flatMap(([q, gs]) => gs.flatMap((g) => CONCERT_KEYS.map((k) => `${q}:${g}:${k}`)));

export function preguntaReflejo(clase: Clase, marcas: Marcas, r: () => number = Math.random, ultima?: string): PreguntaReflejo {
  const [q, g, k] = pickItem(idsDe(clase), marcas, r, ultima).split(':');
  return pregunta(parseChord(k + q), g);
}
/** Los acordes de un tema en orden: de cada uno, la 3.ª o la 7.ª que queda más cerca de la anterior. */
export function reflejosDeTema(chart: Chart): PreguntaReflejo[] {
  let antes: number | null = null;
  return acordesSeguidos(chart).map(({ chord, bar }) => {
    const dist = (g: string) => {
      const x = mod(pc(chordDegreeNote(chord, g)) - antes!, 12);
      return Math.min(x, 12 - x);
    };
    const [a, b] = qdef(chord).guide;
    const g: string = antes !== null && dist(b) < dist(a) ? b : a;
    antes = pc(chordDegreeNote(chord, g));
    return pregunta(chord, g, bar);
  });
}
export const notaPedida = (p: PreguntaReflejo) => chordDegreeNote(p.chord, p.grado);
export const acierta = (p: PreguntaReflejo, midi: number) => mod(midi, 12) === pc(notaPedida(p));

export function anotarReflejo(m: Marcas, id: string, bien: boolean, ms: number, dia: number): Marcas {
  const a = m[id] ?? { n: 0, ok: 0, d: dia, ms: 0 };
  return { ...m, [id]: { n: a.n + 1, ok: a.ok + (bien && ms <= SIN_PENSAR_MS ? 1 : 0), d: dia, ms: Math.round(a.n ? a.ms * 0.7 + ms * 0.3 : ms) } };
}
/** Puntaje de una respuesta: bien y al toque, 100; bien pero pensada, 60. */
export const puntos = (bien: boolean, ms: number) => (!bien ? 0 : ms <= SIN_PENSAR_MS ? 100 : 60);

/** Lo más flojo, de a pares calidad y grado (con tres respuestas o más). */
export function flojosReflejo(m: Marcas): { quality: string; grado: string; pct: number }[] {
  const g = new Map<string, { n: number; ok: number }>();
  for (const [id, x] of Object.entries(m)) {
    const k = id.split(':').slice(0, 2).join(':');
    const a = g.get(k) ?? { n: 0, ok: 0 };
    g.set(k, { n: a.n + x.n, ok: a.ok + x.ok });
  }
  return [...g].filter(([, x]) => x.n >= 3 && x.ok / x.n < 0.7).map(([k, x]) => ({ quality: k.split(':')[0], grado: k.split(':')[1], pct: Math.round((100 * x.ok) / x.n) })).sort((a, b) => a.pct - b.pct).slice(0, 3);
}
