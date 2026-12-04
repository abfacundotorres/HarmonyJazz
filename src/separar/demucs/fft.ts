/**
 * FFT / STFT para HTDemucs. Adaptado de `demucs-web` (Copyright (c) 2024, licencia MIT: ver public/licenses/demucs-web-MIT.txt),
 * con la inversión de bits precalculada (antes se recalculaba en cada llamada).
 */
type F32 = Float32Array;

const twFft = new Map<number, { real: F32; imag: F32 }>();
const twIfft = new Map<number, { real: F32; imag: F32 }>();
const hann = new Map<number, F32>();
const rev = new Map<number, Uint32Array>();

function twiddles(cache: typeof twFft, n: number, sign: 1 | -1) {
  const hit = cache.get(n);
  if (hit) return hit;
  const real = new Float32Array(n / 2);
  const imag = new Float32Array(n / 2);
  for (let k = 0; k < n / 2; k++) {
    const a = (sign * 2 * Math.PI * k) / n;
    real[k] = Math.cos(a);
    imag[k] = Math.sin(a);
  }
  const t = { real, imag };
  cache.set(n, t);
  return t;
}

export function hannWindow(size: number): F32 {
  const hit = hann.get(size);
  if (hit) return hit;
  const w = new Float32Array(size);
  for (let i = 0; i < size; i++) w[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / size));
  hann.set(size, w);
  return w;
}

function bitRev(n: number): Uint32Array {
  const hit = rev.get(n);
  if (hit) return hit;
  const bits = Math.log2(n) | 0;
  const t = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    let r = 0;
    let x = i;
    for (let b = 0; b < bits; b++) {
      r = (r << 1) | (x & 1);
      x >>= 1;
    }
    t[i] = r;
  }
  rev.set(n, t);
  return t;
}

function mariposa(re: F32, im: F32, n: number, tw: { real: F32; imag: F32 }) {
  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2;
    const step = n / size;
    for (let i = 0; i < n; i += size) {
      for (let j = 0; j < half; j++) {
        const k = j * step;
        const tr = tw.real[k];
        const ti = tw.imag[k];
        const a = i + j;
        const b = a + half;
        const er = re[a];
        const ei = im[a];
        const or = re[b] * tr - im[b] * ti;
        const oi = re[b] * ti + im[b] * tr;
        re[a] = er + or;
        im[a] = ei + oi;
        re[b] = er - or;
        im[b] = ei - oi;
      }
    }
  }
}

/** FFT de una señal real (la parte imaginaria de entrada es 0). */
export function fft(outRe: F32, outIm: F32, inRe: F32, n: number) {
  const r = bitRev(n);
  for (let i = 0; i < n; i++) {
    outRe[i] = inRe[r[i]];
    outIm[i] = 0;
  }
  mariposa(outRe, outIm, n, twiddles(twFft, n, -1));
}

export function ifft(outRe: F32, outIm: F32, inRe: F32, inIm: F32, n: number) {
  const r = bitRev(n);
  for (let i = 0; i < n; i++) {
    outRe[i] = inRe[r[i]];
    outIm[i] = inIm[r[i]];
  }
  mariposa(outRe, outIm, n, twiddles(twIfft, n, 1));
  for (let i = 0; i < n; i++) {
    outRe[i] /= n;
    outIm[i] /= n;
  }
}

export interface Espectro {
  real: F32;
  imag: F32;
  numFrames: number;
  numBins: number;
}

export function stft(signal: F32, fftSize: number, hop: number): Espectro {
  const numFrames = Math.floor((signal.length - fftSize) / hop) + 1;
  const numBins = fftSize / 2 + 1;
  const w = hannWindow(fftSize);
  const scale = 1 / Math.sqrt(fftSize);
  const real = new Float32Array(numFrames * numBins);
  const imag = new Float32Array(numFrames * numBins);
  const fr = new Float32Array(fftSize);
  const fi = new Float32Array(fftSize);
  const win = new Float32Array(fftSize);
  for (let f = 0; f < numFrames; f++) {
    const s = f * hop;
    for (let i = 0; i < fftSize; i++) win[i] = signal[s + i] * w[i];
    fft(fr, fi, win, fftSize);
    const o = f * numBins;
    for (let k = 0; k < numBins; k++) {
      real[o + k] = fr[k] * scale;
      imag[o + k] = fi[k] * scale;
    }
  }
  return { real, imag, numFrames, numBins };
}

export function istft(specRe: F32, specIm: F32, numFrames: number, numBins: number, fftSize: number, hop: number, length?: number): F32 {
  const outLen = length || (numFrames - 1) * hop + fftSize;
  const out = new Float32Array(outLen);
  const sumW = new Float32Array(outLen);
  const w = hannWindow(fftSize);
  const scale = Math.sqrt(fftSize);
  const fullRe = new Float32Array(fftSize);
  const fullIm = new Float32Array(fftSize);
  const oRe = new Float32Array(fftSize);
  const oIm = new Float32Array(fftSize);
  for (let f = 0; f < numFrames; f++) {
    fullRe.fill(0);
    fullIm.fill(0);
    for (let k = 0; k < numBins; k++) {
      fullRe[k] = specRe[f * numBins + k];
      fullIm[k] = specIm[f * numBins + k];
    }
    for (let k = 1; k < numBins - 1; k++) {
      fullRe[fftSize - k] = fullRe[k];
      fullIm[fftSize - k] = -fullIm[k];
    }
    ifft(oRe, oIm, fullRe, fullIm, fftSize);
    const s = f * hop;
    for (let i = 0; i < fftSize && s + i < outLen; i++) {
      out[s + i] += oRe[i] * w[i] * scale;
      sumW[s + i] += w[i] * w[i];
    }
  }
  for (let i = 0; i < outLen; i++) if (sumW[i] > 1e-8) out[i] /= sumW[i];
  return out;
}

export function reflectPad(signal: F32, padLeft: number, padRight: number): F32 {
  const n = signal.length;
  const out = new Float32Array(padLeft + n + padRight);
  for (let i = 0; i < padLeft; i++) out[i] = signal[Math.min(padLeft - i, n - 1)];
  out.set(signal, padLeft);
  for (let i = 0; i < padRight; i++) out[padLeft + n + i] = signal[Math.max(0, n - 2 - i)];
  return out;
}
