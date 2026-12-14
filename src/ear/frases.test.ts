import { describe, expect, it } from 'vitest';
import { FRASES_CITADAS_LICKS } from '../content/frasesCitadas';
import { corregirDictado, fraseDictado } from './frases';

describe('dictado de frases reales', () => {
  it('arma una frase con piano y trompeta y sus alturas', () => {
    let k = 0;
    const rng = () => ((k = (k * 7 + 3) % 11) / 11);
    const f = fraseDictado(FRASES_CITADAS_LICKS, rng, { low: 52, high: 84 });
    expect(f.midis.length).toBeGreaterThan(3);
    expect(f.events.filter((e) => e.voice === 'horn')).toHaveLength(f.midis.length);
    expect(f.events.some((e) => e.voice === 'piano')).toBe(true);
    expect(f.midis.every((m) => m >= 48 && m <= 90)).toBe(true);
  });
  it('no repite la frase anterior', () => {
    const a = FRASES_CITADAS_LICKS[0].id;
    for (let i = 0; i < 20; i++) expect(fraseDictado(FRASES_CITADAS_LICKS, Math.random, { low: 52, high: 84 }, a).lick.id).not.toBe(a);
  });
  it('corrige: todo bien, una de menos, una de más y una en otra octava', () => {
    const o = [60, 62, 64, 65];
    expect(corregirDictado(o, o)).toMatchObject({ aciertos: 4, sobran: 0, marcas: ['ok', 'ok', 'ok', 'ok'] });
    expect(corregirDictado(o, [60, 64, 65])).toMatchObject({ aciertos: 3, sobran: 0, marcas: ['ok', 'falta', 'ok', 'ok'] });
    expect(corregirDictado(o, [60, 62, 63, 64, 65]).sobran).toBe(1);
    const oc = corregirDictado(o, [60, 62, 52, 65]);
    expect(oc.marcas).toEqual(['ok', 'ok', 'octava', 'ok']);
    expect(oc.aciertos).toBe(3);
  });
});
