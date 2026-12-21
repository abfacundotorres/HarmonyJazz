import { describe, expect, it } from 'vitest';
import { parseChart } from '../theory/chart';
import { chordSymbol } from '../theory/chords';
import { escalasEnContexto } from './escalaContexto';

const de = (txt: string, tonica?: { pc: number; menor: boolean }) =>
  Object.fromEntries(escalasEnContexto(parseChart(txt), { tonica }).map((s) => [chordSymbol(s.chord) + '@' + s.compases.join(','), s.escala]));

describe('escala según el contexto', () => {
  it('el mismo G7 cambia según adónde va: a menor, ♭9 ♭13; a mayor, mixolidia', () => {
    expect(de('Dm7b5 | G7 | Cm7', { pc: 0, menor: true })['G7@2']).toBe('phrygianDominant');
    expect(de('Dm7 | G7 | Cmaj7', { pc: 0, menor: false })['G7@2']).toBe('mixolydian');
  });
  it('ii–V–I mayor: dórica, mixolidia, jónica; el IV mayor va en lidia', () => {
    const r = de('Dm7 | G7 | Cmaj7 | Fmaj7', { pc: 0, menor: false });
    expect(r['Dm7@1']).toBe('dorian');
    expect(r['Cmaj7@3']).toBe('ionian');
    expect(r['Fmaj7@4']).toBe('lydian');
  });
  it('ii–V–i menor: el semidisminuido va en locria ♮2', () => {
    expect(de('Dm7b5 | G7 | Cm7', { pc: 0, menor: true })['Dm7b5@1']).toBe('locrian2');
  });
  it('el sustituto tritonal (♭II7 que baja a la tónica) va en lidia ♭7', () => {
    expect(de('Dm7 | Db7 | Cmaj7', { pc: 0, menor: false })['Db7@2']).toBe('lydianDominant');
  });
  it('vi y iii, y los acordes con extensiones en el cifrado', () => {
    const r = de('Am7 | Em7 | G7alt | C7#11 | Cmaj7', { pc: 0, menor: false });
    expect(r['Am7@1']).toBe('aeolian');
    expect(r['Em7@2']).toBe('phrygian');
    expect(r['G7alt@3']).toBe('altered');
    expect(r['C7#11@4']).toBe('lydianDominant');
  });
  it('el mismo acorde con el mismo destino se junta en una sola sugerencia con todos sus compases', () => {
    const s = escalasEnContexto(parseChart('Dm7 | G7 | Cmaj7 | Cmaj7 | Dm7 | G7 | Cmaj7 | Cmaj7'), { tonica: { pc: 0, menor: false } });
    const g7 = s.filter((x) => chordSymbol(x.chord) === 'G7');
    expect(g7).toHaveLength(1);
    expect(g7[0].compases).toEqual([2, 6]);
  });
  it('estima la tonalidad si no se la dan y siempre trae el motivo y las tensiones', () => {
    for (const x of escalasEnContexto(parseChart('Dm7 | G7 | Cmaj7 | A7 | Dm7 | Db7 | Cmaj7 | Bdim7'))) {
      expect(x.motivo.length).toBeGreaterThan(10);
      expect(x.tensiones.length).toBeGreaterThan(0);
    }
  });
});
