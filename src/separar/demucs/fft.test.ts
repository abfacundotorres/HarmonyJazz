import { describe, expect, it } from 'vitest';
import { fft, istft, stft } from './fft';

describe('FFT de HTDemucs', () => {
  it('coincide con la transformada directa', () => {
    const n = 64;
    const x = Float32Array.from({ length: n }, (_, i) => Math.sin(i * 0.7) + 0.3 * Math.cos(i * 2.1));
    const re = new Float32Array(n);
    const im = new Float32Array(n);
    fft(re, im, x, n);
    for (const k of [0, 3, 17, 32, 50]) {
      let sr = 0;
      let si = 0;
      for (let t = 0; t < n; t++) {
        sr += x[t] * Math.cos((2 * Math.PI * k * t) / n);
        si -= x[t] * Math.sin((2 * Math.PI * k * t) / n);
      }
      expect(re[k]).toBeCloseTo(sr, 3);
      expect(im[k]).toBeCloseTo(si, 3);
    }
  });
  it('stft seguida de istft devuelve la señal', () => {
    const n = 8192;
    const x = Float32Array.from({ length: n }, (_, i) => 0.5 * Math.sin(i * 0.05) + 0.2 * Math.sin(i * 0.31));
    const s = stft(x, 1024, 256);
    const y = istft(s.real, s.imag, s.numFrames, s.numBins, 1024, 256, (s.numFrames - 1) * 256 + 1024);
    // lejos de los bordes (ahí la ventana no suma 1)
    for (let i = 1024; i < n - 1024; i += 97) expect(y[i]).toBeCloseTo(x[i], 3);
  });
});
