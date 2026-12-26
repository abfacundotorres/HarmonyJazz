/**
 * Eco: la app toca una frase corta y se contesta con la trompeta, de oído. Cinco niveles, de tres notas vecinas a dos compases de bebop.
 * Las frases son generadas o salen de las células que la app ya trae. Todo en concierto.
 */
import type { MelNote } from '../exercises/generators';
import { CONCERT_KEYS, CYCLE_OF_FOURTHS, keyInterval, parseChart, transposeChart, type Chart } from '../theory/chart';
import { degreeNote, midi, parseNote, placeNear, type Pitch } from '../theory/notes';
import { generarCuatros } from './cuatros';
import { lickInKey } from './licks';
import { FRASES_REALES } from './vocabularioReal';

export type NivelEco = 1 | 2 | 3 | 4 | 5;
export const NIVELES_ECO: { id: NivelEco; nombre: string; texto: string }[] = [
  { id: 1, nombre: 'Tres notas', texto: 'Notas vecinas de una escala mayor, en negras.' },
  { id: 2, nombre: 'Con saltos', texto: 'Cuatro o cinco notas, con saltos por el acorde.' },
  { id: 3, nombre: 'Células de jazz', texto: 'Las que más se repiten en solos reales, sobre un acorde.' },
  { id: 4, nombre: 'Dos compases', texto: 'Una frase sobre un ii–V.' },
  { id: 5, nombre: 'Bebop', texto: 'Dos compases de corcheas con llegadas cromáticas.' },
];
export interface FraseEco {
  nivel: NivelEco;
  /** Tonalidad mayor de referencia, o la del acorde. */
  key: string;
  chart: Chart;
  notas: (MelNote & { pitch: Pitch })[];
  tempo: number;
}
export const FRASES_POR_TANDA = 6;

type Rng = () => number;
const azar = <T,>(l: readonly T[], r: Rng) => l[Math.floor(r() * l.length)];
const suenan = (l: readonly MelNote[]) => l.filter((n): n is MelNote & { pitch: Pitch } => n.pitch !== null);

/** Grados de la escala mayor por número de paso (0 = tónica; puede ser negativo). */
const paso = (key: string, n: number): Pitch => {
  const oct = Math.floor(n / 7);
  const g = String(n - oct * 7 + 1);
  const t = placeNear(parseNote(key), 63);
  const p = placeNear(degreeNote(parseNote(key), g), midi(t), 'up');
  const base = g === '1' ? t : p;
  return { ...base, octave: base.octave + oct };
};
const RITMO_2: [number, number][][] = [[[0, 2], [2, 2], [4, 2], [6, 2]], [[0, 2], [2, 1], [3, 1], [4, 3]], [[0, 1], [1, 1], [2, 2], [4, 2], [6, 2]], [[0, 3], [3, 1], [4, 2], [6, 2]]];

export function fraseEco(nivel: NivelEco, r: Rng = Math.random): FraseEco {
  if (nivel <= 2) {
    const key = azar(CONCERT_KEYS, r);
    let n = azar([0, 2, 4], r);
    const pasos = [n];
    const ritmo: [number, number][] = nivel === 1 ? [[0, 2], [2, 2], [4, 4]] : azar(RITMO_2, r);
    let dir = r() < 0.5 ? 1 : -1;
    for (let i = 1; i < ritmo.length; i++) {
      if (nivel === 2 && r() < 0.45) n += dir * 2;
      else n += dir;
      // sin salirse de lo cómodo y sin repetir siempre el mismo sentido
      if (n > 6) n -= 2 * (n - 6) + 1;
      if (n < -3) n += 2 * (-3 - n) + 1;
      if (r() < 0.4) dir = -dir;
      pasos.push(n);
    }
    return { nivel, key, chart: parseChart(`${key}maj7`), notas: ritmo.map(([start, dur], i) => ({ start, dur, pitch: paso(key, pasos[i]) })), tempo: nivel === 1 ? 80 : 92 };
  }
  const key = azar(CYCLE_OF_FOURTHS, r);
  if (nivel === 3) {
    const l = lickInKey(azar(FRASES_REALES.filter((x) => x.level !== 'Avanzado'), r), key, { low: 55, high: 76 });
    return { nivel, key, chart: l.chart, notas: suenan(l.notes), tempo: 96 };
  }
  const chart = transposeChart(parseChart('Dm7 | G7'), keyInterval('C', key));
  const notas = suenan(generarCuatros(chart, Math.floor(r() * 1e6), 2, { estilo: nivel === 4 ? azar(['lineas', 'riff', 'arpegios'] as const, r) : 'bebop' }));
  return { nivel, key, chart, notas, tempo: nivel === 4 ? 108 : 120 };
}

/** De acá para arriba la frase se da por contestada. */
export const BIEN = 85;
/** Sube con tres seguidas bien y baja con dos seguidas por debajo de la mitad. */
export function ajustarNivel<N extends number>(nivel: N, ultimas: readonly number[], max: number): N {
  const cola = (n: number) => (ultimas.length >= n ? ultimas.slice(-n) : null);
  if (nivel < max && cola(3)?.every((x) => x >= BIEN)) return (nivel + 1) as N;
  if (nivel > 1 && cola(2)?.every((x) => x < 50)) return (nivel - 1) as N;
  return nivel;
}
