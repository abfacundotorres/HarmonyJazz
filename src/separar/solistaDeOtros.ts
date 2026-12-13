import { istft, stft } from './demucs/fft';

/**
 * Saca al solista de la pista «Otros» del separador: HTDemucs deja piano, guitarra y vientos juntos, pero un instrumento solista
 * toca una línea de a una nota, así que se le puede seguir el tono (con suavizado de Viterbi, para no saltar de octava) y quedarse
 * sólo con sus armónicos. Lo que no es armónico del solista (el piano, los acordes, el ruido) se descarta de esa pista y queda en
 * el resto. No es magia: donde el piano toca la misma nota que el solista, o donde el solista hace un ruido sin altura, no separa.
 */
export interface RangoSolista {
  fmin: number;
  fmax: number;
}

export const FFT = 4096;
export const HOP = 1024;
const PASO = 0.25; // semitonos entre candidatos
const ARMONICOS = 14;
const PESO = Array.from({ length: ARMONICOS + 1 }, (_, h) => (h === 0 ? 0 : Math.pow(0.86, h - 1)));
const hzDeMidi = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const midiDeHz = (f: number) => 69 + 12 * Math.log2(f / 440);

export interface Seguimiento {
  /** Frecuencia (Hz) de cada cuadro; 0 = no hay solista. */
  f0: Float32Array;
}

/** Altura del solista cuadro a cuadro, con suavizado (Viterbi) para que no salte de octava por un golpe del piano. */
export function seguirTono(mag: Float32Array, nFrames: number, nBins: number, sr: number, r: RangoSolista): Seguimiento {
  const binHz = sr / FFT;
  const lo = midiDeHz(r.fmin);
  const hi = midiDeHz(r.fmax);
  const cands: number[] = [];
  for (let m = lo; m <= hi + 1e-9; m += PASO) cands.push(hzDeMidi(m));
  const K = cands.length;
  const emis = new Float32Array(nFrames * (K + 1));
  const sal = new Float32Array(K);
  let techo = 1e-9;
  for (let f = 0; f < nFrames; f++) {
    const o = f * nBins;
    let tot = 0;
    for (let k = 1; k < nBins; k++) tot += mag[o + k];
    for (let i = 0; i < K; i++) {
      let s = 0;
      for (let h = 1; h <= ARMONICOS; h++) {
        const k = Math.round((cands[i] * h) / binHz);
        if (k + 1 >= nBins || cands[i] * h > sr * 0.45) break;
        s += PESO[h] * Math.sqrt(Math.max(mag[o + k - 1], mag[o + k], mag[o + k + 1]));
      }
      sal[i] = s;
    }
    let mx = 0;
    let suma = 0;
    for (let i = 0; i < K; i++) {
      suma += sal[i];
      if (sal[i] > mx) mx = sal[i];
    }
    const media = suma / K + 1e-12;
    // la «nitidez»: cuánto se destaca el mejor candidato del fondo; y que haya energía suficiente
    const base = f * (K + 1);
    for (let i = 0; i < K; i++) emis[base + i] = Math.log(1 + sal[i] / media) * (tot > 1e-6 ? 1 : 0);
    emis[base + K] = Math.log(1 + 3.2); // el «silencio»: gana cuando nadie se destaca
    techo = Math.max(techo, mx);
  }
  // Viterbi: saltar entre candidatos cuesta por semitono hasta un tope; entrar y salir del silencio cuesta una constante
  const LAMBDA = 0.16 * PASO; // por candidato
  const TOPE = 2.4;
  const ENTRA = 1.2;
  const prev = new Float32Array(K + 1);
  const cur = new Float32Array(K + 1);
  const back = new Int16Array(nFrames * (K + 1));
  for (let i = 0; i <= K; i++) prev[i] = emis[i];
  const fw = new Float32Array(K);
  const fwI = new Int16Array(K);
  for (let f = 1; f < nFrames; f++) {
    // máximo de prev[i] - min(LAMBDA*|i-j|, TOPE) para cada j, en dos pasadas
    let m = -1e30;
    let mi = 0;
    for (let j = 0; j < K; j++) {
      m -= LAMBDA;
      if (prev[j] > m) {
        m = prev[j];
        mi = j;
      }
      fw[j] = m;
      fwI[j] = mi;
    }
    m = -1e30;
    mi = 0;
    let gMax = -1e30;
    let gI = 0;
    for (let j = 0; j < K; j++) if (prev[j] > gMax) { gMax = prev[j]; gI = j; }
    for (let j = K - 1; j >= 0; j--) {
      m -= LAMBDA;
      if (prev[j] > m) {
        m = prev[j];
        mi = j;
      }
      let best = fw[j];
      let bi = fwI[j];
      if (m > best) {
        best = m;
        bi = mi;
      }
      if (gMax - TOPE > best) {
        best = gMax - TOPE;
        bi = gI;
      }
      // venir del silencio
      if (prev[K] - ENTRA > best) {
        best = prev[K] - ENTRA;
        bi = K;
      }
      cur[j] = best + emis[f * (K + 1) + j];
      back[f * (K + 1) + j] = bi;
    }
    // el silencio: viene del silencio o de cualquier nota (con costo de salir)
    let bs = prev[K];
    let bsi = K;
    if (gMax - ENTRA > bs) {
      bs = gMax - ENTRA;
      bsi = gI;
    }
    cur[K] = bs + emis[f * (K + 1) + K];
    back[f * (K + 1) + K] = bsi;
    prev.set(cur);
  }
  const f0 = new Float32Array(nFrames);
  let st = 0;
  for (let i = 1; i <= K; i++) if (prev[i] > prev[st]) st = i;
  for (let f = nFrames - 1; f >= 0; f--) {
    f0[f] = st === K ? 0 : cands[st];
    st = back[f * (K + 1) + st];
  }
  return { f0 };
}

/** Máscara armónica de un cuadro: 1 sobre los armónicos del tono y 0 entre ellos, con bordes suaves. */
export function mascaraArmonica(f0: number, nBins: number, sr: number, out: Float32Array) {
  out.fill(0);
  if (f0 <= 0) return;
  const binHz = sr / FFT;
  for (let h = 1; h <= 40; h++) {
    const fc = f0 * h;
    if (fc > Math.min(sr * 0.45, 12000)) break;
    const c = fc / binHz;
    // la ventana Hann ensancha cada pico unos ±2 bins; el vibrato y los glissandi lo corren más en los armónicos altos
    const sigma = 1.5 + 0.012 * c;
    const a = Math.max(1, Math.floor(c - 4 * sigma));
    const b = Math.min(nBins - 2, Math.ceil(c + 4 * sigma));
    for (let k = a; k <= b; k++) {
      const z = (k - c) / sigma;
      const v = Math.exp(-0.5 * z * z);
      if (v > out[k]) out[k] = v;
    }
  }
}

export interface ResultadoSolista {
  solista: Float32Array;
  /** Fracción de cuadros en los que se encontró al solista. */
  presencia: number;
}

/** Saca la línea del solista de un audio mono. `progreso` recibe 0–1; si devuelve true se cancela. */
export function extraerSolista(x: Float32Array, sr: number, r: RangoSolista): ResultadoSolista {
  const n = x.length;
  const pad = FFT;
  const largo = n + 2 * pad;
  const y = new Float32Array(largo);
  y.set(x, pad);
  const sp = stft(y, FFT, HOP);
  const nB = sp.numBins;
  const mag = new Float32Array(sp.numFrames * nB);
  for (let i = 0; i < mag.length; i++) mag[i] = Math.hypot(sp.real[i], sp.imag[i]);
  const { f0 } = seguirTono(mag, sp.numFrames, nB, sr, r);
  const m = new Float32Array(nB);
  const m1 = new Float32Array(nB);
  const re = new Float32Array(sp.real.length);
  const im = new Float32Array(sp.imag.length);
  let voz = 0;
  for (let f = 0; f < sp.numFrames; f++) {
    mascaraArmonica(f0[f], nB, sr, m);
    // una nota recién empezada o recién terminada: se suaviza con los vecinos (la máscara no pega un salto)
    if (f > 0 && f0[f - 1] > 0 && f0[f] === 0) { mascaraArmonica(f0[f - 1], nB, sr, m1); for (let k = 0; k < nB; k++) m[k] = 0.5 * m1[k]; }
    if (f0[f] > 0) voz++;
    const o = f * nB;
    for (let k = 0; k < nB; k++) {
      re[o + k] = sp.real[o + k] * m[k];
      im[o + k] = sp.imag[o + k] * m[k];
    }
  }
  const s = istft(re, im, sp.numFrames, nB, FFT, HOP, largo);
  return { solista: s.slice(pad, pad + n), presencia: voz / Math.max(1, sp.numFrames) };
}

export const TANDA_S = 20;
const MARGEN_S = 1.5;
const cede = () => new Promise<void>((r) => setTimeout(r, 0));

/**
 * El solista de una pista «Otros» estéreo de 16 bits, por tandas de 20 s con 1,5 s de margen (el tono se sigue mejor con contexto)
 * y cediendo el hilo entre tanda y tanda para que la pantalla no se congele. Devuelve el solista en 16 bits (mono).
 */
export async function solistaDePista(
  left: Int16Array,
  right: Int16Array,
  sr: number,
  rango: RangoSolista,
  progreso?: (fraccion: number) => void,
  cancelado?: () => boolean,
): Promise<{ datos: Int16Array; presencia: number }> {
  const n = left.length;
  const out = new Int16Array(n);
  const tanda = Math.round(TANDA_S * sr);
  const margen = Math.round(MARGEN_S * sr);
  let voz = 0;
  let total = 0;
  for (let a = 0; a < n; a += tanda) {
    if (cancelado?.()) throw new Error('Cancelado.');
    const i0 = Math.max(0, a - margen);
    const i1 = Math.min(n, a + tanda + margen);
    const mono = new Float32Array(i1 - i0);
    for (let i = i0; i < i1; i++) mono[i - i0] = (left[i] + right[i]) / 65536;
    const r = extraerSolista(mono, sr, rango);
    const hasta = Math.min(n, a + tanda);
    for (let i = a; i < hasta; i++) {
      const v = r.solista[i - i0] * 32768;
      out[i] = v >= 32767 ? 32767 : v <= -32768 ? -32768 : Math.round(v);
    }
    voz += r.presencia * (hasta - a);
    total += hasta - a;
    progreso?.(Math.min(1, hasta / n));
    await cede();
  }
  return { datos: out, presencia: total ? voz / total : 0 };
}
