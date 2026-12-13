import { describe, expect, it } from 'vitest';
import { extraerSolista, mascaraArmonica, seguirTono, FFT } from './solistaDeOtros';

const SR = 22050;
const TAU = Math.PI * 2;

/** Una nota con armónicos (como un instrumento de soplo) con glissando y vibrato leves. */
function solo(seg: number, notas: [number, number][]) {
  const x = new Float32Array(Math.round(seg * SR));
  let fase = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / SR;
    const nota = notas.find(([a]) => t >= a && t < a + 0.6);
    if (!nota) continue;
    const f = nota[1] * (1 + 0.004 * Math.sin(TAU * 5.5 * t));
    fase += (TAU * f) / SR;
    const env = Math.min(1, (t - nota[0]) * 40) * Math.min(1, (nota[0] + 0.6 - t) * 40);
    let v = 0;
    for (let h = 1; h <= 6; h++) v += Math.sin(h * fase) / h;
    x[i] = 0.3 * env * v;
  }
  return x;
}
/** Acordes de piano (notas que decaen) y un bajo, en otras alturas. */
function acompanamiento(seg: number) {
  const x = new Float32Array(Math.round(seg * SR));
  const acordes = [[130.8, 164.8, 196], [146.8, 174.6, 220], [123.5, 156, 185]];
  for (let i = 0; i < x.length; i++) {
    const t = i / SR;
    const c = acordes[Math.floor(t / 0.8) % 3];
    const dec = Math.exp(-((t % 0.8) * 3));
    let v = 0;
    for (const f of c) for (let h = 1; h <= 4; h++) v += Math.sin(TAU * f * h * t) / h;
    x[i] = 0.12 * dec * v + 0.08 * Math.sin(TAU * 73.4 * t);
  }
  return x;
}
const sdr = (ref: Float32Array, est: Float32Array) => {
  let a = 0;
  let b = 0;
  for (let i = 0; i < ref.length; i++) {
    a += ref[i] * ref[i];
    b += (ref[i] - est[i]) ** 2;
  }
  return 10 * Math.log10(a / (b + 1e-12));
};

describe('extraerSolista', () => {
  const notas: [number, number][] = [[0.2, 440], [0.9, 494], [1.6, 523], [2.3, 392], [3.0, 587]];
  const s = solo(3.8, notas);
  const a = acompanamiento(3.8);
  const mezcla = s.map((v, i) => v + a[i]);

  it('sigue el tono del solista aunque haya acordes sonando', () => {
    const r = extraerSolista(mezcla, SR, { fmin: 155, fmax: 1250 });
    expect(r.presencia).toBeGreaterThan(0.4);
  });
  it('el solista sacado se parece más al verdadero que la mezcla entera (≥ 6 dB mejor)', () => {
    const r = extraerSolista(mezcla, SR, { fmin: 155, fmax: 1250 });
    const mejora = sdr(s, r.solista) - sdr(s, mezcla);
    expect(mejora).toBeGreaterThan(6);
  });
  it('en un audio sin solista no inventa uno: casi todo queda en el resto', () => {
    const r = extraerSolista(a, SR, { fmin: 155, fmax: 1250 });
    let e = 0;
    let t = 0;
    for (let i = 0; i < a.length; i++) { e += r.solista[i] ** 2; t += a[i] ** 2; }
    expect(e / t).toBeLessThan(0.35);
  });
  it('la máscara armónica deja pasar los armónicos y corta lo de entre medio', () => {
    const m = new Float32Array(FFT / 2 + 1);
    mascaraArmonica(440, m.length, SR, m);
    const bin = (f: number) => Math.round((f * FFT) / SR);
    expect(m[bin(440)]).toBeGreaterThan(0.9);
    expect(m[bin(880)]).toBeGreaterThan(0.9);
    expect(m[bin(660)]).toBeLessThan(0.05);
    const z = new Float32Array(m.length);
    mascaraArmonica(0, z.length, SR, z);
    expect(Math.max(...z)).toBe(0);
  });
  it('seguirTono devuelve un cuadro por cada uno y 0 donde no hay solista', () => {
    const nF = 20;
    const nB = FFT / 2 + 1;
    const t = seguirTono(new Float32Array(nF * nB), nF, nB, SR, { fmin: 155, fmax: 1250 });
    expect(t.f0).toHaveLength(nF);
    expect(Math.max(...t.f0)).toBe(0);
  });
});
