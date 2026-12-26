/** Lectura a primera vista: ocho compases que nunca se vieron, sobre una vuelta de acordes común. Generado; todo en concierto. */
import type { MelNote } from '../exercises/generators';
import { type Chart, CONCERT_KEYS, keyInterval, parseChart, transposeChart } from '../theory/chart';
import { chordAt } from '../theory/chart';
import { chordTones } from '../theory/chords';
import { mod, parseNote, pc, placeNear } from '../theory/notes';
import { scaleNotes } from '../theory/scales';

export type NivelLectura = 1 | 2 | 3 | 4;
/** Ritmos de medio compás, en corcheas (negativo: silencio). */
const MEDIOS: Record<NivelLectura, number[][]> = {
  1: [[4], [2, 2], [2, 2]],
  2: [[4], [2, 2], [2, 1, 1], [1, 1, 2], [1, 1, 1, 1]],
  3: [[2, 1, 1], [1, 1, 1, 1], [3, 1], [-1, 1, 2], [-2, 2], [1, 1, 2], [-1, 1, 1, 1]],
  4: [[1, 2, 1], [-1, 1, 1, 1], [-1, 3], [3, 1], [1, 1, 1, 1], [-1, 1, 2], [1, 1, -1, 1]],
};
export const NIVELES_LECTURA: { id: NivelLectura; nombre: string; texto: string; tempo: number; keys: readonly string[]; low: number; high: number }[] = [
  { id: 1, nombre: 'Negras y blancas', texto: 'Por grados vecinos, en tonalidades cómodas.', tempo: 72, keys: ['Bb', 'Eb', 'F'], low: 58, high: 70 },
  { id: 2, nombre: 'Corcheas', texto: 'Corcheas parejas y saltos chicos.', tempo: 76, keys: ['Bb', 'Eb', 'F', 'Ab', 'C'], low: 57, high: 72 },
  { id: 3, nombre: 'Contratiempos', texto: 'Silencios, negras con puntillo y entradas fuera del pulso.', tempo: 84, keys: ['Bb', 'Eb', 'F', 'Ab', 'C', 'Db', 'G'], low: 55, high: 74 },
  { id: 4, nombre: 'Síncopas', texto: 'Las doce tonalidades, con cromatismos de paso.', tempo: 92, keys: CONCERT_KEYS, low: 55, high: 76 },
];
export interface Lectura {
  nivel: NivelLectura;
  key: string;
  chart: Chart;
  notas: MelNote[];
  tempo: number;
}
const VUELTAS = ['Cmaj7 | Am7 | Dm7 | G7 | Em7 | A7 | Dm7 G7 | C6', 'Cmaj7 | Fmaj7 | Em7 | Am7 | Dm7 | G7 | Dm7 G7 | C6', 'C6 | C7 | Fmaj7 | Fm6 | Em7 | A7 | Dm7 G7 | C6'];

export function generarLectura(nivel: NivelLectura, r: () => number = Math.random, evitarKey?: string): Lectura {
  const def = NIVELES_LECTURA[nivel - 1];
  const azar = <T,>(l: readonly T[]) => l[Math.floor(r() * l.length)];
  const key = azar(def.keys.filter((k) => k !== evitarKey));
  const chart = transposeChart(parseChart(azar(VUELTAS)), keyInterval('C', key));
  const escala = scaleNotes(parseNote(key), 'ionian');
  const alturas: number[] = [];
  for (let m = def.low; m <= def.high; m++) if (escala.some((n) => pc(n) === mod(m, 12))) alturas.push(m);
  const nota = (m: number) => {
    const n = escala.find((x) => pc(x) === mod(m, 12));
    return placeNear(n ?? { ...escala.find((x) => pc(x) === mod(m + 1, 12))!, acc: escala.find((x) => pc(x) === mod(m + 1, 12))!.acc - 1 }, m);
  };
  let i = Math.floor(alturas.length / 2);
  let dir = r() < 0.5 ? 1 : -1;
  const mover = (n: number) => {
    i += n;
    if (i < 0 || i >= alturas.length) {
      dir = -dir;
      i = Math.max(0, Math.min(alturas.length - 1, i < 0 ? 1 : alturas.length - 2));
    }
  };
  const notas: MelNote[] = [];
  for (let medio = 0; medio < 15; medio++) {
    const ritmo = medio === 14 ? [8] : azar(MEDIOS[nivel]);
    let t = medio * 4;
    ritmo.forEach((d, k) => {
      const dur = Math.abs(d);
      if (d < 0) notas.push({ start: t, dur, pitch: null });
      else {
        if (medio === 14) {
          // cierra en la tónica más cercana
          const ts = alturas.map((m, j) => [j, m]).filter(([, m]) => mod(m, 12) === pc(parseNote(key)));
          i = ts.reduce((a, b) => (Math.abs(b[0] - i) < Math.abs(a[0] - i) ? b : a))[0];
        } else if (k === 0 && medio % 2 === 0) {
          // el comienzo de cada compás cae en una nota del acorde
          const tonos = chordTones(chordAt(chart, t)!.chord).map(pc);
          const cand = alturas.map((m, j) => [j, m]).filter(([j, m]) => tonos.includes(mod(m, 12)) && j !== i);
          if (cand.length) i = cand.reduce((a, b) => (Math.abs(b[0] - i) < Math.abs(a[0] - i) ? b : a))[0];
        } else {
          if (r() < 0.25) dir = -dir;
          mover(dir * (nivel > 1 && r() < 0.15 + 0.07 * nivel ? 2 : 1));
        }
        // un cromatismo que resuelve medio tono arriba, sólo en corcheas del último nivel
        const cromatica = nivel === 4 && dur === 1 && k > 0 && k < ritmo.length - 1 && r() < 0.18 && !escala.some((x) => pc(x) === mod(alturas[i] - 1, 12)) && alturas[i] - 1 >= def.low;
        notas.push({ start: t, dur, pitch: nota(alturas[i] - (cromatica ? 1 : 0)) });
      }
      t += dur;
    });
  }
  return { nivel, key, chart, notas, tempo: def.tempo };
}
