import { describe, expect, it } from 'vitest';
import { sugerirAcordes } from './armonia';

describe('sugerir acordes por armonía', () => {
  it('un acorde mayor sobre un grado menor pierde el «-» (F# en Fa# menor)', () => {
    const s = sugerirAcordes([['F#'], ['C#7'], ['B-7']], 'F#', 'minor');
    expect(s.get('0:0')?.a).toBe('F#-');
    expect(s.has('1:0')).toBe(false); // dominante
    expect(s.has('2:0')).toBe(false);
  });
  it('un acorde de otra tonalidad se acerca al de su misma calidad que sí es de la tonalidad (CΔ7 → DΔ7)', () => {
    const s = sugerirAcordes([['CΔ7']], 'F#', 'minor');
    expect(s.get('0:0')?.a).toBe('DΔ7');
  });
  it('sin tonalidad o con acordes de la tonalidad no sugiere nada', () => {
    expect(sugerirAcordes([['Dm7']], null, 'major').size).toBe(0);
    expect(sugerirAcordes([['Dm7', 'G7'], ['Cmaj7']], 'C', 'major').size).toBe(0);
  });
});
