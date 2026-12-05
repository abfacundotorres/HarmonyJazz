import type { Grid } from './grid';
import { beatLen } from './grid';
import { hann, hzToMidi, spectrumAt } from './fft';
import { chordSymbol, parseChord, transposeChord } from '../theory/chords';
import { semitoneInterval } from '../theory/chart';

/**
 * Acordes a partir del audio, sobre la grilla de compases.
 *
 * Idea: por cada tiempo se arma un cromagrama (cuánta energía hay en cada una de las 12 notas, sacada de los picos del
 * espectro y corrigiendo la afinación del disco) y otro sólo de los graves. Cada tiempo se compara con plantillas de
 * acordes (maj7, 7, m7, m7b5, dim7 y tríadas) y un Viterbi elige la secuencia más estable: cambiar de acorde cuesta,
 * menos en el primer tiempo del compás. Es una estimación: en jazz las extensiones, los voicings abiertos y las
 * sustituciones la confunden seguido, por eso el resultado se muestra para corregir.
 */
export type TipoAcorde = 'maj7' | '7' | 'm7' | 'm7b5' | 'dim7' | 'maj' | 'm';

const TIPOS: { tipo: TipoAcorde; notas: [number, number][]; sufijo: string; prior: number }[] = [
  { tipo: 'maj7', notas: [[0, 1], [4, 0.9], [7, 0.7], [11, 0.8]], sufijo: 'maj7', prior: 0 },
  { tipo: '7', notas: [[0, 1], [4, 0.9], [7, 0.7], [10, 0.8]], sufijo: '7', prior: 0 },
  { tipo: 'm7', notas: [[0, 1], [3, 0.9], [7, 0.7], [10, 0.8]], sufijo: 'm7', prior: 0 },
  { tipo: 'm7b5', notas: [[0, 1], [3, 0.9], [6, 0.8], [10, 0.8]], sufijo: 'm7b5', prior: -0.02 },
  { tipo: 'dim7', notas: [[0, 1], [3, 0.9], [6, 0.8], [9, 0.8]], sufijo: 'dim7', prior: -0.03 },
  { tipo: 'maj', notas: [[0, 1], [4, 0.9], [7, 0.7]], sufijo: '', prior: -0.05 },
  { tipo: 'm', notas: [[0, 1], [3, 0.9], [7, 0.7]], sufijo: 'm', prior: -0.05 },
];
const NOMBRES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

/** Plantillas normalizadas: una por raíz y tipo (índice = raíz × tipos + tipo). */
const PLANTILLAS = (() => {
  const out: { raiz: number; t: number; v: Float64Array }[] = [];
  for (let r = 0; r < 12; r++) {
    TIPOS.forEach((tp, t) => {
      const v = new Float64Array(12);
      for (const [i, w] of tp.notas) v[(r + i) % 12] = w;
      const n = Math.hypot(...v) || 1;
      for (let k = 0; k < 12; k++) v[k] /= n;
      out.push({ raiz: r, t, v });
    });
  }
  return out;
})();

export const simbolo = (raiz: number, t: number) => NOMBRES[raiz] + TIPOS[t].sufijo;

const FMIN = 60;
const FMAX = 2000;
const FBAJO = 250;

interface Picos {
  midi: number;
  peso: number;
  hz: number;
}

/** Picos del espectro (frecuencia refinada) de un cuadro. */
function picos(mag: Float32Array, sr: number, N: number): Picos[] {
  const kLo = Math.max(2, Math.ceil((FMIN * N) / sr));
  const kHi = Math.min(mag.length - 2, Math.floor((FMAX * N) / sr));
  let max = 0;
  for (let k = kLo; k <= kHi; k++) max = Math.max(max, mag[k]);
  if (max <= 1e-6) return [];
  const umbral = 0.08 * max;
  const out: Picos[] = [];
  for (let k = kLo; k <= kHi; k++) {
    const m = mag[k];
    if (m < umbral || m < mag[k - 1] || m <= mag[k + 1]) continue;
    const a = Math.log(mag[k - 1] + 1e-12);
    const b = Math.log(m + 1e-12);
    const c = Math.log(mag[k + 1] + 1e-12);
    const den = a - 2 * b + c;
    const p = den < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / den)) : 0;
    const hz = ((k + p) * sr) / N;
    out.push({ hz, midi: hzToMidi(hz), peso: Math.sqrt(m) });
  }
  return sinArmonicos(out);
}

/**
 * El tercer armónico de una nota grave cae justo en su quinta y el quinto en su tercera mayor: confunden el acorde
 * (un si grave «suena» a fa♯ y un m7♭5 parece m7). Un pico que es 3.er o 5.º armónico de otro más fuerte y más grave se atenúa.
 */
function sinArmonicos(ps: Picos[]): Picos[] {
  return ps.map((p) => {
    let k = 1;
    for (const q of ps) {
      if (q.hz >= p.hz || q.peso < p.peso * 1.3) continue;
      if (Math.abs(q.hz * 3 - p.hz) < 0.03 * p.hz) k = Math.min(k, 0.25);
      else if (Math.abs(q.hz * 5 - p.hz) < 0.03 * p.hz) k = Math.min(k, 0.5);
    }
    return k < 1 ? { ...p, peso: p.peso * k } : p;
  });
}

/** Cuántas centésimas se aparta el disco del La 440 (promedio circular de lo que se aparta cada pico de su nota más cercana). */
export function afinacionDelDisco(mono: Float32Array, sr: number, desde: number, hasta: number): number {
  const N = 8192;
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  const mag = new Float32Array(N / 2 + 1);
  let cx = 0;
  let cy = 0;
  let total = 0;
  const pasos = 40;
  for (let i = 0; i < pasos; i++) {
    const c = Math.round(desde + ((hasta - desde) * (i + 0.5)) / pasos);
    spectrumAt(mono, c, N, N, re, im, mag);
    for (const p of picos(mag, sr, N)) {
      const dev = p.midi - Math.round(p.midi);
      cx += p.peso * Math.cos(2 * Math.PI * dev);
      cy += p.peso * Math.sin(2 * Math.PI * dev);
      total += p.peso;
    }
  }
  if (total <= 0) return 0;
  // si los picos no se juntan en una desviación (música no afinada o ruido) no se corrige nada
  if (Math.hypot(cx, cy) / total < 0.35) return 0;
  return Math.round((Math.atan2(cy, cx) / (2 * Math.PI)) * 100);
}

export interface Cromas {
  croma: Float64Array[];
  bajo: Float64Array[];
  energia: number[];
}

/** Cromagrama y cromagrama de graves de cada tiempo. */
export async function cromasPorTiempo(mono: Float32Array, sr: number, inicios: number[], largoTiempo: number, cents: number, ceder?: (hecho: number) => Promise<void>): Promise<Cromas> {
  // una ventana larga separa mejor los graves, pero mezcla acordes vecinos: con tiempos cortos se usa una más corta
  const N = largoTiempo < 0.7 ? 4096 : 8192;
  const hop = N / 4;
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  const mag = new Float32Array(N / 2 + 1);
  hann(N);
  const croma: Float64Array[] = [];
  const bajo: Float64Array[] = [];
  const energia: number[] = [];
  for (let i = 0; i < inicios.length; i++) {
    // cada tanto se deja respirar a la pantalla (en una canción entera son miles de espectros)
    if (ceder && i % 12 === 0) await ceder(i / inicios.length);
    const t0 = inicios[i];
    const c = new Float64Array(12);
    const b = new Float64Array(12);
    let e = 0;
    const a = Math.round(t0 * sr);
    const z = Math.round((t0 + largoTiempo) * sr);
    const centros: number[] = [];
    for (let k = a + hop / 2; k < z; k += hop) centros.push(k);
    if (!centros.length) centros.push(Math.round((a + z) / 2));
    for (const cen of centros) {
      spectrumAt(mono, cen, N, N, re, im, mag);
      for (const p of picos(mag, sr, N)) {
        const m = p.midi - cents / 100;
        const pc = (((Math.round(m) % 12) + 12) % 12) | 0;
        const w = p.peso / (1 + p.hz / 1500);
        c[pc] += w;
        e += w;
        if (p.hz < FBAJO) b[pc] += p.peso;
      }
    }
    croma.push(c);
    bajo.push(b);
    energia.push(e / centros.length);
  }
  return { croma, bajo, energia };
}

const norma = (v: Float64Array) => Math.hypot(...v);

export interface CompasAcordes {
  /** Símbolos de los acordes del compás (1 a 4; 1 a 3 en 3/4). */
  acordes: string[];
  /** 0..1: qué tan claro fue el mejor acorde sobre los de otra raíz. Bajo = dudoso. */
  confianza: number;
}

export interface ResultadoAcordes {
  compases: CompasAcordes[];
  /** Índice (desde 0) del compás de la grilla donde empieza el primer compás devuelto. */
  primerCompas: number;
  /** Afinación estimada del disco (centésimas respecto de La 440), ya compensada. */
  cents: number;
  /** Para la forma: cromagrama de cada compás y acorde de cada tiempo. */
  cromaCompas: Float64Array[];
  acordesPorTiempo: string[][];
}

/** Elige los acordes de cada tiempo (Viterbi) y los junta en compases con las duraciones que acepta el cifrado. */
export function acordesDeCromas(cr: Cromas, beats: number): { porTiempo: { raiz: number; t: number }[]; margen: number[] } {
  const S = PLANTILLAS.length;
  const T = cr.croma.length;
  const emi = (b: number) => {
    const c = cr.croma[b];
    const n = norma(c);
    const e = new Float64Array(S);
    if (n <= 1e-9) return e;
    const bj = cr.bajo[b];
    const sb = bj.reduce((s, x) => s + x, 0);
    for (let s = 0; s < S; s++) {
      const p = PLANTILLAS[s];
      let dot = 0;
      for (let k = 0; k < 12; k++) dot += c[k] * p.v[k];
      e[s] = dot / n + 0.25 * (sb > 0 ? bj[p.raiz] / sb : 0) + TIPOS[p.t].prior;
    }
    return e;
  };
  // energía muy baja respecto de lo típico = silencio: no se opina (se mantiene el acorde)
  const tipica = [...cr.energia].sort((a, b) => a - b)[Math.floor(cr.energia.length / 2)] || 0;
  const E: Float64Array[] = [];
  for (let b = 0; b < T; b++) E.push(cr.energia[b] < 0.1 * tipica ? new Float64Array(S) : emi(b));
  const costo = (b: number) => {
    const j = b % beats;
    return j === 0 ? 0.1 : beats === 4 && j === 2 ? 0.15 : 0.3;
  };
  const V: Float64Array[] = [];
  const ptr: Int16Array[] = [];
  for (let b = 0; b < T; b++) {
    const v = new Float64Array(S);
    const p = new Int16Array(S);
    if (b === 0) v.set(E[0]);
    else {
      const prev = V[b - 1];
      let mejor = 0;
      for (let s = 1; s < S; s++) if (prev[s] > prev[mejor]) mejor = s;
      const pen = costo(b);
      for (let s = 0; s < S; s++) {
        const quedar = prev[s];
        const cambiar = prev[mejor] - pen;
        if (quedar >= cambiar) {
          v[s] = quedar + E[b][s];
          p[s] = s;
        } else {
          v[s] = cambiar + E[b][s];
          p[s] = mejor;
        }
      }
    }
    V.push(v);
    ptr.push(p);
  }
  const camino = new Int16Array(T);
  let fin = 0;
  for (let s = 1; s < S; s++) if (V[T - 1][s] > V[T - 1][fin]) fin = s;
  camino[T - 1] = fin;
  for (let b = T - 1; b > 0; b--) camino[b - 1] = ptr[b][camino[b]];
  const margen = Array.from({ length: T }, (_, b) => {
    const e = E[b];
    const s = camino[b];
    let otro = -Infinity;
    for (let k = 0; k < S; k++) if (PLANTILLAS[k].raiz !== PLANTILLAS[s].raiz && e[k] > otro) otro = e[k];
    return Math.max(0, Math.min(1, e[s] - otro));
  });
  return { porTiempo: Array.from(camino, (s) => ({ raiz: PLANTILLAS[s].raiz, t: PLANTILLAS[s].t })), margen };
}

/** De los acordes de cada tiempo del compás a los que entran en el cifrado (4/4: 1, 2, 3 o 4 acordes; 3/4: 1, 2 o 3). */
export function juntarCompas(c: string[]): string[] {
  const todos = c.every((x) => x === c[0]);
  if (todos) return [c[0]];
  if (c.length === 3) return c[0] === c[1] ? [c[0], c[2]] : [c[0], c[1], c[2]];
  if (c[0] === c[1] && c[2] === c[3]) return [c[0], c[2]];
  if (c[0] === c[1]) return [c[0], c[2], c[3]];
  if (c[2] === c[3]) return [c[0], c[2]];
  return [c[0], c[1], c[2], c[3]];
}

/** Detecta los acordes de los compases de la grilla entre `desde` y `hasta` (segundos). */
export async function detectarAcordes(mono: Float32Array, sr: number, grid: Grid, desde: number, hasta: number, ceder?: (hecho: number) => Promise<void>): Promise<ResultadoAcordes | string> {
  if (grid.beats !== 3 && grid.beats !== 4) return 'Los acordes se detectan en compases de 3 o 4 tiempos.';
  const bl = beatLen(grid);
  const bar = bl * grid.beats;
  const primer = Math.max(0, Math.floor((desde - grid.offset) / bar + 1e-9));
  const ultimo = Math.min(Math.floor((hasta - grid.offset) / bar - 1e-9), primer + 255);
  if (ultimo < primer) return 'El tramo es más corto que un compás.';
  const n = (ultimo - primer + 1) * grid.beats;
  const inicios = Array.from({ length: n }, (_, k) => grid.offset + (primer * grid.beats + k) * bl);
  const largo = mono.length / sr;
  if (inicios[0] + bl > largo) return 'La grilla queda fuera del audio.';
  const cents = afinacionDelDisco(mono, sr, Math.round(inicios[0] * sr), Math.min(mono.length, Math.round((inicios[n - 1] + bl) * sr)));
  const cr = await cromasPorTiempo(mono, sr, inicios, bl, cents, ceder);
  const { porTiempo, margen } = acordesDeCromas(cr, grid.beats);
  const compases: CompasAcordes[] = [];
  const cromaCompas: Float64Array[] = [];
  const acordesPorTiempo: string[][] = [];
  for (let i = 0; i <= ultimo - primer; i++) {
    const t = porTiempo.slice(i * grid.beats, (i + 1) * grid.beats).map((a) => simbolo(a.raiz, a.t));
    acordesPorTiempo.push(t);
    const c = new Float64Array(12);
    for (const v of cr.croma.slice(i * grid.beats, (i + 1) * grid.beats)) {
      const n = Math.hypot(...v) || 1;
      for (let k = 0; k < 12; k++) c[k] += v[k] / n;
    }
    cromaCompas.push(c);
    const m = margen.slice(i * grid.beats, (i + 1) * grid.beats);
    compases.push({ acordes: juntarCompas(t), confianza: m.reduce((s, x) => s + x, 0) / m.length });
  }
  return { compases, primerCompas: primer, cents, cromaCompas, acordesPorTiempo };
}

/** Cifrado en el formato de la app a partir de los compases (los vacíos o repetidos se escriben igual). */
export function aCifrado(compases: { acordes: string[] }[], beats: number): string {
  return (beats === 3 ? '@3/4 ' : '') + '| ' + compases.map((c) => c.acordes.join(' ')).join(' | ') + ' |';
}

/** Cifrado de uno o varios compases pasado `semis` semitonos (por ejemplo +2: de concierto a lo que lee la trompeta en Si♭). Lo que no se entiende queda como está. */
export function transponerCifrado(texto: string, semis: number): string {
  const iv = semitoneInterval(((semis % 12) + 12) % 12);
  return texto.replace(/[^\s|]+/g, (tok) => {
    try {
      return chordSymbol(transposeChord(parseChord(tok), iv));
    } catch {
      return tok;
    }
  });
}
