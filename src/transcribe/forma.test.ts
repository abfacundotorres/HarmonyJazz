import { describe, expect, it } from 'vitest';
import { estimarForma, type CompasForma } from './forma';

// notas de cada acorde (clases de nota) para armar cromagramas de prueba
const NOTAS: Record<string, number[]> = {
  Dm7: [2, 5, 9, 0],
  G7: [7, 11, 2, 5],
  Cmaj7: [0, 4, 7, 11],
  Em7: [4, 7, 11, 2],
  A7: [9, 1, 4, 7],
  Fmaj7: [5, 9, 0, 4],
  Bb7: [10, 2, 5, 8],
  Ebmaj7: [3, 7, 10, 2],
  F7: [5, 9, 0, 3],
  C7: [0, 4, 7, 10],
};
let semilla = 5;
const rnd = () => ((semilla = (semilla * 1664525 + 1013904223) >>> 0) / 4294967296 - 0.5);
function compas(acorde: string, ruido = 0.15): CompasForma {
  const croma = new Float64Array(12);
  for (const n of NOTAS[acorde]) croma[n] = 1;
  for (let i = 0; i < 12; i++) croma[i] = Math.max(0, croma[i] + ruido * rnd() * 2);
  return { croma, acordes: [acorde, acorde, acorde, acorde] };
}
const seccion = (acordes: string[]) => acordes.map((a) => compas(a));
const A = ['Dm7', 'G7', 'Cmaj7', 'Cmaj7', 'Dm7', 'G7', 'Cmaj7', 'A7'];
const B = ['Fmaj7', 'Fmaj7', 'Bb7', 'Bb7', 'Em7', 'A7', 'Dm7', 'G7'];
const AABA = () => [...seccion(A), ...seccion(A), ...seccion(B), ...seccion(A)];

describe('forma del tema', () => {
  it('reconoce un AABA de 32 compases en tres coros', () => {
    const f = estimarForma([...AABA(), ...AABA(), ...AABA()])!;
    expect(f.periodo).toBe(32);
    expect(f.texto).toBe('AABA');
    expect(f.bloque).toBe(8);
    expect(f.coros).toBeCloseTo(3);
    expect(f.inicios).toEqual([0, 32, 64]);
    expect(f.medido).toBe(true);
  });

  it('con dos coros y un cuarto sigue midiendo el período', () => {
    const f = estimarForma([...AABA(), ...AABA(), ...seccion(A)])!;
    expect(f.periodo).toBe(32);
    expect(f.texto).toBe('AABA');
    expect(f.coros).toBeCloseTo(2.25);
  });

  it('un blues de 12 compases en cuatro coros', () => {
    const blues = ['C7', 'C7', 'C7', 'C7', 'F7', 'F7', 'C7', 'C7', 'G7', 'F7', 'C7', 'C7'];
    const f = estimarForma([...seccion(blues), ...seccion(blues), ...seccion(blues), ...seccion(blues)])!;
    expect(f.periodo).toBe(12);
    expect(f.bloque).toBe(4);
    expect(f.texto).toBe('ABC');
  });

  it('un final distinto se marca con ′', () => {
    const A2 = [...A.slice(0, 6), 'Em7', 'Dm7'];
    const f = estimarForma([...seccion(A), ...seccion(A2), ...seccion(B), ...seccion(A), ...seccion(A), ...seccion(A2), ...seccion(B), ...seccion(A)])!;
    expect(f.periodo).toBe(32);
    expect(f.texto).toBe('AA′BA');
  });

  it('un solo coro sin repetición se toma entero y no se mide', () => {
    const f = estimarForma(AABA())!;
    expect(f.medido).toBe(false);
    expect(f.periodo).toBe(32);
    expect(f.texto).toBe('AABA');
  });

  it('el solista que cambia en cada coro no rompe la forma', () => {
    const coro = () => AABA().map((c) => ({ ...c, croma: c.croma.map((x) => x + 0.5 * Math.abs(rnd())) as Float64Array }));
    expect(estimarForma([...coro(), ...coro(), ...coro()])!.texto).toBe('AABA');
  });

  it('con menos de 8 compases o música sin repetir no hay forma', () => {
    expect(estimarForma(seccion(A).slice(0, 6))).toBeNull();
    const raros = Object.keys(NOTAS);
    expect(estimarForma(Array.from({ length: 30 }, () => compas(raros[Math.floor((rnd() + 0.5) * raros.length) % raros.length], 0.6)))).toBeNull();
  });
});
