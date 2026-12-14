import { describe, expect, it } from 'vitest';
import { formaEnDoce } from './formaDoce';
import { chordSymbol } from '../theory/chords';

describe('forma en las doce tonalidades', () => {
  it('repite la forma doce veces, cada una en su tonalidad y sin pisar acordes', () => {
    const f = formaEnDoce('Dm7 | G7 | Cmaj7 | %', 'C', 'C', 'cuartas');
    expect(f.chart.bars).toBe(4 * 12);
    expect(f.claves.slice(0, 3)).toEqual(['C', 'F', 'Bb']);
    const sym = (b: number) => f.chart.chords.filter((c) => c.bar === b).map((c) => chordSymbol(c.chord));
    expect(sym(0)).toEqual(['Dm7']);
    expect(sym(4)).toEqual(['Gm7']); // F: ii = Gm7
    expect(sym(6)).toEqual(['Fmaj7']);
    const starts = f.chart.chords.map((c) => c.start);
    expect([...starts].sort((a, b) => a - b)).toEqual(starts);
  });
  it('una forma de 3/4 mantiene el compás', () => {
    const f = formaEnDoce('@3/4 Cmaj7 | G7', 'C', 'C', 'semitonos');
    expect(f.chart.meter).toBe('3/4');
    expect(f.chart.chords.at(-1)!.start).toBe((24 - 1) * 6);
  });
});
