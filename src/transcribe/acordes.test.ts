import { describe, expect, it } from 'vitest';
import { aCifrado, detectarAcordes, juntarCompas, transponerCifrado } from './acordes';
import type { Grid } from './grid';
import { parseChart } from '../theory/chart';
import { estimarForma } from './forma';

const SR = 11025;
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const INTERVALOS: Record<string, number[]> = { maj7: [0, 4, 7, 11], '7': [0, 4, 7, 10], m7: [0, 3, 7, 10], m7b5: [0, 3, 6, 10], dim7: [0, 3, 6, 9] };

/** Un acorde cada `tiempos` tiempos: bajo en la raíz (octava 2) y notas del acorde en la octava 4 con armónicos. */
function sintetizar(prog: { raiz: number; tipo: keyof typeof INTERVALOS; tiempos: number }[], bpm: number, centsDisco = 0, ruido = 0): Float32Array {
  const bl = 60 / bpm;
  const total = prog.reduce((s, c) => s + c.tiempos, 0);
  const x = new Float32Array(Math.round((total * bl + 1) * SR));
  let t = 0;
  let seed = 3;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296 - 0.5);
  for (const c of prog) {
    const a = Math.round(t * SR);
    const z = Math.min(x.length, Math.round((t + c.tiempos * bl) * SR));
    const notas = [{ m: 36 + c.raiz, a: 0.5 }, ...INTERVALOS[c.tipo].map((i) => ({ m: 60 + c.raiz + i, a: 0.25 }))];
    for (const n of notas) {
      const f = hz(n.m + centsDisco / 100);
      for (let h = 1; h <= 4; h++) for (let i = a; i < z; i++) x[i] += (n.a / h) * Math.sin((2 * Math.PI * f * h * (i - a)) / SR);
    }
    if (ruido) for (let i = a; i < z; i++) x[i] += ruido * rnd();
    t += c.tiempos * bl;
  }
  return x;
}
const G: Grid = { bpm: 120, offset: 0, beats: 4 };
// Dm7 | G7 | Cmaj7 | Cmaj7 | Am7 | D7 | Gmaj7 | Bm7b5 E7 …
const PROG = [
  { raiz: 2, tipo: 'm7', tiempos: 4 },
  { raiz: 7, tipo: '7', tiempos: 4 },
  { raiz: 0, tipo: 'maj7', tiempos: 8 },
  { raiz: 9, tipo: 'm7', tiempos: 4 },
  { raiz: 2, tipo: '7', tiempos: 4 },
  { raiz: 7, tipo: 'maj7', tiempos: 4 },
  { raiz: 11, tipo: 'm7b5', tiempos: 2 },
  { raiz: 4, tipo: '7', tiempos: 2 },
] as const;
const ESPERADO = ['Dm7', 'G7', 'Cmaj7', 'Cmaj7', 'Am7', 'D7', 'Gmaj7', 'Bm7b5 E7'];

describe('acordes desde el audio', () => {
  it('encuentra una progresión ii–V–I con acordes de 7.ª', async () => {
    const r = await detectarAcordes(sintetizar([...PROG], 120), SR, G, 0, 16);
    if (typeof r === 'string') throw new Error(r);
    expect(r.compases.map((c) => c.acordes.join(' '))).toEqual(ESPERADO);
  });

  it('compensa un disco desafinado (+35 ¢) y tolera algo de ruido', async () => {
    const r = await detectarAcordes(sintetizar([...PROG], 120, 35, 0.15), SR, G, 0, 16);
    if (typeof r === 'string') throw new Error(r);
    expect(r.cents).toBeGreaterThan(20);
    expect(r.compases.map((c) => c.acordes.join(' ')).filter((c, i) => c === ESPERADO[i]).length).toBeGreaterThanOrEqual(7);
  });

  it('el cifrado que sale lo entiende la app', async () => {
    const r = await detectarAcordes(sintetizar([...PROG], 120), SR, G, 0, 16);
    if (typeof r === 'string') throw new Error(r);
    const c = parseChart(aCifrado(r.compases, 4));
    expect(c.bars).toBe(8);
  });

  it('avisa su avance y deja respirar a la pantalla', async () => {
    let vueltas = 0;
    await detectarAcordes(sintetizar([...PROG], 120), SR, G, 0, 16, async () => void vueltas++);
    expect(vueltas).toBeGreaterThan(1);
  });

  it('respeta el tramo pedido y el primer tiempo de la grilla', async () => {
    const x = sintetizar([...PROG], 120);
    const r = await detectarAcordes(x, SR, { ...G, offset: 0 }, 4, 12);
    if (typeof r === 'string') throw new Error(r);
    expect(r.primerCompas).toBe(2);
    expect(r.compases.map((c) => c.acordes.join(' '))).toEqual(['Cmaj7', 'Cmaj7', 'Am7', 'D7']);
  });

  it('con otro timbre, voicings sin quinta y el bajo en la raíz también acierta', async () => {
    const prog: [number, number[], number][] = [[2, [3, 10], 4], [7, [4, 10], 4], [0, [4, 11], 8], [9, [3, 10], 4], [2, [4, 10], 4], [7, [4, 11], 4], [4, [3, 10], 4]];
    const x = new Float32Array(Math.round((prog.reduce((s, c) => s + c[2], 0) * 0.5 + 1) * SR));
    let t = 0;
    for (const [r, ivs, n] of prog) {
      const a = Math.round(t * SR);
      const z = Math.round((t + n * 0.5) * SR);
      const notas = [
        { m: 36 + r, a: 0.6, h: [1, 0.7, 0.5, 0.3] },
        ...ivs.map((i) => ({ m: 48 + ((r + i) % 12), a: 0.3, h: [1, 0.4, 0.2, 0.1] })),
      ];
      for (const nt of notas) for (let h = 0; h < 4; h++) for (let i = a; i < z; i++) x[i] += nt.a * nt.h[h] * Math.sin((2 * Math.PI * hz(nt.m) * (h + 1) * (i - a)) / SR);
      t += n * 0.5;
    }
    const r = await detectarAcordes(x, SR, G, 0, 16);
    if (typeof r === 'string') throw new Error(r);
    expect(r.compases.map((c) => c.acordes.join(' '))).toEqual(['Dm7', 'G7', 'Cmaj7', 'Cmaj7', 'Am7', 'D7', 'Gmaj7', 'Em7']);
  });

  it('de punta a punta: del audio de tres coros de un tema de 16 compases sale su forma', async () => {
    const A: [number, keyof typeof INTERVALOS][] = [[2, 'm7'], [7, '7'], [0, 'maj7'], [0, 'maj7'], [2, 'm7'], [7, '7'], [0, 'maj7'], [9, '7']];
    const B: [number, keyof typeof INTERVALOS][] = [[5, 'maj7'], [5, 'maj7'], [10, '7'], [10, '7'], [4, 'm7'], [9, '7'], [2, 'm7'], [7, '7']];
    const coro = [...A, ...B];
    const prog = [...coro, ...coro, ...coro].map(([raiz, tipo]) => ({ raiz, tipo, tiempos: 4 }));
    const r = await detectarAcordes(sintetizar(prog, 120), SR, G, 0, 96);
    if (typeof r === 'string') throw new Error(r);
    expect(r.compases).toHaveLength(48);
    const f = estimarForma(r.cromaCompas.map((croma, i) => ({ croma, acordes: r.acordesPorTiempo[i] })));
    // ocho compases y ocho compases: dentro de cada mitad la primera frase de 4 se parece a la segunda (A, A′) y las de B son distintas
    expect(f).toMatchObject({ periodo: 16, texto: 'AA′BC', bloque: 4, medido: true });
    expect(f!.inicios).toEqual([0, 16, 32]);
  }, 60_000);

  it('pide compases de 3 o 4 tiempos', async () => {
    expect(typeof (await detectarAcordes(new Float32Array(SR * 10), SR, { ...G, beats: 5 }, 0, 8))).toBe('string');
  });

  it('junta los tiempos de un compás en lo que admite el cifrado', () => {
    expect(juntarCompas(['A', 'A', 'A', 'A'])).toEqual(['A']);
    expect(juntarCompas(['A', 'A', 'B', 'B'])).toEqual(['A', 'B']);
    expect(juntarCompas(['A', 'A', 'B', 'C'])).toEqual(['A', 'B', 'C']);
    expect(juntarCompas(['A', 'B', 'C', 'D'])).toEqual(['A', 'B', 'C', 'D']);
    expect(juntarCompas(['A', 'A', 'B'])).toEqual(['A', 'B']);
  });

  it('pasa el cifrado de concierto a Si♭ y de vuelta', () => {
    expect(transponerCifrado('Dm7 G7', 2)).toBe('Em7 A7');
    expect(transponerCifrado('Cmaj7', 2)).toBe('Dmaj7');
    expect(transponerCifrado('Bbmaj7 Eb7', 2)).toBe('Cmaj7 F7');
    expect(transponerCifrado('Em7 A7', -2)).toBe('Dm7 G7');
    expect(transponerCifrado('F7/A', 2)).toBe('G7/B');
    const ida = transponerCifrado('Dm7 Bm7b5 E7 Amaj7', 2);
    expect(transponerCifrado(ida, -2)).toBe('Dm7 Bm7b5 E7 Amaj7');
  });

  it('un acorde que no se entiende queda igual al transponer', () => {
    expect(transponerCifrado('Dm7 Xyz G7', 2)).toBe('Em7 Xyz A7');
  });

  it('una grilla de 3 tiempos da un cifrado en 3/4', async () => {
    const x = sintetizar([{ raiz: 0, tipo: 'maj7', tiempos: 3 }, { raiz: 7, tipo: '7', tiempos: 3 }], 120);
    const r = await detectarAcordes(x, SR, { bpm: 120, offset: 0, beats: 3 }, 0, 3);
    if (typeof r === 'string') throw new Error(r);
    expect(aCifrado(r.compases, 3)).toBe('@3/4 | Cmaj7 | G7 |');
    expect(parseChart(aCifrado(r.compases, 3)).meter).toBe('3/4');
  });
});
