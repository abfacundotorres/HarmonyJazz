import { describe, expect, it } from 'vitest';
import { parseChart } from '../theory/chart';
import { midi } from '../theory/notes';
import { FORMAS, generatorById, ordenForma } from './generators';

const chart = parseChart('| Dm7 | G7 | Cmaj7 | Cmaj7 |');
const opt = { low: 48, high: 84 };

describe('formas de recorrer un patrón', () => {
  it('ascendente sube siempre y descendente baja siempre dentro de cada acorde', () => {
    for (const id of ['digital', 'cel', 'tri', 'tri1', 'arp', 'arp3', 'pent']) {
      const g = generatorById(id);
      expect(g.formas).toBe(true);
      const asc = g.run(chart, { ...opt, forma: 'asc' }).filter((n) => n.pitch).map((n) => midi(n.pitch!));
      const desc = g.run(chart, { ...opt, forma: 'desc' }).filter((n) => n.pitch).map((n) => midi(n.pitch!));
      for (let c = 0; c < 4; c++) {
        const a = asc.slice(c * 8, c * 8 + 8);
        const d = desc.slice(c * 8, c * 8 + 8);
        for (let i = 1; i < 8; i++) {
          expect(a[i]).toBeGreaterThan(a[i - 1]);
          expect(d[i]).toBeLessThan(d[i - 1]);
        }
      }
    }
  });
  it('todas las formas dan 8 corcheas por acorde y sin forma queda igual que antes', () => {
    for (const f of FORMAS) {
      const n = generatorById('digital').run(chart, { ...opt, forma: f.id });
      expect(n).toHaveLength(32);
    }
    const base = generatorById('digital').run(chart, opt);
    expect(base).toEqual(generatorById('digital').run(chart, { ...opt, forma: undefined }));
  });
  it('las formas dan líneas distintas entre sí', () => {
    const lines = FORMAS.map((f) => JSON.stringify(generatorById('cel').run(chart, { ...opt, forma: f.id })));
    expect(new Set(lines).size).toBe(FORMAS.length);
  });
  it('sube y baja / baja y sube sobre 4 notas', () => {
    expect(ordenForma(4, 'sb').idx).toEqual([0, 1, 2, 3, 2, 1, 0, 1]);
    expect(ordenForma(4, 'bs').idx).toEqual([3, 2, 1, 0, 1, 2, 3, 2]);
    expect(ordenForma(4, 'des1').idx.slice(0, 4)).toEqual([0, 2, 1, 3]);
  });
});

describe('formas en los demás patrones', () => {
  it('pares de tríadas: ascendente y descendente fuerzan el sentido; el desplazado también admite forma', () => {
    const g = generatorById('triads');
    expect(g.formas).toEqual(['asc', 'desc', 'sb', 'bs']);
    const a = g.run(chart, { ...opt, forma: 'asc' });
    const d = g.run(chart, { ...opt, forma: 'desc' });
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(d));
    expect(generatorById('displaced').formas).toBe(true);
    expect(JSON.stringify(generatorById('displaced').run(chart, { ...opt, forma: 'desc' }))).not.toBe(JSON.stringify(generatorById('displaced').run(chart, opt)));
  });
});
