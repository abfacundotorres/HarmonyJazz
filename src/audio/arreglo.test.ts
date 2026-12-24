import { describe, expect, it } from 'vitest';
import { chordSymbol } from '../theory/chords';
import { chartToString, parseChart } from '../theory/chart';
import { acordeDeReposo, armarFinal, corcheasAPulsos, duracionFinal, FRENO, segundosFrenando, silencio, silenciosDe, tramoIntro } from './arreglo';

const A = parseChart('Cmaj7 | A7 | Dm7 | G7 | Cmaj7 | A7 | Dm7 G7 | Cmaj7');
const blues = parseChart('F7 | Bb7 | F7 | F7 | Bb7 | Bb7 | F7 | D7 | Gm7 | C7 | F7 D7 | Gm7 C7');

describe('intro y final', () => {
  it('la intro son los últimos cuatro compases; una forma corta no lleva', () => {
    expect(chartToString(tramoIntro(A)!)).toBe('| Cmaj7 | A7 | Dm7 G7 | Cmaj7 |');
    expect(tramoIntro(parseChart('Dm7 | G7 | C | C'))).toBeNull();
  });
  it('repite la última frase y en la última pasada para donde llega la tónica', () => {
    const f = armarFinal(A, 'swing', 'C');
    expect(f.pasadas.map((p) => p.hasta)).toEqual([4, 3]);
    expect(chartToString(f.pasadas[1].chart)).toBe('| Cmaj7 | A7 | Dm7 G7 | C6 |');
    expect(chordSymbol(f.acorde)).toBe('C6');
  });
  it('con un turnaround al final, la última pasada va entera y resuelve en la tónica', () => {
    const f = armarFinal(parseChart('Dm7 | G7 | Em7 A7 | Dm7 G7'), 'swing', 'C');
    expect(f.pasadas[1].hasta).toBe(4);
    expect(f.pasadas[1].chart.bars).toBe(5);
  });
  it('el blues termina en su dominante, el menor en m6 y sin tonalidad en el último acorde estable', () => {
    expect(chordSymbol(acordeDeReposo(blues, 'F'))).toBe('F7');
    expect(chordSymbol(acordeDeReposo(A, 'A', true))).toBe('Am6');
    expect(chordSymbol(acordeDeReposo(parseChart('Cmaj7 | Fmaj7 | G7')))).toBe('Fmaj7');
    expect(chordSymbol(acordeDeReposo(parseChart('G7 | C7')))).toBe('C7');
  });
  it('la balada va una sola vez y frenando', () => {
    const f = armarFinal(A, 'ballad', 'C');
    expect(f.pasadas).toHaveLength(1);
    expect(f.frena).toBe(true);
    expect(segundosFrenando(0, 12, 1)).toBeCloseTo(0);
    expect(segundosFrenando(12, 12, 1)).toBeGreaterThan(12);
    // el último pulso dura cerca de 1 / FRENO
    expect(segundosFrenando(12, 12, 1) - segundosFrenando(11, 12, 1)).toBeCloseTo(1 / FRENO, 0);
    expect(duracionFinal(f, 60)).toBeGreaterThan(18);
  });
  it('la duración suma las pasadas y el acorde', () => {
    expect(duracionFinal(armarFinal(A, 'swing', 'C'), 120)).toBeCloseTo(7 * 2 + 4);
  });
});

describe('silencios de la banda', () => {
  it('la primera vuelta va entera; después, dentro de la forma y con banda antes', () => {
    expect(silenciosDe(3, 0, 32, 'mezcla')).toEqual([]);
    for (let s = 0; s < 40; s++) for (const bars of [8, 12, 32]) for (const l of ['2', '4', 'mezcla'] as const) {
      const x = silenciosDe(s, 1 + (s % 4), bars, l);
      expect(x).toHaveLength(Math.ceil(bars / 16));
      x.forEach(([a, b], i) => {
        expect(a).toBeGreaterThanOrEqual((i ? x[i - 1][1] + 1 : 0) + 2);
        expect(b).toBeLessThan(bars);
      });
    }
  });
  it('es estable, cambia de una vuelta a otra y respeta la melodía final', () => {
    expect(silenciosDe(1, 2, 32, '4')).toEqual(silenciosDe(1, 2, 32, '4'));
    expect(new Set([1, 2, 3, 4, 5, 6].map((v) => String(silenciosDe(1, v, 32, '4')))).size).toBeGreaterThan(2);
    const [[a]] = silenciosDe(1, 2, 32, '4');
    expect(silencio(1, 32, '4')(2, a)).toBe(true);
    expect(silencio(1, 32, '4', 3)(2, a)).toBe(false);
    expect(silenciosDe(1, 1, 3, '2')).toEqual([]);
  });
});

it('las corcheas caen donde siempre y las semicorcheas entre medio', () => {
  expect([0, 1, 2, 3].map((e) => corcheasAPulsos(e, 0.64))).toEqual([0, 0.64, 1, 1.6400000000000001]);
  expect(corcheasAPulsos(0.5, 0.64)).toBeCloseTo(0.32);
  expect(corcheasAPulsos(1.5, 0.64)).toBeCloseTo(0.82);
});
