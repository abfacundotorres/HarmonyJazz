import { describe, expect, it } from 'vitest';
import { elegirSolista, type NotaPoli } from './melodia';

const R = { minMidi: 52, maxMidi: 88 };
const n = (midi: number, start: number, dur: number, amp: number): NotaPoli => ({ midi, start, end: start + dur, amp });

/** Una línea de 8 corcheas de trompeta (fuerte) con un acorde de piano (flojo) cada 1,5 s por debajo y encima. */
function linea() {
  const midis = [67, 69, 70, 72, 74, 72, 70, 69];
  return midis.map((m, k) => n(m, 0.2 + k * 0.31, 0.27, 0.88));
}
const acorde = (t: number, amp = 0.55) => [58, 62, 65, 69].map((m) => n(m, t, 1.2, amp));

describe('elegir al solista entre notas simultáneas', () => {
  it('sin acompañamiento deja la línea tal cual', () => {
    const r = elegirSolista(linea(), R);
    expect(r.map((x) => x.midi)).toEqual([67, 69, 70, 72, 74, 72, 70, 69]);
  });

  it('descarta los acordes de piano que suenan por debajo del solista', () => {
    const r = elegirSolista([...linea(), ...acorde(0), ...acorde(1.5)], R);
    expect(r.map((x) => x.midi)).toEqual([67, 69, 70, 72, 74, 72, 70, 69]);
  });

  it('el solista que arranca junto con el acorde se queda si destaca claramente', () => {
    const r = elegirSolista([n(72, 0, 0.5, 0.95), ...acorde(0, 0.5), n(74, 0.6, 0.5, 0.9)], R);
    expect(r.map((x) => x.midi)).toEqual([72, 74]);
  });

  it('filtra por el registro del instrumento (un bajo o un armónico agudo no cuentan)', () => {
    const r = elegirSolista([n(40, 0.2, 0.5, 0.9), n(100, 0.9, 0.2, 0.9), n(67, 1.2, 0.3, 0.9)], R);
    expect(r.map((x) => x.midi)).toEqual([67]);
  });

  it('une los re-ataques del mismo tono (vibrato) en una sola nota', () => {
    const r = elegirSolista([n(70, 0.2, 0.3, 0.9), n(70, 0.53, 0.3, 0.8)], R);
    expect(r).toHaveLength(1);
    expect(r[0].start).toBeCloseTo(0.2);
    expect(r[0].end).toBeCloseTo(0.83);
  });

  it('si dos notas se pisan queda la más fuerte, y las notas devueltas no se superponen', () => {
    const r = elegirSolista([n(70, 0, 0.6, 0.9), n(65, 0.05, 0.6, 0.65), n(72, 0.7, 0.4, 0.9)], R);
    expect(r.map((x) => x.midi)).toEqual([70, 72]);
    for (let i = 1; i < r.length; i++) expect(r[i].start).toBeGreaterThanOrEqual(r[i - 1].end - 1e-9);
  });

  it('lo flojo respecto del tramo se toma por acompañamiento', () => {
    const r = elegirSolista([n(70, 0.2, 0.4, 0.9), n(67, 1, 0.4, 0.9), n(64, 1.8, 0.4, 0.3)], R);
    expect(r.map((x) => x.midi)).toEqual([70, 67]);
  });

  it('una nota larga de fondo no tapa los ataques nuevos de la melodía', () => {
    const r = elegirSolista([n(69, 0, 1.2, 0.8), n(65, 0.3, 0.2, 0.75), n(67, 0.6, 0.2, 0.7)], R);
    expect(r.map((x) => x.midi)).toEqual([69, 65, 67]);
  });

  it('una nota repetida con ataque más fuerte no se funde con la anterior', () => {
    const r = elegirSolista([n(69, 0, 0.1, 0.7), n(69, 0.12, 0.2, 0.9)], R);
    expect(r).toHaveLength(2);
  });

  it('sin notas, o con todas fuera del registro, no devuelve nada', () => {
    expect(elegirSolista([], R)).toEqual([]);
    expect(elegirSolista([n(30, 0, 1, 0.9)], R)).toEqual([]);
  });
});
