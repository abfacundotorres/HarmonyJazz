/**
 * HTDemucs de 4 pistas con ONNX Runtime. Adaptado de `demucs-web` (Copyright (c) 2024, MIT: public/licenses/demucs-web-MIT.txt):
 * se trae el código para poder controlar el solapamiento, la normalización y el orden del trabajo (por tandas, sin cuatro
 * pistas en coma flotante de todo el disco) y para que corra en un Web Worker.
 */
import { istft, reflectPad, stft } from './fft';

export const SAMPLE_RATE = 44100;
const FFT_SIZE = 4096;
const HOP = 1024;
/** Lo que mira el modelo de una vez (~7,8 s). */
export const SEGMENTO = 343980;
const BINS = 2048;
const FRAMES = 336;
export const PISTAS_MODELO = ['drums', 'bass', 'other', 'vocals'] as const;
export type PistaModelo = (typeof PISTAS_MODELO)[number];
/** Orden de las pistas de HTDemucs de 6 pistas (las cuatro de siempre y luego guitarra y piano). */
export const PISTAS_6 = ['drums', 'bass', 'other', 'vocals', 'guitar', 'piano'] as const;
export type PistaModelo6 = (typeof PISTAS_6)[number];
export type Canal = { left: Float32Array; right: Float32Array };
/** Las cuatro de siempre; guitarra y piano sólo si el modelo es el de 6 pistas. */
export type Resultado = Record<PistaModelo, Canal> & Partial<Record<'guitar' | 'piano', Canal>>;

// El motor se pasa de afuera (se carga a pedido); sólo se usa esta parte de su interfaz.
interface Tensor {
  dims: readonly number[];
  data: Float32Array;
}
export interface Sesion {
  inputNames: readonly string[];
  outputNames: readonly string[];
  run(feeds: Record<string, unknown>): Promise<Record<string, Tensor>>;
}
export interface Ort {
  Tensor: new (tipo: 'float32', datos: Float32Array, dims: number[]) => unknown;
}

interface EspecPista {
  leftReal: Float32Array;
  leftImag: Float32Array;
  rightReal: Float32Array;
  rightImag: Float32Array;
}

/** Salida de frecuencia del modelo → un espectrograma complejo por pista. */
export function mascara(freq: Float32Array): EspecPista[] {
  const n = BINS * FRAMES;
  const out: EspecPista[] = [];
  for (let t = 0; t < 4; t++) {
    const base = t * 4 * n;
    out.push({
      leftReal: freq.slice(base, base + n),
      leftImag: freq.slice(base + n, base + 2 * n),
      rightReal: freq.slice(base + 2 * n, base + 3 * n),
      rightImag: freq.slice(base + 3 * n, base + 4 * n),
    });
  }
  return out;
}

/** Espectrograma complejo → señal en el tiempo (con los desfases de HTDemucs). */
export function aTiempo(sp: EspecPista, largo: number): Canal {
  const bins = BINS + 1;
  const frames = FRAMES + 4;
  const pad = (re: Float32Array, im: Float32Array) => {
    const pr = new Float32Array(frames * bins);
    const pi = new Float32Array(frames * bins);
    for (let f = 0; f < FRAMES; f++) {
      for (let b = 0; b < BINS; b++) {
        const d = (f + 2) * bins + b;
        pr[d] = re[b * FRAMES + f];
        pi[d] = im[b * FRAMES + f];
      }
    }
    return { re: pr, im: pi };
  };
  const l = pad(sp.leftReal, sp.leftImag);
  const r = pad(sp.rightReal, sp.rightImag);
  const total = (frames - 1) * HOP + FFT_SIZE;
  const lo = istft(l.re, l.im, frames, bins, FFT_SIZE, HOP, total);
  const ro = istft(r.re, r.im, frames, bins, FFT_SIZE, HOP, total);
  const off = FFT_SIZE / 2 + Math.floor(HOP / 2) * 3;
  return { left: new Float32Array(lo.subarray(off, off + largo)), right: new Float32Array(ro.subarray(off, off + largo)) };
}

/** Entrada del modelo: la forma de onda y el espectrograma (real e imaginario de cada lado). */
export function entradaModelo(left: Float32Array, right: Float32Array) {
  const L = new Float32Array(SEGMENTO);
  const R = new Float32Array(SEGMENTO);
  const n = Math.min(left.length, SEGMENTO);
  L.set(left.subarray(0, n));
  R.set(right.subarray(0, n));
  const le = Math.ceil(SEGMENTO / HOP);
  const pad = Math.floor(HOP / 2) * 3;
  const padR = pad + le * HOP - SEGMENTO;
  const centro = FFT_SIZE / 2;
  const sl = stft(reflectPad(reflectPad(L, pad, padR), centro, centro), FFT_SIZE, HOP);
  const sr = stft(reflectPad(reflectPad(R, pad, padR), centro, centro), FFT_SIZE, HOP);
  const mag = new Float32Array(4 * BINS * FRAMES);
  const OFF = 2;
  for (let f = 0; f < FRAMES; f++) {
    for (let b = 0; b < BINS; b++) {
      const src = (f + OFF) * sl.numBins + b;
      const d = b * FRAMES + f;
      mag[d] = sl.real[src];
      mag[BINS * FRAMES + d] = sl.imag[src];
      mag[2 * BINS * FRAMES + d] = sr.real[src];
      mag[3 * BINS * FRAMES + d] = sr.imag[src];
    }
  }
  const waveform = new Float32Array(2 * SEGMENTO);
  waveform.set(L, 0);
  waveform.set(R, SEGMENTO);
  return { waveform, mag };
}

export interface OpcionesTrozo {
  /** Fracción de solapamiento entre ventanas (0,25 = lo habitual de Demucs). */
  solape?: number;
  /** Se llama al terminar cada ventana. */
  ventana?: (hecho: number, total: number) => void;
  /** Un modelo especialista (HTDemucs ft: un archivo por pista) sólo aporta una de sus pistas: la que se pide. */
  solo?: PistaModelo;
}

/** Separa un trozo de audio de 44,1 kHz (cualquier largo) en las cuatro pistas. */
export async function separarTrozo(ort: Ort, sesion: Sesion, left: Float32Array, right: Float32Array, o: OpcionesTrozo = {}): Promise<Resultado> {
  const total = left.length;
  const stride = Math.max(1, Math.floor(SEGMENTO * (1 - (o.solape ?? 0.25))));
  const nSeg = Math.max(1, Math.ceil((total - SEGMENTO) / stride) + 1);
  let salida: Canal[] | null = null;
  const pesos = new Float32Array(total);
  let hecho = 0;
  for (let start = 0; start < total; start += stride) {
    const end = Math.min(start + SEGMENTO, total);
    const largo = end - start;
    const entrada = entradaModelo(left.subarray(start, end), right.subarray(start, end));
    const feeds: Record<string, unknown> = {};
    feeds[sesion.inputNames[0]] = new ort.Tensor('float32', entrada.waveform, [1, 2, SEGMENTO]);
    if (sesion.inputNames.length > 1) feeds[sesion.inputNames[1]] = new ort.Tensor('float32', entrada.mag, [1, 4, BINS, FRAMES]);
    const res = await sesion.run(feeds);
    let tiempo: Tensor | null = null;
    let freq: Float32Array | null = null;
    for (const nombre of sesion.outputNames) {
      const t = res[nombre];
      if (t.dims.length === 4 && t.dims[2] === 2) tiempo = t;
      else if (t.dims.length === 5 && t.dims[2] === 4) freq = t.data;
    }
    if (!tiempo) throw new Error('El modelo no devolvió lo esperado: ¿es un HTDemucs en formato ONNX?');
    const [, pistas, canales, muestras] = tiempo.dims;
    if (!salida) salida = Array.from({ length: pistas }, () => ({ left: new Float32Array(total), right: new Float32Array(total) }));
    const fila = o.solo ? PISTAS_6.indexOf(o.solo) : -1;
    const fr = freq ? mascara(freq) : null;
    // ventana triangular: las puntas de cada tanda pesan poco y se cruzan con la vecina
    const ventana = new Float32Array(largo);
    for (let i = 0; i < largo; i++) ventana[i] = Math.min(Math.min(i / (stride * 0.5), 1), Math.min((largo - i) / (stride * 0.5), 1));
    for (let t = 0; t < pistas; t++) {
      if (fila >= 0 && t !== fila) continue;
      const sp = fr ? aTiempo(fr[t], SEGMENTO) : null;
      const base = t * canales * muestras;
      for (let i = 0; i < largo && start + i < total; i++) {
        const lv = tiempo.data[base + i] + (sp ? sp.left[i] || 0 : 0);
        const rv = tiempo.data[base + muestras + i] + (sp ? sp.right[i] || 0 : 0);
        salida[t].left[start + i] += lv * ventana[i];
        salida[t].right[start + i] += rv * ventana[i];
      }
    }
    for (let i = 0; i < largo && start + i < total; i++) pesos[start + i] += ventana[i];
    o.ventana?.(++hecho, nSeg);
  }
  const sal = salida ?? [];
  for (let t = 0; t < sal.length; t++) {
    if (o.solo && t !== PISTAS_6.indexOf(o.solo)) continue;
    for (let i = 0; i < total; i++) {
      if (pesos[i] > 0) {
        sal[t].left[i] /= pesos[i];
        sal[t].right[i] /= pesos[i];
      }
    }
  }
  if (o.solo) {
    const i = PISTAS_6.indexOf(o.solo);
    if (!sal[i]) throw new Error('El modelo no devolvió esa pista.');
    return { [o.solo]: sal[i] } as unknown as Resultado;
  }
  if (sal.length < 4) throw new Error('El modelo tiene menos de 4 pistas: ¿es un HTDemucs?');
  const r: Resultado = { drums: sal[0], bass: sal[1], other: sal[2], vocals: sal[3] };
  if (sal.length >= 6) {
    r.guitar = sal[4];
    r.piano = sal[5];
  }
  return r;
}
