import { describe, expect, it } from 'vitest';
import { chordSymbol } from '../theory/chords';
import { barLen, parseChart } from '../theory/chart';
import { sustituir } from './sustituciones';

const simbolos = (t: string, tipo: 'tritono' | 'preparar') => sustituir(parseChart(t), tipo).chart.chords.map((c) => chordSymbol(c.chord));

describe('sustituciones', () => {
  it('tritono: el dominante que baja una quinta pasa al de un tritono; los demás no cambian', () => {
    expect(simbolos('Dm7 | G7 | Cmaj7 | A7', 'tritono')).toEqual(['Dm7', 'Db7', 'Cmaj7', 'Eb7']);
    // un dominante que no resuelve a una quinta abajo (blues: C7 → F7 está bien, pero G7 → Dm7 no) queda igual
    expect(simbolos('C7 | G7 | Am7', 'tritono')).toEqual(['C7', 'G7', 'Am7']);
  });
  it('preparar: con un compás entero entra el II–V del acorde que llega', () => {
    const r = sustituir(parseChart('Cmaj7 | Fmaj7'), 'preparar');
    expect(r.chart.chords.map((c) => chordSymbol(c.chord))).toEqual(['Cmaj7', 'Gm7', 'C7', 'Fmaj7', 'Dm7', 'G7']);
    expect(r.chart.chords.map((c) => c.dur)).toEqual([4, 2, 2, 4, 2, 2]);
    expect(r.cambios[0]).toMatchObject({ compas: 1, antes: 'Cmaj7' });
  });
  it('preparar: si el acorde ya es el V7 o el II de la llegada no se toca; hacia un menor entra el II–V menor', () => {
    expect(simbolos('Dm7 | G7 | Cmaj7', 'preparar').slice(0, 2)).toEqual(['Dm7', 'G7']);
    expect(simbolos('Cmaj7 | Am7', 'preparar').slice(0, 4)).toEqual(['Cmaj7', 'Bm7b5', 'E7b9', 'Am7']);
  });
  it('preparar: con medio compás entra sólo el V7', () => {
    const r = sustituir(parseChart('Cmaj7 Cmaj7 | Fmaj7 Fmaj7'), 'preparar');
    expect(r.chart.chords.map((c) => chordSymbol(c.chord))).toContain('C7');
  });
  it('siempre respeta el compás: tiempos seguidos, sin pasarse del compás ni de la cantidad de acordes', () => {
    for (const t of ['Cmaj7 | Am7 | Dm7 G7 | Cmaj7', 'F7 | Bb7 | F7 | Cm7 F7', '@3/4 Cmaj7 | Am7 | Dm7 | G7']) {
      for (const tipo of ['tritono', 'preparar'] as const) {
        const c = parseChart(t);
        const r = sustituir(c, tipo).chart;
        let sig = 0;
        for (const x of r.chords) {
          expect(x.start, t).toBe(sig);
          sig += x.dur;
          expect(Math.floor(x.start / barLen(c)), t).toBe(x.bar);
          expect((x.start % barLen(c)) + x.dur, t).toBeLessThanOrEqual(barLen(c));
        }
        expect(sig, t).toBe(c.bars * barLen(c));
        for (let b = 0; b < c.bars; b++) expect(r.chords.filter((x) => x.bar === b).length, t).toBeLessThanOrEqual(c.meter === '3/4' ? 3 : 4);
      }
    }
  });
  it('en 6/8 no toca nada', () => {
    const c = parseChart('@6/8 Cmaj7 | Fmaj7');
    expect(sustituir(c, 'preparar').cambios).toEqual([]);
  });
});
