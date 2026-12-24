import { describe, expect, it } from 'vitest';
import { INTERVAL, midi, pc } from '../theory/notes';
import { parseChart } from '../theory/chart';
import { FRASES_CITADAS_LICKS } from './frasesCitadas';
import { toAbc } from '../exercises/abc';
import { fraseEn, frasesParaTema, lugaresDe, ponerFrases } from './frasesTema';
import type { Lick } from './licks';
import { FRASES_REALES } from './vocabularioReal';

const lick = (id: string, chart: string, line: string): Lick => ({ id, name: id, key: 'C', chart, line, idea: '' });
const iiV = lick('iiV', 'Dm7 | G7 | Cmaj7', 'D4 F4 A4 C5 B4 A4 G4 F4 B4 D5 F5 A5 G5 F5 E5 D5 E5:2');
const opt = { low: 52, high: 80 };

describe('frases en el tema', () => {
  it('encuentra el lugar en cualquier tonalidad y no exige lo que la frase no toca', () => {
    const f = lugaresDe(iiV, parseChart('Dm7 | G7 | C6 | Fm9 | Bb13 | Ebmaj7 | Dm7 | G7'))!;
    expect(f.lugares).toEqual([{ compas: 0, key: 'C', compases: 3 }, { compas: 3, key: 'Eb', compases: 3 }]);
  });
  it('no entra si cambia el ritmo armónico, el tipo de acorde o el compás', () => {
    expect(lugaresDe(iiV, parseChart('Dm7 G7 | C | C | C'))).toBeNull();
    expect(lugaresDe(iiV, parseChart('Dm7b5 | G7 | Cm6'))).toBeNull();
    expect(lugaresDe(iiV, parseChart('@3/4 Dm7 | G7 | C'))).toBeNull();
    expect(lugaresDe(lick('mala', 'zzz', 'D4'), parseChart('Dm7'))).toBeNull();
  });
  it('primero las que cruzan un cambio de acorde', () => {
    const una = lick('una', 'Dm7', 'D4 F4');
    expect(frasesParaTema(parseChart('Dm7 | G7 | C | Dm7'), [una, iiV]).map((f) => f.lick.id)).toEqual(['iiV', 'una']);
  });
  it('las pone transportadas, por turno, en rango y sin pisarse', () => {
    const tema = parseChart('Dm7 | G7 | Cmaj7 | C | Gm7 | C7 | Fmaj7 | F');
    const otra = lick('otra', 'Dm7', 'A4 F4');
    const notas = ponerFrases([lugaresDe(iiV, tema)!, lugaresDe(otra, tema)!], tema, opt);
    expect(notas[0].start).toBe(0);
    // en el segundo ii–V le toca a la que se usó menos
    const segunda = notas.filter((n) => n.start >= 32);
    expect(segunda.map((n) => pc(n.pitch!))).toEqual([2, 10]);
    for (let i = 1; i < notas.length; i++) expect(notas[i].start).toBeGreaterThanOrEqual(notas[i - 1].start + notas[i - 1].dur);
    expect(notas.every((n) => midi(n.pitch!) >= opt.low - 3 && midi(n.pitch!) <= opt.high + 3)).toBe(true);
  });
  it('al doble entra donde los acordes van en la mitad de compases, y sólo si se pide y el tempo da', () => {
    const tema = parseChart('Cmaj7 | Dm7 G7 | Cmaj7 | F');
    expect(lugaresDe(iiV, tema)).toBeNull();
    const f = lugaresDe(iiV, tema, true)!;
    expect(f.lugares).toEqual([{ compas: 1, key: 'C', compases: 2, doble: true }]);
    expect(frasesParaTema(tema, [iiV], 200)).toEqual([]);
    expect(frasesParaTema(tema, [iiV], 100)).toHaveLength(1);
    const notas = ponerFrases([f], tema, opt);
    expect(notas.slice(0, 3).map((n) => [n.start, n.dur])).toEqual([[8, 0.5], [8.5, 0.5], [9, 0.5]]);
    const x = fraseEn(iiV, f.lugares[0], opt);
    expect(x.chart.bars).toBe(2);
    expect(toAbc(x.chart, x.notes, { transpose: INTERVAL.P1, key: 'C' })).toContain('"Dm7"D,/2F,/2A,/2C/2 B,/2A,/2G,/2F,/2 "G7"');
  });
  it('una célula de un solo acorde no se dobla', () => {
    expect(lugaresDe(lick('una', 'Dm7', 'D4 F4 A4 C5 r:4'), parseChart('Gm7 C7 | F'), true)!.lugares.every((l) => !l.doble)).toBe(true);
  });
  it('un standard corriente tiene para elegir con las frases de la app', () => {
    const tema = parseChart('Cm7 | F7 | Bbmaj7 | Ebmaj7 | Am7b5 | D7 | Gm7 | Gm7 | Dm7 G7 | Cmaj7 | Fm7 Bb7 | Ebmaj7');
    const f = frasesParaTema(tema, [...FRASES_CITADAS_LICKS, ...FRASES_REALES]);
    expect(f.length).toBeGreaterThan(5);
  });
});
