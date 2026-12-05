import { describe, expect, it } from 'vitest';
import { ALL_ITEMS, DICT_LEN, dictadoQuestion, dictId } from './core';
import { noteName } from '../theory/notes';

const lcg = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);

describe('dictado melódico', () => {
  it('en Do, cada grado suena en su nota de la escala mayor sobre la tónica del piano', () => {
    for (let s = 1; s <= 40; s++) {
      const q = dictadoQuestion('C', lcg(s));
      const horn = q.events.filter((e) => e.voice === 'horn');
      expect(horn).toHaveLength(DICT_LEN);
      horn.forEach((e, i) => expect([0, 2, 4, 5, 7, 9, 11][q.degrees[i] - 1]).toBe(((e.midi % 12) + 12) % 12));
      expect(q.names.map((n) => noteName(n))).toEqual(q.degrees.map((d) => ['C', 'D', 'E', 'F', 'G', 'A', 'B'][d - 1]));
    }
  });

  it('el piano da el acorde de tónica antes de la melodía y la melodía entra en la trompeta', () => {
    const q = dictadoQuestion('F', lcg(7));
    const piano = q.events.filter((e) => e.voice === 'piano');
    expect(piano.map((e) => e.midi % 12).sort((a, b) => a - b)).toEqual([0, 4, 5, 9]); // F A C E
    expect(Math.min(...q.events.filter((e) => e.voice === 'horn').map((e) => e.start))).toBeGreaterThan(1.5);
    for (const e of q.events.filter((e) => e.voice === 'horn')) {
      expect(e.midi).toBeGreaterThanOrEqual(52);
      expect(e.midi).toBeLessThanOrEqual(82);
    }
  });

  it('se mueve por grados cercanos y no repite la misma nota seguida', () => {
    for (let s = 1; s <= 60; s++) {
      const q = dictadoQuestion('Bb', lcg(s));
      const m = q.events.filter((e) => e.voice === 'horn').map((e) => e.midi);
      for (let i = 1; i < m.length; i++) {
        expect(m[i]).not.toBe(m[i - 1]);
        expect(Math.abs(m[i] - m[i - 1])).toBeLessThanOrEqual(6);
      }
    }
  });

  it('los grados que más se fallan salen más seguido', () => {
    const stats = { [dictId(6)]: { n: 20, ok: 0, d: 1 } };
    let con = 0;
    let sin = 0;
    for (let s = 1; s <= 300; s++) {
      con += dictadoQuestion('C', lcg(s), stats).degrees.filter((d) => d === 6).length;
      sin += dictadoQuestion('C', lcg(s)).degrees.filter((d) => d === 6).length;
    }
    expect(con).toBeGreaterThan(sin * 1.3);
  });

  it('entran en el resumen de aciertos', () => {
    expect(ALL_ITEMS.filter((i) => i.group === 'Dictado melódico')).toHaveLength(7);
  });
});
