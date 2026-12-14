import { describe, expect, it } from 'vitest';
import { lickEnDoce, tonalidadesDoce } from './lickDoce';
import type { Lick } from './licks';

const FRASE: Lick = { id: 't', name: 't', key: 'C', chart: 'Dm7 | G7 | Cmaj7 | Cmaj7', line: 'D4 F4 A4 C5 B4 G4 F4 D4 | G4 B4 D5 F5 E5 D5 B4 G4 | E4 G4 C5 E5:2 r:1 C5:2 | C4:8', idea: '' };

const opt = { low: 52, high: 84 };

describe('frase en las doce tonalidades', () => {
  it('las doce son distintas, empiezan por la pedida y cubren las 12 clases', () => {
    for (const o of ['cuartas', 'semitonos'] as const) {
      const t = tonalidadesDoce('Bb', o);
      expect(t[0]).toBe('Bb');
      expect(new Set(t).size).toBe(12);
    }
    expect(tonalidadesDoce('C', 'cuartas').slice(0, 3)).toEqual(['C', 'F', 'Bb']);
    expect(tonalidadesDoce('C', 'semitonos').slice(0, 3)).toEqual(['C', 'Db', 'D']);
  });
  it('arma un solo ejercicio con la grilla y la melodía de las doce, en orden', () => {
    const l = FRASE;
    const d = lickEnDoce(l, l.key, 'cuartas', 2, opt);
    const uno = lickEnDoce(l, l.key, 'cuartas', 1, opt);
    expect(d.chart.bars).toBe(uno.chart.bars * 2);
    expect(d.chart.bars).toBe(d.compasesPorClave * 12);
    expect(d.notes.length).toBe(uno.notes.length * 2);
    // los acordes no se pisan: cada uno empieza donde el anterior no terminó antes
    const orden = d.chart.chords.map((c) => c.start);
    expect([...orden].sort((a, b) => a - b)).toEqual(orden);
    // la melodía nunca pasa del final de la grilla
    const fin = d.chart.bars * 8;
    expect(Math.max(...d.notes.map((n) => n.start + n.dur))).toBeLessThanOrEqual(fin);
  });
});
